/* Tap the rhythm: after a one-bar count-in, tap once at the start of each note; see how early or late each tap was. */
(function () {
  const { $ } = App;
  const PERFECT = 0.08; // seconds: within this counts as spot on
  const ZERO = 0.3; // seconds: this far off scores nothing
  const S = { bar: null, run: null, demo: false, taps: [], hint: false, geo: null };

  const unit = (ts) => NL.unitName(ts, true);

  function newBar() {
    if (S.run) stopRun();
    S.bar = NL.generate(App.level());
    S.hint = false;
    $('tResult').hidden = true;
    draw();
    pad('Tap here to start', 'or press Space. You\'ll hear a bar of count-in clicks, then tap here once as each note starts');
  }

  function draw() {
    const { notes, ts } = S.bar;
    $('tSub').textContent = `Level ${S.bar.level}. Time signature ${NL.tsLabel(ts)}: the count-in clicks ${ts.num} ${unit(ts)}.`
      + (ts.swing ? ' Swing: tap pairs of quavers long-short.' : '')
      + (ts.den === 8 ? ' In 6/8 the clicks are quavers.' : '');
    $('tBpmUnit').textContent = unit(ts) + ' per minute';
    S.geo = NL.render($('tScore'), notes, ts, { aids: App.aids(), width: App.fitWidth($('tSheet'), 680) });
    const sheet = $('tSheet');
    sheet.querySelectorAll('.guide,.demo-banner').forEach((e) => e.remove());
    if (S.demo) sheet.insertAdjacentHTML('beforeend', '<div class="demo-banner">DEMO</div>');
    if ($('tGuides').checked || S.demo) {
      notes.forEach((n, i) => {
        if (n.rest) return;
        const g = document.createElement('div');
        g.className = 'guide'; g.textContent = '▲'; g.dataset.i = i;
        g.style.left = 14 + S.geo.xs[i].head * S.geo.scale + 'px';
        g.style.top = 10 + (S.geo.stave.getYForLine(4) + 26) * S.geo.scale + 'px';
        sheet.appendChild(g);
      });
    }
    // Beat ruler under the stave: a tick and number at every beat, so the sweep line's position is easy to read.
    const ruler = $('tRuler'); ruler.replaceChildren();
    const beatQ = 4 / ts.den;
    for (let b = 0; b <= ts.num; b++) {
      const q = Math.min(b * beatQ, NL.barQuarters(ts));
      const x = b === ts.num ? S.geo.endX : S.geo.xAtQ(q);
      const tk = document.createElement('div');
      tk.className = 'rt' + (b === 0 || b === ts.num ? ' edge' : '') + (ts.den === 8 && b % 3 === 0 ? ' big' : '');
      tk.style.left = x * S.geo.scale + 'px';
      if (b < ts.num) tk.innerHTML = `<span>${b + 1}</span>`;
      ruler.appendChild(tk);
    }
    const ph = $('tPh');
    ph.style.top = 10 + (S.geo.stave.getYForLine(0) - 18) * S.geo.scale + 'px';
    ph.style.height = Math.max(40, ruler.offsetTop + ruler.offsetHeight - (S.geo.stave.getYForLine(0) - 18) * S.geo.scale - 10) + 'px';
    ph.style.left = 14 + S.geo.xAtQ(0) * S.geo.scale + 'px';
    ph.hidden = true; ph.classList.remove('parked');
    levelInfo();
    $('tBeats').innerHTML = '<i></i>'.repeat(ts.num);
  }

  // Which notes this level draws from (the Level picker in the sidebar is shared with Name & count).
  function levelInfo() {
    const L = NL.LEVELS[S.bar.level - 1];
    const names = L.durs.map((t) => NL.name({ d: t.replace('.', ''), dots: t.includes('.') ? 1 : 0 }));
    const extras = [];
    if (L.rests) extras.push('rests');
    if (L.stacc) extras.push('staccato');
    $('tLevel').innerHTML = `<b>Level ${L.n}: ${L.title}.</b> Bars use ${names.join(', ')}${extras.length ? `, plus ${extras.join(' and ')}` : ''}, in ${L.ts.join(', ')}. `
      + '<span>Change the level in the sidebar (it\'s shared with Name &amp; count, which is where you level up).</span>';
  }

  // Bouncing ball in the tap box: it lands on every beat (count-in and bar), so you can see each beat coming.
  function bounce(t, beatSec) {
    const ball = $('tBall');
    const ph = ((t / beatSec) % 1 + 1) % 1; // 0 at each beat
    const h = Math.sin(Math.PI * ph); // 0 on the beat, 1 at the top
    ball.hidden = false;
    ball.style.transform = `translateY(${-h * 46}px)`;
    ball.classList.toggle('counting', t < -0.02);
    const landed = ph < 0.08 || ph > 0.97;
    ball.classList.toggle('land', landed);
  }

  const beatLight = (i) => [...$('tBeats').children].forEach((b, j) => b.classList.toggle('on', j === i));
  function pad(big, small) { $('tPadBig').textContent = big; if (small != null) $('tPadSmall').textContent = small; }

  // Plays one bar: count-in, then the playhead crosses the bar. In the demo the bar is played and the taps happen by themselves.
  function run(demo) {
    if (S.run) return;
    S.demo = demo; S.taps = [];
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // so Space taps, not re-presses a button
    $('tResult').hidden = true;
    draw();
    const { notes, ts } = S.bar;
    const bpm = +$('tBpm').value;
    const played = demo ? notes : notes.map((n) => ({ ...n, rest: true }));
    const r = NL.play(played, ts, bpm, { countIn: ts.num, metronome: $('tClick').checked });
    const beatSec = r.secPerQ * (4 / ts.den);
    const barSec = NL.barQuarters(ts) * r.secPerQ;
    const on = NL.swungOnsets(notes, ts);
    const pending = notes.map((n, i) => (n.rest ? null : on[i] * r.secPerQ));
    S.run = { start: r.start, secPerQ: r.secPerQ, lat: NL.latency(), raf: 0 };
    $('tPad').classList.add('live');
    $('tStart').disabled = $('tDemo').disabled = true;
    const ph = $('tPh');
    const loop = () => {
      if (!S.run) return;
      const t = NL.now() - S.run.lat - S.run.start; // seconds since the bar began, as heard
      bounce(t, beatSec);
      if (t < 0) {
        const i = Math.floor((t + ts.num * beatSec) / beatSec);
        beatLight(i);
        ph.hidden = false;
        // Lead-in: the line waits just before the bar, then during the last count-in beat it glides in at
        // playing speed, reaching the first note exactly on beat 1 (no jump at the moment you need to tap).
        const x0 = S.geo.xAtQ(0), beatW = S.geo.xAtQ(Math.min(4 / ts.den, NL.barQuarters(ts))) - x0;
        const startX = Math.max(-10 / S.geo.scale, x0 - beatW);
        const k = t > -beatSec ? 1 + t / beatSec : 0; // 0 → 1 over the last count-in beat
        ph.classList.toggle('parked', k === 0);
        ph.style.left = 14 + (startX + (x0 - startX) * k) * S.geo.scale + 'px';
        const last = i === ts.num - 1;
        $('tPad').classList.toggle('ready', last);
        pad(i < 0 ? '…' : last ? `${i + 1}… ready` : String(i + 1),
          demo ? 'Count-in: just listen and watch' : last ? 'First tap when the ball lands and the line reaches the first note' : 'Count-in: don\'t tap yet');
      } else {
        $('tPad').classList.remove('ready');
        const b = Math.min(ts.num - 1, Math.floor(t / beatSec));
        beatLight(b);
        pad('Beat ' + (b + 1), demo ? 'Watch: one tap as each note starts, then wait' : 'Tap as each note starts');
        pending.forEach((pt, i) => {
          if (pt == null || t < pt) return;
          pending[i] = null;
          const g = $('tSheet').querySelector(`.guide[data-i="${i}"]`);
          if (g) { g.classList.remove('now'); void g.offsetWidth; g.classList.add('now'); }
          if (demo) flash(true);
        });
        ph.hidden = false; ph.classList.remove('parked');
        ph.style.left = 14 + S.geo.xAtQ(Math.min(t / r.secPerQ, NL.barQuarters(ts))) * S.geo.scale + 'px';
      }
      if (t < barSec + 0.4) S.run.raf = requestAnimationFrame(loop);
      else finish();
    };
    S.run.raf = requestAnimationFrame(loop);
  }

  function stopRun() {
    if (!S.run) return;
    cancelAnimationFrame(S.run.raf);
    NL.stop();
    S.run = null; S.demo = false;
    afterRun();
    draw();
    pad('Tap here to start', 'or press Space. You\'ll hear a bar of count-in clicks, then tap here once as each note starts');
  }
  function afterRun() {
    S.endedAt = performance.now();
    $('tBall').hidden = true;
    $('tPad').classList.remove('ready');
    beatLight(-1);
    $('tPad').classList.remove('live');
    $('tPh').hidden = true;
    $('tStart').disabled = $('tDemo').disabled = false;
  }

  function flash(auto) {
    const p = $('tPad');
    p.classList.add('hit'); setTimeout(() => p.classList.remove('hit'), auto ? 160 : 90);
  }

  function tap() {
    flash();
    if (!S.run) {
      // Idle: the pad doubles as the Start button. Ignore taps just after a bar ends, so a late last tap doesn't restart it.
      if (performance.now() - (S.endedAt || 0) > 800) run(false);
      return;
    }
    if (S.demo) return;
    const t = NL.now() - S.run.lat - S.run.start;
    if (t < -0.3) return; // still counting in
    S.taps.push(t);
  }

  /** Match taps to note starts (in order, nearest unused tap within reach) and score them. */
  function score(expected, taps) {
    const used = new Set();
    const errs = expected.map((e, i) => {
      const gapPrev = i ? e - expected[i - 1] : Infinity, gapNext = i + 1 < expected.length ? expected[i + 1] - e : Infinity;
      const reach = Math.min(0.35, gapPrev / 2, gapNext / 2);
      let best = -1, bd = Infinity;
      taps.forEach((t, j) => { if (!used.has(j) && Math.abs(t - e) < bd) { bd = Math.abs(t - e); best = j; } });
      if (best >= 0 && bd <= reach) { used.add(best); return { err: taps[best] - e, tap: best }; }
      return { err: null, tap: -1 };
    });
    const extra = taps.length - used.size;
    let s = errs.reduce((a, { err }) => a + (err == null ? 0 : Math.max(0, Math.min(1, 1 - (Math.abs(err) - PERFECT) / (ZERO - PERFECT)))), 0) / expected.length;
    s = Math.max(0, s - extra * 0.1);
    return { errs, extra, pct: Math.round(s * 100) };
  }

  function finish() {
    const { notes, ts } = S.bar;
    const { secPerQ } = S.run;
    S.run = null;
    afterRun();
    if (S.demo) {
      S.demo = false; draw();
      pad('Your turn: tap here to start', 'or press Space. After the count-in, tap once as each note starts');
      return;
    }
    pad('Tap here to start', 'or press Space. You\'ll hear a bar of count-in clicks, then tap here once as each note starts');
    const on = NL.swungOnsets(notes, ts);
    const idx = notes.map((n, i) => (n.rest ? -1 : i)).filter((i) => i >= 0);
    const expected = idx.map((i) => on[i] * secPerQ);
    const R = score(expected, S.taps);
    const missed = R.errs.filter((e) => e.err == null).length;
    const hits = R.errs.filter((e) => e.err != null);
    const avg = hits.reduce((a, e) => a + e.err, 0) / (hits.length || 1);
    $('tPct').textContent = R.pct + '%';
    let verdict;
    if (!S.taps.length) verdict = "No taps heard. Tap the big box, or press Space, as each note starts.";
    else if (R.pct >= 85 && !missed && !R.extra) verdict = 'Lovely, right in time.';
    else if (missed || R.extra) {
      const bits = [];
      if (missed) bits.push(`${missed} note${missed > 1 ? 's' : ''} had no tap near ${missed > 1 ? 'them' : 'it'}`);
      if (R.extra) bits.push(`${R.extra} extra tap${R.extra > 1 ? 's' : ''}`);
      verdict = NL.cap(bits.join(' and ')) + '. Remember: one tap per note, none for rests, and just wait through long notes. Try the demo or a slower tempo.';
    } else if (Math.abs(avg) > 0.1) verdict = `You were mostly ${avg > 0 ? 'late' : 'early'}, by about ${Math.round(Math.abs(avg) * 1000)} ms. Try tapping ${avg > 0 ? 'a touch sooner' : 'a touch later'}.`;
    else verdict = 'Close. Look at the amber and red taps below.';
    $('tVerdict').textContent = verdict + (S.hint ? ' (You listened first this time.)' : '');
    drawTrack(notes, ts, secPerQ, idx, expected, R);
    $('tResult').hidden = false;
    const P = App.progress;
    (P.taps ||= []).push({ t: Date.now(), lvl: S.bar.level, ts: NL.tsLabel(ts), bpm: +$('tBpm').value, pct: R.pct, hint: S.hint ? 1 : 0 });
    if (P.taps.length > 20000) P.taps.splice(0, P.taps.length - 20000);
    App.save();
  }

  function drawTrack(notes, ts, secPerQ, idx, expected, R) {
    const tr = $('tTrack'); tr.replaceChildren();
    const total = NL.barQuarters(ts) * secPerQ;
    const pos = (t) => `${(Math.max(-0.02 * total, Math.min(total, t)) / total) * 94 + 3}%`;
    const add = (cls, left, txt, color) => {
      const d = document.createElement('div'); d.className = cls; d.style.left = left;
      if (txt != null) d.textContent = txt;
      if (color) d.style.color = d.style.background = color;
      tr.appendChild(d); return d;
    };
    const beatSec = secPerQ * (4 / ts.den);
    for (let b = 0; b < ts.num; b++) add('tick', pos(b * beatSec), null).appendChild(Object.assign(document.createElement('span'), { textContent: b + 1 }));
    expected.forEach((e, k) => {
      const n = notes[idx[k]];
      add('tick note', pos(e), null).title = NL.name(n);
      add('nlbl', pos(e), String(idx[k] + 1));
    });
    const errOfTap = new Map(R.errs.filter((e) => e.err != null).map((e) => [e.tap, e.err]));
    S.taps.forEach((t, j) => {
      const err = errOfTap.has(j) ? errOfTap.get(j) : null;
      const col = err == null ? '#868e96' : Math.abs(err) < PERFECT ? 'var(--ok)' : Math.abs(err) < 0.18 ? 'var(--warn)' : 'var(--bad)';
      const d = add('tapdot', pos(t), null); d.style.background = col;
      d.title = err == null ? 'Extra tap' : `${Math.round(Math.abs(err) * 1000)} ms ${err > 0 ? 'late' : 'early'}`;
      const m = add('ms', pos(t), err == null ? 'extra' : (err > 0 ? '+' : '') + Math.round(err * 1000)); m.style.color = col;
    });
  }

  App.modes.tap = {
    init() {
      $('tStart').onclick = () => run(false);
      $('tDemo').onclick = () => run(true);
      $('tNext').onclick = newBar;
      const st = App.progress.settings;
      $('tListen').onclick = () => { if (S.run) return; S.hint = true; NL.play(S.bar.notes, S.bar.ts, +$('tBpm').value, { countIn: S.bar.ts.num, metronome: true }); };
      const how = (hide) => { $('tHow').hidden = hide; $('tShowHow').hidden = !hide; st.tapHideHow = hide; App.save(); };
      $('tHideHow').onclick = (e) => { e.preventDefault(); how(true); };
      $('tShowHow').onclick = (e) => { e.preventDefault(); how(false); };
      $('tHow').hidden = !!st.tapHideHow; $('tShowHow').hidden = !st.tapHideHow;
      $('tGuides').onchange = () => { if (!S.run) draw(); };
      if (st.tapBpm) $('tBpm').value = st.tapBpm;
      $('tBpmV').textContent = $('tBpm').value;
      $('tBpm').oninput = () => { $('tBpmV').textContent = $('tBpm').value; st.tapBpm = +$('tBpm').value; App.save(); };
      $('tPad').addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
      window.addEventListener('keydown', (e) => {
        if (App.current !== 'tap' || e.repeat) return;
        if (e.code !== 'Space') return;
        if (/^(SELECT|TEXTAREA)$/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && !/range|checkbox/.test(e.target.type))) return;
        e.preventDefault(); // stop Space from scrolling the page or pressing a focused button
        tap();
      });
      newBar();
    },
    show() { if (!S.run) draw(); },
    hide() { stopRun(); },
    newBar,
    refresh() { if (!S.run) draw(); },
    resize() { if (!S.run) draw(); },
    state: S,
    score,
  };
})();
