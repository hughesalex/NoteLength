/* Note Length – app shell: mode switching, settings, saved progress, shared UI bits. */
(function () {
  const $ = (id) => document.getElementById(id);
  const STORE = 'notelength.progress.v1';
  const LEVEL_UP_AFTER = 5; // perfect bars in a row

  const App = (window.App = { $, modes: {}, current: 'name' });

  // ---- Settings & progress (kept in this browser's localStorage) ----
  const fresh = () => ({ level: 1, streak: 0, bars: 0, perfect: 0, names: {}, history: [], levels: [], settings: { aids: true, byNumber: false, mode: 'name' }, tieLevels: 1 });
  // Progress saved before the two tie levels were added: renumber level 5 and up so they keep their meaning.
  App.migrate = (P) => {
    if (!P || P.tieLevels) return P;
    const at = NL.LEVELS_ADDED_AT, by = NL.LEVELS_ADDED, up = (l) => (l >= at ? l + by : l);
    if (P.level) P.level = Math.min(NL.LEVELS.length, up(P.level));
    (P.history || []).forEach((b) => { if (b.lvl) b.lvl = up(b.lvl); });
    (P.taps || []).forEach((b) => { if (b.lvl) b.lvl = up(b.lvl); });
    (P.levels || []).forEach((l) => { if (l.level) l.level = up(l.level); });
    P.tieLevels = 1;
    return P;
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    App.progress = saved ? { ...fresh(), ...App.migrate({ ...saved }) } : fresh();
  } catch { App.progress = fresh(); }
  App.fresh = fresh;
  App.fillLevels = () => fillLevels();
  App.save = () => { try { localStorage.setItem(STORE, JSON.stringify(App.progress)); } catch {} };

  App.aids = () => $('aids').checked;
  App.byNumber = () => $('byNumber').checked;
  App.level = () => App.progress.level;

  App.toast = (html, ms = 3500) => {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
    document.body.appendChild(t); setTimeout(() => t.remove(), ms);
  };

  /** Record the result of one checked bar: [{ name, nameOk, lenOk }]. */
  App.record = (results, meta = {}) => {
    const P = App.progress;
    P.bars++;
    // Full per-bar history for the Progress page: time, level, time signature, and per-note results.
    (P.history ||= []).push({ t: Date.now(), lvl: meta.level ?? P.level, ts: meta.ts || '', n: results.map((r) => [r.name, r.nameOk ? 1 : 0, r.lenOk ? 1 : 0]) });
    if (P.history.length > 20000) P.history.splice(0, P.history.length - 20000);
    results.forEach((r) => {
      const s = (P.names[r.name] ||= { r: 0, w: 0 });
      if (r.nameOk && r.lenOk) s.r++; else s.w++;
    });
    const perfect = results.every((r) => r.nameOk && r.lenOk);
    if (perfect) { P.perfect++; P.streak++; } else P.streak = 0;
    if (perfect && P.streak >= LEVEL_UP_AFTER && P.level < NL.LEVELS.length) {
      P.level++; P.streak = 0;
      (P.levels ||= []).push({ t: Date.now(), level: P.level, how: 'up' });
      App.toast(`🎉 Level up! Now on level ${P.level}: <b>${NL.LEVELS[P.level - 1].title}</b>`, 5000);
      fillLevels();
    }
    App.save(); App.renderStats();
  };

  App.renderStats = () => {
    const P = App.progress;
    const weak = Object.entries(P.names)
      .filter(([, s]) => s.r + s.w >= 3 && s.r / (s.r + s.w) < 0.8)
      .sort((a, b) => a[1].r / (a[1].r + a[1].w) - b[1].r / (b[1].r + b[1].w))
      .slice(0, 3)
      .map(([n, s]) => `${n} (${s.r}/${s.r + s.w})`);
    const toGo = P.level < NL.LEVELS.length ? `<div class="streak">Perfect bars in a row: ${P.streak} of ${LEVEL_UP_AFTER}</div>` : '<div class="streak">Top level reached 🎉</div>';
    $('stats').innerHTML = `<div class="lvltitle">${NL.LEVELS[P.level - 1].title}</div>${toGo}<div>${P.bars} bars checked, ${P.perfect} perfect</div>`
      + (weak.length ? `<div class="weak">Needs work: ${weak.join(', ')}</div>` : '')
      + `<div style="margin-top:4px"><a href="#" id="resetProg">Reset progress</a></div>`;
    $('resetProg').onclick = (e) => {
      e.preventDefault();
      if (!$('resetProg').dataset.sure) { $('resetProg').dataset.sure = 1; $('resetProg').textContent = 'Click again to reset everything'; return; }
      App.progress = fresh(); App.save(); fillLevels(); App.renderStats(); App.modes.name.newBar(); App.modes.tap && App.modes.tap.newBar();
    };
  };

  function fillLevels() {
    $('level').innerHTML = NL.LEVELS.map((l) => `<option value="${l.n}"${l.n === App.progress.level ? ' selected' : ''}>Level ${l.n}: ${l.short}</option>`).join('');
  }

  // ---- Shared palette of note tiles (used by Note calculator) ----
  App.KEYS = NL.parse('w h. h q. q 8. 8 16');
  // Shift + a note's number key adds the matching rest.
  App.REST_KEYS = { 1: NL.parse('wr')[0], 3: NL.parse('hr')[0], 5: NL.parse('qr')[0], 7: NL.parse('8r')[0] };
  const restKeyOf = (n) => ({ w: '⇧1', h: '⇧3', q: '⇧5', 8: '⇧7' })[n.d];
  App.tilePalette = (el, ts, onAdd, { rests = true, keys = false, hint = 'Drag a note onto the stave, or tap it' } = {}) => {
    el.innerHTML = `<div class="palette-h">${hint}</div>`;
    const list = rests ? NL.PALETTE : App.KEYS;
    list.forEach((n, i) => {
      const t = document.createElement('div');
      t.className = 'tile';
      const g = document.createElement('div');
      NL.glyph(g, n, { aids: App.aids() });
      t.appendChild(g);
      const b = NL.beats(n, ts);
      t.insertAdjacentHTML('beforeend', `${NL.lengthBar(n)}<div class="n">${keys && !n.rest && i < 8 ? `<span style="color:var(--muted);font-weight:400">${i + 1} · </span>` : keys && n.rest && restKeyOf(n) ? `<span style="color:var(--muted);font-weight:400">${restKeyOf(n)} · </span>` : ''}${NL.cap(NL.name(n))}</div><div class="v">${NL.frac(b)} ${NL.unitName(ts, b !== 1)}</div>`);
      NL.draggable(t, () => n, (note) => onAdd(note));
      el.appendChild(t);
    });
  };
  /** Width (in notation units, before the 1.25 scale) that fits inside a container, capped at `max`. */
  App.fitWidth = (container, max, pad = 30) => Math.max(260, Math.min(max, ((container?.clientWidth || max * 1.25) - pad) / 1.25));
  App.parseTs = (v) => { const [a, b] = v.split('/'); return { num: +a, den: +b }; };
  const PITCH_CYCLE = ['c/5', 'e/5', 'g/4', 'd/5', 'b/4', 'a/4', 'f/5'];
  App.pitchFor = (n, i) => (n.rest ? 'b/4' : PITCH_CYCLE[i % PITCH_CYCLE.length]);

  // ---- Mode switching ----
  App.show = (mode) => {
    const prev = App.modes[App.current];
    if (prev && prev.hide && App.current !== mode) prev.hide();
    App.current = mode;
    App.progress.settings.mode = mode; App.save();
    document.querySelectorAll('#modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    document.querySelectorAll('main > section').forEach((s) => (s.hidden = s.id !== 'm-' + mode));
    App.modes[mode].show();
  };

  App.start = () => {
    const S = App.progress.settings;
    $('aids').checked = S.aids !== false;
    $('byNumber').checked = !!S.byNumber;
    // Sound: piano samples (default) or the simple tones; shows whether the piano loaded.
    $('sound').value = S.sound === 'tones' ? 'tones' : 'piano';
    NL.useTones = $('sound').value === 'tones';
    $('soundStatus').textContent = ' loading…';
    NL.pianoLoading.then((ok) => { $('soundStatus').textContent = ok ? '' : ` (piano unavailable: ${NL.pianoError}; using tones)`; });
    $('sound').onchange = () => { S.sound = $('sound').value; NL.useTones = S.sound === 'tones'; App.save(); };
    fillLevels(); App.renderStats();
    $('level').onchange = () => { App.progress.level = +$('level').value; App.progress.streak = 0; (App.progress.levels ||= []).push({ t: Date.now(), level: App.progress.level, how: 'chosen' }); App.save(); App.renderStats(); App.modes.name.newBar(); App.modes.tap && App.modes.tap.newBar(); App.modes.match && App.modes.match.newQ(); };
    $('aids').onchange = () => { S.aids = App.aids(); App.save(); Object.values(App.modes).forEach((m) => m.refresh && m.refresh()); };
    $('byNumber').onchange = () => { S.byNumber = App.byNumber(); App.save(); App.modes.name.redraw(); };
    document.querySelectorAll('#modes button').forEach((b) => (b.onclick = () => App.show(b.dataset.mode)));
    Object.values(App.modes).forEach((m) => m.init && m.init());
    if (S.mode === 'blocks') S.mode = 'calc'; // Build a bar and the Note calculator were merged
    App.show(App.modes[S.mode] ? S.mode : 'name');
    // Re-fit the notation when the window or tablet orientation changes.
    let rt = null, lastW = innerWidth;
    window.addEventListener('resize', () => {
      if (innerWidth === lastW) return; // ignore height-only changes (e.g. on-screen keyboard)
      lastW = innerWidth;
      clearTimeout(rt);
      rt = setTimeout(() => { const m = App.modes[App.current]; if (m && m.resize) m.resize(); }, 150);
    });
  };
})();
