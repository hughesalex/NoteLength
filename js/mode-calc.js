/* Note calculator: add up any notes, across as many bars as needed. */
(function () {
  const { $ } = App;
  const S = { ts: { num: 4, den: 4 }, built: [], hist: [], chal: 0, done: '', sel: null };
  const EPS = 1e-9;
  const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  const nth = (i) => ORD[i] || `${i + 1}th`;

  // Notes that start in one bar and carry on past its bar line. Written music doesn't allow that:
  // the note is split at the bar line and the parts are tied (rests are just split).
  function crossings(notes, barQ) {
    const out = [];
    let t = 0;
    notes.forEach((n, i) => {
      const o = t, e = t + NL.quarters(n); t = e;
      const b = Math.floor(o / barQ + EPS) + 1; // bar the note starts in
      if (b * barQ > o + EPS && b * barQ < e - EPS) out.push({ i, bar: b });
    });
    return out;
  }
  // Single note values (at most one dot), longest first, for splitting a length into tied notes.
  const VALUES = NL.parse('w h. h q. q 8. 8 16. 16').map((n) => ({ d: n.d, dots: n.dots, q: NL.quarters(n) }));
  function pieces(len) {
    const out = [];
    for (const v of VALUES) while (len >= v.q - EPS) { out.push(v); len -= v.q; }
    return out;
  }
  // Split every note that crosses a bar line. Before the line, shorter values come first, so
  // the longer ones land on the stronger beats; after it, longer values come first.
  function rewrite(notes, barQ) {
    const out = [], split = []; // split: [{ from: note, to: [notes] }]
    let t = 0;
    notes.forEach((n) => {
      const o = t, e = t + NL.quarters(n); t = e;
      const cuts = [];
      for (let b = Math.floor(o / barQ + EPS) + 1; b * barQ < e - EPS; b++) if (b * barQ > o + EPS) cuts.push(b * barQ);
      if (!cuts.length) { out.push(n); return; }
      const edges = [o, ...cuts, e], parts = [];
      for (let k = 0; k + 1 < edges.length; k++) {
        const ps = pieces(edges[k + 1] - edges[k]);
        parts.push(...(k === 0 ? ps.reverse() : ps));
      }
      const to = parts.map((v, k) => {
        const last = k === parts.length - 1;
        return { d: v.d, dots: v.dots, rest: n.rest, key: n.key, stacc: last && n.stacc, tie: last ? !!n.tie : !n.rest };
      });
      out.push(...to); split.push({ from: n, to });
    });
    return { notes: out, split };
  }
  const remember = () => { S.hist.push(S.built.map((n) => ({ ...n }))); S.done = ''; };
  function undo() {
    if (S.hist.length) S.built = S.hist.pop(); else S.built.pop();
    S.sel = null;
    S.done = ''; draw();
  }
  const CHALLENGES = [
    'Try <b>dotted minim + semibreve</b>. How many bars of 4/4 is that?',
    'Make exactly <b>one bar of 3/4</b> using a dotted note.',
    'Make <b>two bars of 6/8</b> using only dotted crotchets and quavers.',
    'Which is longer: <b>three quavers</b> or <b>a dotted crotchet</b>? Build both and compare.',
    'How many <b>semiquavers</b> fit in a <b>dotted minim</b>?',
  ];

  function draw() {
    const ts = S.ts, barQ = NL.barQuarters(ts);
    const totalQ = S.built.reduce((a, n) => a + NL.quarters(n), 0);
    const span = Math.max(barQ, Math.ceil((totalQ - 1e-9) / barQ) * barQ);
    const bad = crossings(S.built, barQ);
    const sounds = NL.sounds(S.built);
    if (S.sel != null && S.sel >= sounds.length) S.sel = null;
    const selIdx = sounds.length ? sounds[S.sel ?? sounds.length - 1].idx : [];
    const cols = S.built.map((n, i) => (bad.some((c) => c.i === i) ? '#c92a2a' : selIdx.includes(i) && sounds.length > 1 ? '#7048e8' : null));
    const barsAt = []; for (let b = 1; b * barQ < span - EPS; b++) barsAt.push(b * barQ);
    const g = NL.render($('cScore'), S.built, { num: span * ts.den / 4, den: ts.den }, { aids: App.aids(), width: App.fitWidth($('cPaper'), 640), tsLabel: `${ts.num}/${ts.den}`, fill: totalQ / span, noteColours: cols, barsAt });
    // Dashed bar lines where each bar ends (a note crossing one would be split and tied in real music).
    $('cPaper').querySelectorAll('.bline').forEach((e) => e.remove());
    const r = $('cRuler'); r.innerHTML = '';
    for (let b = 1; b * barQ <= span + 1e-9; b++) {
      // A note that starts right on the bar line leaves a gap for it just before the note.
      const x = (g.barX[b * barQ] ?? g.xAtQ(b * barQ)) * g.scale;
      if (b * barQ < span - 1e-9) {
        const d = document.createElement('div'); d.className = 'bline';
        d.style.left = 14 + x + 'px';
        d.style.top = 10 + g.stave.getYForLine(0) * g.scale + 'px';
        d.style.height = (g.stave.getYForLine(4) - g.stave.getYForLine(0)) * g.scale + 'px';
        $('cPaper').appendChild(d);
      }
      if (b * barQ <= totalQ + 1e-9 || b === 1) {
        const m = document.createElement('div'); m.className = 'bl';
        m.style.left = x + 'px';
        m.innerHTML = `<span>bar ${b} ends</span>`;
        r.appendChild(m);
      }
    }
    const beats = totalQ * ts.den / 4;
    $('cEq').textContent = S.built.length ? S.built.map((n, i) => (i ? (S.built[i - 1].tie ? ' ⁀ ' : ' + ') : '') + `${NL.frac(NL.beats(n, ts))} (${NL.name(n)})`).join('') : 'Tap or drag notes in from the right.';
    warn(bad);
    hits(g, sounds);
    alternatives(sounds);
    $('cTot').textContent = `${NL.frac(beats)} ${NL.unitName(ts, beats !== 1)}`;
    const bars = Math.floor(beats / ts.num + 1e-9), rem = beats - bars * ts.num;
    $('cConv').textContent = S.built.length ? `= ${bars} full bar${bars === 1 ? '' : 's'} of ${ts.num}/${ts.den}${rem > 1e-9 ? ` + ${NL.frac(rem)} ${NL.unitName(ts, rem !== 1)} over` : ' exactly ✓'}` : '';
  }

  function warn(bad) {
    const w = $('cWarn');
    w.className = 'calcwarn' + (bad.length ? '' : ' ok');
    if (!bad.length) { w.hidden = !S.done; w.innerHTML = S.done; return; }
    const lines = bad.map(({ i, bar }) => {
      const n = S.built[i];
      return `The ${nth(i)} note (${NL.name(n)}) starts in bar ${bar} but carries on past its bar line.`;
    });
    const rest = bad.every(({ i }) => S.built[i].rest);
    w.hidden = false;
    w.innerHTML = `<b>⚠ Not valid notation.</b> ${lines.join(' ')}
      In written music a note can't hang over a bar line: it's split at the line, and the parts are joined with a tie so it still lasts just as long${rest ? ' (a rest is simply split, with no tie)' : ''}.
      <div class="row"><button class="btn" id="cFix">Rewrite with ${rest ? 'split rests' : 'ties'}</button></div>`;
    $('cFix').onclick = () => {
      const r = rewrite(S.built, NL.barQuarters(S.ts));
      remember();
      S.built = r.notes;
      const what = r.split.map(({ from, to }) => `${NL.name(from)} → ${to.map((n) => NL.name(n)).join(from.rest ? ' + ' : ' ⁀ ')}`);
      S.done = `<b>✓ Rewritten</b> at the bar line: ${what.join('; ')}. Same total length, now valid notation. Undo puts it back.`;
      draw();
    };
  }

  // Click a note on the stave to choose it for "other ways to write it".
  function hits(g, sounds) {
    $('cPaper').querySelectorAll('.nhit').forEach((e) => e.remove());
    sounds.forEach((snd, k) => snd.idx.forEach((i) => {
      const h = document.createElement('div'); h.className = 'nhit';
      h.title = 'Show other ways to write this';
      h.style.left = 14 + (g.xs[i].x - 6) * g.scale + 'px';
      h.style.top = 10 + (g.stave.getYForLine(0) - 30) * g.scale + 'px';
      h.style.height = (g.stave.getYForLine(4) - g.stave.getYForLine(0) + 60) * g.scale + 'px';
      h.style.width = 26 * g.scale + 'px';
      h.onclick = () => { S.sel = k; draw(); };
      $('cPaper').appendChild(h);
    }));
  }
  const POOL = NL.VALUES.filter((v) => !(v.d === '16' && v.dots));
  function alternatives(sounds) {
    const box = $('cAlt');
    if (!sounds.length) { box.hidden = true; return; }
    const k = S.sel ?? sounds.length - 1, snd = sounds[k];
    const cur = snd.idx.map((i) => S.built[i]);
    const name = cur.map((n) => NL.name(n)).join(' ⁀ ');
    box.hidden = false;
    const which = sounds.length > 1 ? `${S.sel == null ? 'The last' : `The ${nth(k)}`} ${snd.rest ? 'rest' : 'sound'}` : `The ${snd.rest ? 'rest' : 'note'}`;
    if (snd.rest) { box.innerHTML = `${which}, ${name}, lasts ${NL.frac(snd.len * S.ts.den / 4)}. Rests are never tied: a longer silence is just written as rests one after another.`; return; }
    const key = (sp) => sp.map((v) => v.d + (v.dots ? '.' : '')).join('~');
    const curKey = key(cur.map((n) => ({ d: n.d, dots: n.dots })));
    const alts = App.modes.match.spellings(snd.len, POOL).filter((sp) => key(sp) !== curKey).sort((a, b) => a.length - b.length).slice(0, 5);
    box.innerHTML = `${which}, <b>${name}</b>, lasts ${NL.frac(snd.len * S.ts.den / 4)} ${NL.unitName(S.ts, snd.len * S.ts.den / 4 !== 1)}. `
      + (alts.length ? 'Other ways to write the same length (tap one to swap it in):' : 'There\'s no other simple way to write that length.')
      + `<div class="altrow"></div><div class="althint">Tap any note on the stave to choose it.</div>`;
    alts.forEach((sp) => {
      const b = document.createElement('button'); b.className = 'btn';
      b.textContent = sp.map((v) => NL.name(v)).join(' ⁀ ');
      b.onclick = () => {
        remember();
        const keyP = cur[0].key;
        const repl = sp.map((v, j) => ({ d: v.d, dots: v.dots, key: keyP, rest: false, tie: j < sp.length - 1 ? true : !!cur[cur.length - 1].tie }));
        S.built.splice(snd.idx[0], snd.idx.length, ...repl);
        S.sel = k;
        draw();
      };
      box.querySelector('.altrow').appendChild(b);
    });
  }

  function add(n) { remember(); S.sel = null; S.built.push({ ...n, key: App.pitchFor(n, S.built.length) }); draw(); }
  function palette() {
    App.tilePalette($('cPalette'), S.ts, add, { hint: 'Tap a note, drag it onto the stave, or press its number key', keys: true });
    $('cChal').innerHTML = '💡 ' + CHALLENGES[S.chal % CHALLENGES.length] + ' <a href="#" id="nextChal" style="color:var(--accent)">another</a>';
    $('nextChal').onclick = (e) => { e.preventDefault(); S.chal++; palette(); };
  }

  App.modes.calc = {
    init() {
      $('cTs').onchange = (e) => { S.ts = App.parseTs(e.target.value); S.done = ''; palette(); draw(); };
      $('cUndo').onclick = undo;
      $('cClear').onclick = () => { if (S.built.length) remember(); S.built = []; draw(); };
      $('cPlay').onclick = () => {
        const totalQ = S.built.reduce((a, n) => a + NL.quarters(n), 0);
        NL.play(S.built, { num: Math.ceil(totalQ * S.ts.den / 4) || 1, den: S.ts.den }, 80, { countIn: S.ts.num });
      };
      window.addEventListener('keydown', (e) => {
        if (App.current !== 'calc' || e.target.tagName === 'SELECT') return;
        if (/^[1-8]$/.test(e.key)) add(App.KEYS[+e.key - 1]);
        if (e.key === 'Backspace') { e.preventDefault(); undo(); }
      });
    },
    show() { palette(); draw(); },
    refresh() { if (App.current === 'calc') { palette(); draw(); } },
    resize: draw,
    state: S,
  };
})();
