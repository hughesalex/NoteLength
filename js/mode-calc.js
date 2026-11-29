/* Note calculator: add up any notes, across as many bars as needed. */
(function () {
  const { $ } = App;
  const S = { ts: { num: 4, den: 4 }, built: [], chal: 0 };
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
    const g = NL.render($('cScore'), S.built, { num: span * ts.den / 4, den: ts.den }, { aids: App.aids(), width: Math.max(420, Math.min(640, ($('cPaper').clientWidth - 30) / 1.25)), tsLabel: `${ts.num}/${ts.den}`, fill: totalQ / span });
    // Dashed bar lines where each bar ends (a note crossing one would be split and tied in real music).
    $('cPaper').querySelectorAll('.bline').forEach((e) => e.remove());
    const r = $('cRuler'); r.innerHTML = '';
    for (let b = 1; b * barQ <= span + 1e-9; b++) {
      const x = g.xAtQ(b * barQ) * g.scale;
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
    $('cEq').textContent = S.built.length ? S.built.map((n) => `${NL.frac(NL.beats(n, ts))} (${NL.name(n)})`).join(' + ') : 'Tap or drag notes in from the right.';
    $('cTot').textContent = `${NL.frac(beats)} ${NL.unitName(ts, beats !== 1)}`;
    const bars = Math.floor(beats / ts.num + 1e-9), rem = beats - bars * ts.num;
    $('cConv').textContent = S.built.length ? `= ${bars} full bar${bars === 1 ? '' : 's'} of ${ts.num}/${ts.den}${rem > 1e-9 ? ` + ${NL.frac(rem)} ${NL.unitName(ts, rem !== 1)} over` : ' exactly ✓'}` : '';
  }

  function add(n) { S.built.push({ ...n, key: App.pitchFor(n, S.built.length) }); draw(); }
  function palette() {
    App.tilePalette($('cPalette'), S.ts, add, { hint: 'Tap a note, drag it, or press its number key', keys: true });
    $('cChal').innerHTML = '💡 ' + CHALLENGES[S.chal % CHALLENGES.length] + ' <a href="#" id="nextChal" style="color:var(--accent)">another</a>';
    $('nextChal').onclick = (e) => { e.preventDefault(); S.chal++; palette(); };
  }

  App.modes.calc = {
    init() {
      $('cTs').onchange = (e) => { S.ts = App.parseTs(e.target.value); palette(); draw(); };
      $('cUndo').onclick = () => { S.built.pop(); draw(); };
      $('cClear').onclick = () => { S.built = []; draw(); };
      $('cPlay').onclick = () => {
        const totalQ = S.built.reduce((a, n) => a + NL.quarters(n), 0);
        NL.play(S.built, { num: Math.ceil(totalQ * S.ts.den / 4) || 1, den: S.ts.den }, 80, { countIn: S.ts.num });
      };
      window.addEventListener('keydown', (e) => {
        if (App.current !== 'calc' || e.target.tagName === 'SELECT') return;
        if (/^[1-8]$/.test(e.key)) add(App.KEYS[+e.key - 1]);
        if (e.key === 'Backspace') { e.preventDefault(); S.built.pop(); draw(); }
      });
    },
    show() { palette(); draw(); },
    refresh() { if (App.current === 'calc') { palette(); draw(); } },
    state: S,
  };
})();
