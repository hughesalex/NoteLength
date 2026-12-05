/* Rhythm blocks: build a bar from blocks whose width is the note's length. */
(function () {
  const { $ } = App;
  const S = { ts: { num: 4, den: 4 }, built: [] };
  const BCOL = NL.LCOL;

  function draw() {
    const ts = S.ts, barQ = NL.barQuarters(ts);
    const usedQ = S.built.reduce((a, n) => a + NL.quarters(n), 0);
    let acc = 0;
    const cols = S.built.map((n) => { acc += NL.quarters(n); return acc > barQ + 1e-9 ? '#c92a2a' : null; });
    NL.render($('bScore'), S.built, ts, { aids: App.aids(), width: App.fitWidth($('bScore').parentElement, 680), noteColours: cols, fill: usedQ / barQ });
    const lane = $('lane'); lane.innerHTML = '';
    const step = ts.den === 8 ? 0.5 : 0.25;
    for (let q = 0; q < barQ - 1e-9; q += step) {
      const c = document.createElement('div');
      const isBeat = Math.abs((q / (ts.den === 8 ? 1.5 : 4 / ts.den)) % 1) < 1e-6;
      Object.assign(c.style, { position: 'absolute', top: 0, bottom: 0, left: (q / barQ) * 100 + '%', borderLeft: isBeat ? '2px solid #e6dfd3' : '1px solid #f3eee6' });
      c.innerHTML = `<span style="position:absolute;bottom:2px;left:3px;font:${isBeat ? '700 12px' : '10px'} system-ui;color:#a39b92">${NL.countLabel(q, ts)}</span>`;
      lane.appendChild(c);
    }
    let t = 0;
    S.built.forEach((n) => {
      const b = document.createElement('div');
      const over = t + NL.quarters(n) > barQ + 1e-9;
      Object.assign(b.style, { position: 'absolute', top: '6px', height: '34px', borderRadius: '6px', left: `calc(${(t / barQ) * 100}% + 2px)`, width: `calc(${(NL.quarters(n) / barQ) * 100}% - 4px)`, color: '#fff', font: '12px/34px system-ui', paddingLeft: '6px', overflow: 'hidden', whiteSpace: 'nowrap',
        background: n.rest ? 'repeating-linear-gradient(45deg,#adb5bd 0 6px,#ced4da 6px 12px)' : BCOL[n.d], opacity: over ? 0.55 : 1, outline: over ? '2px solid #c92a2a' : 'none' });
      b.textContent = NL.name(n);
      lane.appendChild(b);
      t += NL.quarters(n);
    });
    const used = usedQ * ts.den / 4;
    const eq = $('bEq');
    const parts = S.built.map((n) => NL.frac(NL.beats(n, ts)));
    const full = Math.abs(used - ts.num) < 1e-9;
    eq.className = 'eq' + (full ? ' ok' : used > ts.num ? ' over' : '');
    lane.parentElement.classList.toggle('over', used > ts.num + 1e-9); // "spills over" label only when it really does
    const tail = full ? ': a full bar ✓' : used > ts.num ? `: ${NL.frac(used - ts.num)} too many!` : `, ${NL.frac(ts.num - used)} still to fill`;
    eq.innerHTML = parts.length ? `${parts.join(' + ')} = <span class="tot">${NL.frac(used)} ${NL.unitName(ts, used !== 1)}</span>${tail}` : `<span class="tot">0</span> of ${ts.num} ${NL.unitName(ts)}`;
  }

  function palette() {
    const p = $('bPalette'); p.innerHTML = '';
    const unit = NL.unitName(S.ts);
    [['Notes', NL.PALETTE.filter((n) => !n.rest)], ['Rests', NL.PALETTE.filter((n) => n.rest)]].forEach(([title, list]) => {
      const col = document.createElement('div'); col.className = 'pcol';
      col.innerHTML = `<h4><span>${title}</span><span>length in ${unit}</span></h4>`;
      list.forEach((n) => {
        const r = document.createElement('div'); r.className = 'prow';
        const g = document.createElement('div');
        NL.glyph(g, n, { w: 64, h: 100, aids: App.aids() });
        const svg = g.querySelector('svg');
        svg.setAttribute('viewBox', '14 22 36 66'); svg.style.width = '24px'; svg.style.height = '44px'; svg.style.background = '#fff'; svg.style.borderRadius = '4px';
        const lab = document.createElement('div'); lab.className = 'lab';
        lab.appendChild(svg);
        lab.insertAdjacentHTML('beforeend', `<span>${NL.cap(NL.name(n))}</span>`);
        r.appendChild(lab);
        const tr = document.createElement('div'); tr.className = 'track';
        tr.innerHTML = `<div class="blk2${n.rest ? ' rest' : ''}" style="width:${(NL.quarters(n) / 4) * 100}%;${n.rest ? '' : 'background:' + BCOL[n.d]}">${NL.frac(NL.beats(n, S.ts))}</div>`;
        r.appendChild(tr);
        NL.draggable(r, () => n, (note) => { S.built.push({ ...note, key: App.pitchFor(note, S.built.length) }); draw(); });
        col.appendChild(r);
      });
      p.appendChild(col);
    });
  }

  App.modes.blocks = {
    init() {
      $('bTs').onchange = (e) => { S.ts = App.parseTs(e.target.value); S.built = []; palette(); draw(); };
      $('bUndo').onclick = () => { S.built.pop(); draw(); };
      $('bClear').onclick = () => { S.built = []; draw(); };
      $('bPlay').onclick = () => NL.play(S.built, S.ts, 80, { countIn: S.ts.num });
    },
    show() { palette(); draw(); },
    refresh() { if (App.current === 'blocks') { palette(); draw(); } },
    resize: draw,
    state: S,
  };
})();
