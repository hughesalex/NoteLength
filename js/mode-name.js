/* Name & count: read a generated bar, name every note, mark each length on a semiquaver grid. */
(function () {
  const { $ } = App;
  const COLOURS = ['#7048e8', '#1098ad', '#e8590c', '#2f9e44', '#c2255c', '#3b5bdb', '#f08c00', '#5c940d', '#ae3ec9', '#0b7285', '#d6336c', '#495057'];
  const NAMES = ['semibreve', 'dotted minim', 'minim', 'dotted crotchet', 'crotchet', 'dotted quaver', 'quaver', 'semiquaver'];
  const S = { bar: null, ends: [], active: 0, checked: false, warned: false, hover: -1 };
  const col = (i) => COLOURS[i % COLOURS.length];
  // Length (in sections) of note i, given the list of note end positions.
  const lenOf = (ends, i) => (ends[i] == null ? null : ends[i] - (i ? ends[i - 1] ?? 0 : 0));
  const cellsInBar = (ts) => Math.round(NL.barQuarters(ts) * 4);

  function newBar() {
    S.bar = NL.generate(App.level());
    draw();
  }

  // Draw the notation and the numbered markers. Safe to call again (e.g. on resize) without losing answers.
  function renderScore() {
    const { notes, ts } = S.bar;
    const geo = NL.render($('score'), notes, ts, { aids: App.aids(), width: App.fitWidth($('sheet'), 680), noteColours: notes.map((_, i) => col(i)) });
    $('sheet').querySelectorAll('.num').forEach((e) => e.remove());
    notes.forEach((n, i) => {
      const d = document.createElement('div');
      d.className = 'num'; d.textContent = i + 1; d.style.background = col(i);
      d.style.left = 14 + geo.xs[i].head * geo.scale + 'px';
      d.style.top = 10 + (geo.stave.getYForLine(4) + 34) * geo.scale + 'px';
      $('sheet').appendChild(d);
    });
  }

  function draw() {
    const { notes, ts } = S.bar;
    S.ends = []; S.active = 0; S.checked = false; S.warned = false; S.hover = -1;
    $('readSub').textContent = `Level ${S.bar.level}. Time signature ${NL.tsLabel(ts)}: count in ${NL.unitName(ts)}.`
      + (ts.swing ? ' Swing: pairs of quavers are played long-short, but still written and counted as halves.' : '')
      + (ts.den === 8 ? ' In 6/8 the quavers are grouped in threes: two big beats of three quavers each.' : '');
    renderScore();
    const cards = $('cards'); cards.innerHTML = '';
    notes.forEach((n, i) => {
      const c = document.createElement('div');
      c.className = 'card'; c.style.setProperty('--c', col(i));
      const nameOpts = NAMES.map((x) => `<option>${x}${n.rest ? ' rest' : ''}</option>`).join('');
      const beatOpts = ['¼', '½', '¾', '1', '1½', '2', '3', '4', '6'].map((x) => `<option>${x}</option>`).join('');
      c.innerHTML = `<div class="h"><b>${i + 1}</b> &nbsp;${n.rest ? 'rest' : 'note'}</div>
        <select class="nm"><option value="">What is it?</option>${nameOpts}</select>
        ${App.byNumber() ? `<select class="bt"><option value="">How many ${NL.unitName(ts)}?</option>${beatOpts}</select>` : '<div class="len"></div>'}
        <div class="why"></div>`;
      c.onclick = (e) => {
        if (e.target.tagName !== 'SELECT' && !App.byNumber() && i <= S.ends.length && !S.checked) { S.active = i; S.ends.length = i; drawCells(); }
      };
      cards.appendChild(c);
    });
    $('divide').hidden = App.byNumber();
    $('tl').hidden = true;
    $('sumLine').hidden = true;
    $('fb').textContent = '';
    drawCells();
  }

  function drawCells(hover = -1) {
    const { notes, ts } = S.bar;
    const N = cellsInBar(ts);
    const wrap = $('cells'); wrap.innerHTML = '';
    const owner = new Array(N).fill(-1);
    S.ends.forEach((end, i) => { const st = i ? S.ends[i - 1] : 0; for (let c = st; c < end; c++) owner[c] = i; });
    const start = S.active ? S.ends[S.active - 1] : 0;
    const correct = S.checked ? NL.onsets(notes).map((o, i) => Math.round((o + NL.quarters(notes[i])) * 4)) : null;
    for (let c = 0; c < N; c++) {
      const q = c / 4;
      const isBeat = Math.abs((q / (ts.den === 8 ? 1.5 : 4 / ts.den)) % 1) < 1e-6;
      const d = document.createElement('div');
      d.className = 'cell2' + (isBeat ? ' beat' : '');
      d.innerHTML = `<span>${NL.countLabel(q, ts)}</span>`;
      let o = owner[c], preview = false;
      if (hover >= start && c >= start && c <= hover && S.active < notes.length && !S.checked) { o = S.active; preview = true; }
      if (o >= 0) {
        const f = document.createElement('div');
        f.className = 'fill' + (notes[o].rest ? ' rest' : '');
        f.style.background = col(o);
        const st = o ? (S.ends[o - 1] ?? start) : 0;
        if (c === st) f.textContent = o + 1;
        d.appendChild(f);
        if (preview) d.classList.add('preview');
        if (correct && lenOf(S.ends, o) !== lenOf(correct, o)) d.classList.add('wrong');
      }
      // Only redraw when the hovered section changes (redrawing under the pointer swallows clicks).
      d.onmouseenter = () => { if (!S.checked && S.hover !== c) drawCells(c); };
      d.onpointerdown = (e) => { e.preventDefault(); clickCell(c, owner); };
      wrap.appendChild(d);
    }
    S.hover = hover;
    wrap.onmouseleave = () => { if (!S.checked) drawCells(); };
    // After checking: all lengths right → the bar turns green; otherwise the correct lengths appear right underneath.
    const lensOk = !!correct && correct.every((_, i) => lenOf(S.ends, i) === lenOf(correct, i));
    wrap.classList.toggle('allok', lensOk);
    $('ansT').hidden = $('cellsAns').hidden = !correct || lensOk;
    if (correct && !lensOk) drawAnswerRow(correct);
    const n = notes[S.active];
    $('divide').style.setProperty('--c', col(S.active));
    $('divT').innerHTML = S.checked ? (lensOk ? '<span class="okmsg">✓ All lengths right</span>' : 'Your answer (red underline = wrong length), with the correct lengths underneath:')
      : S.active < notes.length ? `Click the section where <b>${n.rest ? 'rest' : 'note'} ${S.active + 1}</b> ends.` : 'All marked. Now press Check, or click a section to change it.';
    const left = N - (S.ends.at(-1) || 0);
    $('scale').textContent = `1 section = a semiquaver (¼ of a crotchet). ${S.ends.length ? `${left} section${left === 1 ? '' : 's'} left.` : `${N} sections in this bar.`}`;
    [...$('cards').children].forEach((card, i) => {
      card.classList.toggle('active', i === S.active && !S.checked && !App.byNumber());
      const len = card.querySelector('.len');
      if (!len) return;
      const cells = S.ends[i] != null ? S.ends[i] - (i ? S.ends[i - 1] : 0) : null;
      const b = cells / 4 * ts.den / 4;
      len.innerHTML = cells ? `<b>${cells}</b> section${cells === 1 ? '' : 's'} = ${NL.frac(b)} ${NL.unitName(ts, b !== 1)}` : '';
    });
  }

  // The correct division of the bar, drawn on the same grid directly under the user's answer.
  function drawAnswerRow(correct) {
    const { notes, ts } = S.bar;
    const N = cellsInBar(ts);
    const row = $('cellsAns'); row.innerHTML = '';
    const owner = new Array(N).fill(-1);
    correct.forEach((end, i) => { const st = i ? correct[i - 1] : 0; for (let c = st; c < end; c++) owner[c] = i; });
    for (let c = 0; c < N; c++) {
      const q = c / 4;
      const isBeat = Math.abs((q / (ts.den === 8 ? 1.5 : 4 / ts.den)) % 1) < 1e-6;
      const d = document.createElement('div');
      d.className = 'cell2' + (isBeat ? ' beat' : '');
      const o = owner[c];
      if (o >= 0) {
        const f = document.createElement('div');
        f.className = 'fill' + (notes[o].rest ? ' rest' : '');
        f.style.background = col(o);
        if (c === (o ? correct[o - 1] : 0)) f.textContent = `${o + 1} · ${NL.name(notes[o])}`;
        d.appendChild(f);
        if (lenOf(S.ends, o) !== lenOf(correct, o)) d.classList.add('fixed');
      }
      row.appendChild(d);
    }
  }

  function clickCell(c, owner) {
    if (S.checked) return;
    const n = S.bar.notes.length;
    const start = S.active ? S.ends[S.active - 1] : 0;
    if (c < start || S.active >= n) {
      const j = owner[c];
      if (j < 0) return;
      S.active = j; S.ends.length = j;
    }
    S.ends[S.active] = c + 1;
    S.ends.length = S.active + 1;
    S.active = Math.min(S.active + 1, n);
    drawCells(c);
  }

  function drawAnswer() {
    const { notes, ts } = S.bar;
    const g = $('grid'); g.innerHTML = '';
    const total = NL.barQuarters(ts);
    const step = ts.den === 8 ? 0.5 : 0.25;
    for (let q = 0; q < total - 1e-9; q += step) {
      const c = document.createElement('div');
      const isBeat = Math.abs((q / (ts.den === 8 ? 1.5 : 4 / ts.den)) % 1) < 1e-6;
      c.className = 'cell' + (isBeat ? ' beat' : '');
      c.style.left = (q / total) * 100 + '%';
      c.innerHTML = `<span>${NL.countLabel(q, ts)}</span>`;
      g.appendChild(c);
    }
    const on = NL.onsets(notes);
    const parts = [];
    notes.forEach((n, i) => {
      const b = document.createElement('div');
      b.className = 'blk' + (n.rest ? ' rest' : '');
      b.style.background = col(i);
      b.style.left = `calc(${(on[i] / total) * 100}% + 2px)`;
      b.style.width = `calc(${(NL.quarters(n) / total) * 100}% - 4px)`;
      b.textContent = `${i + 1} · ${NL.name(n)}`;
      b.title = NL.name(n);
      g.appendChild(b);
      parts.push(NL.frac(NL.beats(n, ts)));
    });
    const sum = `${parts.join(' + ')} = <b>${ts.num}</b> ${NL.unitName(ts)}: a full bar of ${ts.num}/${ts.den}`;
    $('running').innerHTML = sum;
    return sum;
  }

  function check() {
    if (S.checked) return;
    const { notes, ts } = S.bar;
    const unmarked = App.byNumber() ? [] : notes.map((_, i) => i).filter((i) => S.ends[i] == null);
    if (unmarked.length && !S.warned) {
      S.warned = true;
      $('fb').textContent = `You haven't marked the length of note${unmarked.length > 1 ? 's' : ''} ${unmarked.map((i) => i + 1).join(', ')} yet. Mark ${unmarked.length > 1 ? 'them' : 'it'}, or press Check again to see the answers.`;
      return;
    }
    let names = 0, lens = 0;
    const results = [];
    S.checked = true;
    [...$('cards').children].forEach((c, i) => {
      const n = notes[i];
      const correctName = NL.name(n);
      const correctBeats = NL.frac(NL.beats(n, ts));
      const sections = Math.round(NL.quarters(n) * 4);
      const nm = c.querySelector('.nm').value;
      let given = null;
      if (App.byNumber()) given = c.querySelector('.bt').value || null;
      else if (S.ends[i] != null) given = S.ends[i] - (i ? S.ends[i - 1] : 0);
      const nameOk = nm === correctName;
      const lenOk = App.byNumber() ? given === correctBeats : given === sections;
      names += nameOk; lens += lenOk;
      results.push({ name: correctName, nameOk, lenOk });
      c.classList.toggle('ok', nameOk && lenOk);
      c.classList.toggle('bad', !(nameOk && lenOk));
      let nameMsg = nameOk ? '✓ Name right' : !nm ? `✗ Name not chosen: it's a ${correctName}` : `✗ Not a ${nm}: it's a ${correctName}`;
      if (!nameOk && n.stacc && nm.startsWith('dotted')) nameMsg += ' (that dot is staccato, not a dotted note)';
      if (!nameOk && n.dots && nm && !nm.startsWith('dotted')) nameMsg += ' (look for the dot beside the head)';
      if (!nameOk && !n.rest && nm && (nm.includes('minim') !== (n.d === 'h')) && (n.d === 'h' || n.d === 'q')) nameMsg += n.d === 'h' ? ' (hollow head = minim)' : ' (filled head = crotchet)';
      let lenMsg;
      if (lenOk) lenMsg = '✓ Length right';
      else if (given == null) lenMsg = `✗ Length not marked: it lasts ${correctBeats} (${sections} sections)`;
      else lenMsg = `✗ Length: you gave ${App.byNumber() ? given : `${given} sections`}, it lasts ${correctBeats} (${sections} sections)`;
      if (!lenOk && n.dots) lenMsg += ` = ${NL.frac(NL.BASE[n.d] * ts.den / 4)} + half again`;
      c.querySelector('.why').innerHTML = `<div style="color:${nameOk ? 'var(--ok)' : 'var(--bad)'}">${nameMsg}</div><div style="color:${lenOk ? 'var(--ok)' : 'var(--bad)'};margin-top:2px">${lenMsg}</div>`;
    });
    const N = notes.length;
    $('fb').textContent = `Names ${names} of ${N} right · lengths ${lens} of ${N} right`;
    if (!App.byNumber()) drawCells();
    // With the grid, the answer is shown in the grid itself; the separate answer bar is only for "answer with numbers".
    const sum = drawAnswer();
    $('tl').hidden = !App.byNumber();
    $('sumLine').innerHTML = sum; $('sumLine').hidden = App.byNumber();
    App.record(results, { level: S.bar.level, ts: NL.tsLabel(ts) });
  }

  App.modes.name = {
    init() {
      $('check').onclick = check;
      $('next').onclick = newBar;
      $('play').onclick = () => NL.play(S.bar.notes, S.bar.ts, 60, { countIn: S.bar.ts.num, metronome: true });
      newBar();
    },
    show() {},
    newBar,
    redraw: draw,
    refresh: draw,
    resize: renderScore,
    state: S,
  };
})();
