/* Fill a bar: drag notes onto a grand staff until the bar is exactly full. */
(function () {
  const { $ } = App;
  const S = { ts: { num: 4, den: 4 }, built: [] };

  function draw() {
    const ts = S.ts;
    const total = S.built.reduce((a, n) => a + NL.beats(n, ts), 0);
    NL.render($('fScore'), S.built, ts, { grand: true, gap: 150, aids: App.aids(), width: App.fitWidth($('fWrap').parentElement, 560, 0), fill: total / ts.num });
    $('fReadout').innerHTML = `${NL.frac(total)} <small>of ${ts.num} ${NL.unitName(ts)}</small>`;
    $('fMeter').firstElementChild.style.width = (100 * total / ts.num) + '%';
    const full = Math.abs(total - ts.num) < 1e-9;
    $('fMeter').classList.toggle('full', full);
    if (full) msg('Bar complete ✓  ' + S.built.map((n) => NL.frac(NL.beats(n, ts))).join(' + ') + ' = ' + ts.num);
  }
  const msg = (t) => { $('fMsg').textContent = t; };

  function add(n) {
    const ts = S.ts;
    const used = S.built.reduce((a, x) => a + NL.beats(x, ts), 0);
    const need = NL.beats(n, ts);
    if (used + need > ts.num + 1e-9) {
      msg(`A ${NL.name(n)} lasts ${NL.frac(need)}, but only ${NL.frac(ts.num - used)} ${NL.unitName(ts, ts.num - used !== 1)} left in this bar.`);
      const w = $('fWrap'); w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
      return;
    }
    S.built.push({ ...n, key: App.pitchFor(n, S.built.length) });
    msg(`Added a ${NL.name(n)} (${NL.frac(need)} ${NL.unitName(ts, need !== 1)}).`);
    draw();
  }

  const palette = () => App.tilePalette($('fPalette'), S.ts, add);

  App.modes.fill = {
    init() {
      $('fTs').onchange = (e) => { S.ts = App.parseTs(e.target.value); S.built = []; msg('New bar.'); palette(); draw(); };
      $('fUndo').onclick = () => { S.built.pop(); msg(''); draw(); };
      $('fClear').onclick = () => { S.built = []; msg(''); draw(); };
      $('fPlay').onclick = () => NL.play(S.built, S.ts, 80, { countIn: S.ts.num });
    },
    show() { palette(); draw(); },
    refresh() { if (App.current === 'fill') { palette(); draw(); } },
    resize: draw,
    state: S,
  };
})();
