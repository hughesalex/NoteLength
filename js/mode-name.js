/* Name & count: read a generated bar (or two), name every note, mark how long each sound lasts on a semiquaver grid.
 * Notes joined by a tie are one sound: each written note is named, but the sound gets one length. */
(function () {
  const { $ } = App;
  const COLOURS = ['#7048e8', '#1098ad', '#e8590c', '#2f9e44', '#c2255c', '#3b5bdb', '#f08c00', '#5c940d', '#ae3ec9', '#0b7285', '#d6336c', '#495057'];
  const NAMES = ['semibreve', 'dotted minim', 'minim', 'dotted crotchet', 'crotchet', 'dotted quaver', 'quaver', 'semiquaver'];
  const BEAT_CHOICES = ['¼', '½', '¾', '1', '1¼', '1½', '1¾', '2', '2¼', '2½', '2¾', '3', '3½', '4', '4½', '5', '6', '7', '8'];
  // S.ends[k] = grid section where sound k ends.
  const S = { bar: null, sounds: [], ends: [], active: 0, checked: false, warned: false, hover: -1 };
  const col = (i) => COLOURS[i % COLOURS.length];
  // Length (in sections) of sound k, given the list of end positions.
  const lenOf = (ends, k) => (ends[k] == null ? null : ends[k] - (k ? ends[k - 1] ?? 0 : 0));
  const cellsInBar = (ts) => Math.round(NL.barQuarters(ts) * 4);
  const span = () => NL.spanTs(S.bar.ts, S.bar.bars);
  const isBeatAt = (q, ts) => Math.abs((q / (ts.den === 8 ? 1.5 : 4 / ts.den)) % 1) < 1e-6;
  const soundName = (snd) => snd.idx.map((i) => NL.name(S.bar.notes[i])).join(' ⁀ ');
  const soundParts = (snd, ts) => snd.idx.map((i) => NL.frac(NL.beats(S.bar.notes[i], ts)));

  function newBar() {
    S.bar = NL.generate(App.level());
    S.bar.bars ||= 1;
    draw();
  }

  // Draw the notation and the numbered markers. Safe to call again (e.g. on resize) without losing answers.
  function renderScore() {
    const { notes, ts, bars } = S.bar;
    const soundOf = [];
    S.sounds.forEach((snd, k) => snd.idx.forEach((i) => (soundOf[i] = k)));
    const barsAt = []; for (let b = 1; b < bars; b++) barsAt.push(b * NL.barQuarters(ts));
    const geo = NL.render($('score'), notes, span(), { aids: App.aids(), width: App.fitWidth($('sheet'), bars > 1 ? 900 : 680), noteColours: notes.map((_, i) => col(soundOf[i])), tsLabel: `${ts.num}/${ts.den}`, barsAt, barLines: true });
    $('sheet').querySelectorAll('.num').forEach((e) => e.remove());
    notes.forEach((n, i) => {
      const d = document.createElement('div');
      d.className = 'num'; d.textContent = soundOf[i] + 1; d.style.background = col(soundOf[i]);
      d.style.left = 14 + geo.xs[i].head * geo.scale + 'px';
      d.style.top = 10 + (geo.stave.getYForLine(4) + 34) * geo.scale + 'px';
      $('sheet').appendChild(d);
    });
  }

  function draw() {
    const { notes, ts, bars } = S.bar;
    S.sounds = NL.sounds(notes);
    S.ends = []; S.active = 0; S.checked = false; S.warned = false; S.hover = -1;
    const tied = notes.some((n) => n.tie);
    $('readSub').textContent = `Level ${S.bar.level}. Time signature ${NL.tsLabel(ts)}: count in ${NL.unitName(ts)}.`
      + (bars > 1 ? ` Two bars this time.` : '')
      + (tied ? ' The curved line is a tie: it joins two notes of the same pitch into one sound. Play the first and hold it through the second, so name both notes but mark one length.' : '')
      + (ts.swing ? ' Swing: pairs of quavers are played long-short, but still written and counted as halves.' : '')
      + (ts.den === 8 ? ' In 6/8 the quavers are grouped in threes: two big beats of three quavers each.' : '');
    renderScore();
    const cards = $('cards'); cards.innerHTML = '';
    S.sounds.forEach((snd, k) => {
      const c = document.createElement('div');
      c.className = 'card' + (snd.idx.length > 1 ? ' tied' : ''); c.style.setProperty('--c', col(k));
      const sel = (n) => `<select class="nm"><option value="">${snd.idx.length > 1 ? 'Which note?' : 'What is it?'}</option>${NAMES.map((x) => `<option>${x}${n.rest ? ' rest' : ''}</option>`).join('')}</select>`;
      const names = snd.idx.map((i) => sel(notes[i])).join('<div class="tiesym">⁀ tied to</div>');
      const unitQ = NL.unitName(ts);
      c.innerHTML = `<div class="h"><b>${k + 1}</b> &nbsp;${snd.rest ? 'rest' : snd.idx.length > 1 ? `${snd.idx.length} tied notes = one sound` : 'note'}</div>
        ${names}
        ${App.byNumber() ? `<select class="bt"><option value="">${snd.idx.length > 1 ? `Whole sound: how many ${unitQ}?` : `How many ${unitQ}?`}</option>${BEAT_CHOICES.map((x) => `<option>${x}</option>`).join('')}</select>` : '<div class="len"></div>'}
        <div class="why"></div>`;
      c.onclick = (e) => {
        if (e.target.tagName !== 'SELECT' && !App.byNumber() && k <= S.ends.length && !S.checked) { S.active = k; S.ends.length = k; drawCells(); }
      };
      cards.appendChild(c);
    });
    $('divide').hidden = App.byNumber();
    $('tl').hidden = true;
    $('sumLine').hidden = true;
    $('fb').textContent = '';
    buildGrid();
    drawCells();
  }

  // One block per bar, each with the user's row and (after a wrong check) the answer row right under it.
  function buildGrid() {
    const { ts, bars } = S.bar;
    const wrap = $('cells'); wrap.innerHTML = '';
    for (let b = 0; b < bars; b++) {
      const seg = document.createElement('div'); seg.className = 'barseg';
      if (bars > 1) seg.insertAdjacentHTML('beforeend', `<div class="barlbl">Bar ${b + 1}</div>`);
      const u = document.createElement('div'); u.className = 'urow';
      const a = document.createElement('div'); a.className = 'arow'; a.hidden = true;
      seg.append(u, a); wrap.appendChild(seg);
    }
    wrap.onmouseleave = () => { if (!S.checked) drawCells(); };
  }
  const rows = (cls) => [...$('cells').querySelectorAll('.' + cls)];

  function drawCells(hover = -1) {
    const { ts } = S.bar;
    const BC = cellsInBar(ts), N = BC * S.bar.bars, K = S.sounds.length;
    const owner = new Array(N).fill(-1);
    S.ends.forEach((end, k) => { const st = k ? S.ends[k - 1] : 0; for (let c = st; c < end; c++) owner[c] = k; });
    const start = S.active ? S.ends[S.active - 1] : 0;
    const correct = S.checked ? S.sounds.map((snd) => Math.round((snd.on + snd.len) * 4)) : null;
    const urows = rows('urow');
    urows.forEach((r) => r.replaceChildren());
    for (let c = 0; c < N; c++) {
      const q = (c % BC) / 4;
      const d = document.createElement('div');
      d.className = 'cell2' + (isBeatAt(q, ts) ? ' beat' : '');
      d.innerHTML = `<span>${NL.countLabel(q, ts)}</span>`;
      let o = owner[c], preview = false;
      if (hover >= start && c >= start && c <= hover && S.active < K && !S.checked) { o = S.active; preview = true; }
      if (o >= 0) {
        const f = document.createElement('div');
        f.className = 'fill' + (S.sounds[o].rest ? ' rest' : '');
        f.style.background = col(o);
        const st = o ? (S.ends[o - 1] ?? start) : 0;
        if (c === st) f.textContent = o + 1;
        else if (c % BC === 0) f.textContent = `${o + 1}…`; // carried over the bar line
        d.appendChild(f);
        if (preview) d.classList.add('preview');
        if (correct && lenOf(S.ends, o) !== lenOf(correct, o)) d.classList.add('wrong');
      }
      // Only redraw when the hovered section changes (redrawing under the pointer swallows clicks).
      d.onmouseenter = () => { if (!S.checked && S.hover !== c) drawCells(c); };
      d.onpointerdown = (e) => { e.preventDefault(); clickCell(c, owner); };
      urows[Math.floor(c / BC)].appendChild(d);
    }
    S.hover = hover;
    // After checking: all lengths right → the grid turns green; otherwise the correct lengths appear right underneath.
    const lensOk = !!correct && correct.every((_, k) => lenOf(S.ends, k) === lenOf(correct, k));
    $('cells').classList.toggle('allok', lensOk);
    rows('arow').forEach((r) => (r.hidden = !correct || lensOk));
    if (correct && !lensOk) drawAnswerRow(correct);
    const snd = S.sounds[S.active];
    $('divide').style.setProperty('--c', col(S.active));
    $('divT').innerHTML = S.checked ? (lensOk ? '<span class="okmsg">✓ All lengths right</span>' : 'Your answer (red underline = wrong length), with the correct lengths underneath:')
      : S.active < K ? `Click the section where <b>${snd.rest ? 'rest' : snd.idx.length > 1 ? 'the tied sound' : 'note'} ${S.active + 1}</b> ends.${snd.idx.length > 1 ? ' (Tied notes are one sound, so mark where the last one ends.)' : ''}` : 'All marked. Now press Check, or click a section to change it.';
    const left = N - (S.ends.at(-1) || 0);
    $('scale').textContent = `1 section = a semiquaver (¼ of a crotchet). ${S.ends.length ? `${left} section${left === 1 ? '' : 's'} left.` : `${N} sections in ${S.bar.bars > 1 ? 'these bars' : 'this bar'}.`}`;
    [...$('cards').children].forEach((card, k) => {
      card.classList.toggle('active', k === S.active && !S.checked && !App.byNumber());
      const len = card.querySelector('.len');
      if (!len) return;
      const cells = lenOf(S.ends, k);
      const b = cells / 4 * ts.den / 4;
      len.innerHTML = cells ? `<b>${cells}</b> section${cells === 1 ? '' : 's'} = ${NL.frac(b)} ${NL.unitName(ts, b !== 1)}` : '';
    });
  }

  // The correct division, drawn on the same grid directly under the user's answer.
  function drawAnswerRow(correct) {
    const { ts } = S.bar;
    const BC = cellsInBar(ts), N = BC * S.bar.bars;
    const arows = rows('arow');
    arows.forEach((r) => r.replaceChildren());
    const owner = new Array(N).fill(-1);
    correct.forEach((end, k) => { const st = k ? correct[k - 1] : 0; for (let c = st; c < end; c++) owner[c] = k; });
    for (let c = 0; c < N; c++) {
      const q = (c % BC) / 4;
      const d = document.createElement('div');
      d.className = 'cell2' + (isBeatAt(q, ts) ? ' beat' : '');
      const o = owner[c];
      if (o >= 0) {
        const f = document.createElement('div');
        f.className = 'fill' + (S.sounds[o].rest ? ' rest' : '');
        f.style.background = col(o);
        if (c === (o ? correct[o - 1] : 0)) f.textContent = `${o + 1} · ${soundName(S.sounds[o])}`;
        else if (c % BC === 0) f.textContent = `${o + 1}…`;
        d.appendChild(f);
        if (lenOf(S.ends, o) !== lenOf(correct, o)) d.classList.add('fixed');
      }
      arows[Math.floor(c / BC)].appendChild(d);
    }
  }

  function clickCell(c, owner) {
    if (S.checked) return;
    const K = S.sounds.length;
    const start = S.active ? S.ends[S.active - 1] : 0;
    if (c < start || S.active >= K) {
      const j = owner[c];
      if (j < 0) return;
      S.active = j; S.ends.length = j;
    }
    S.ends[S.active] = c + 1;
    S.ends.length = S.active + 1;
    S.active = Math.min(S.active + 1, K);
    drawCells(c);
  }

  // The answer as a timeline (shown when answering with numbers), and the running sum.
  function drawAnswer() {
    const { ts, bars } = S.bar;
    const g = $('grid'); g.innerHTML = '';
    const barQ = NL.barQuarters(ts), total = barQ * bars;
    const step = ts.den === 8 ? 0.5 : 0.25;
    for (let q = 0; q < total - 1e-9; q += step) {
      const c = document.createElement('div');
      const qb = q % barQ;
      c.className = 'cell' + (isBeatAt(qb, ts) ? ' beat' : '') + (q > 0 && Math.abs(qb) < 1e-9 ? ' bar' : '');
      c.style.left = (q / total) * 100 + '%';
      c.innerHTML = `<span>${NL.countLabel(qb, ts)}</span>`;
      g.appendChild(c);
    }
    const parts = [];
    S.sounds.forEach((snd, k) => {
      const b = document.createElement('div');
      b.className = 'blk' + (snd.rest ? ' rest' : '');
      b.style.background = col(k);
      b.style.left = `calc(${(snd.on / total) * 100}% + 2px)`;
      b.style.width = `calc(${(snd.len / total) * 100}% - 4px)`;
      b.textContent = `${k + 1} · ${soundName(snd)}`;
      b.title = soundName(snd);
      g.appendChild(b);
      const p = soundParts(snd, ts);
      parts.push(p.length > 1 ? `(${p.join(' ⁀ ')})` : p[0]);
    });
    const sum = `${parts.join(' + ')} = <b>${ts.num * bars}</b> ${NL.unitName(ts)}: ${bars > 1 ? `${bars} full bars` : 'a full bar'} of ${ts.num}/${ts.den}`;
    $('running').innerHTML = sum;
    return sum;
  }

  function check() {
    if (S.checked) return;
    const { notes, ts } = S.bar;
    const unmarked = App.byNumber() ? [] : S.sounds.map((_, k) => k).filter((k) => S.ends[k] == null);
    if (unmarked.length && !S.warned) {
      S.warned = true;
      $('fb').textContent = `You haven't marked the length of ${unmarked.length > 1 ? 'numbers' : 'number'} ${unmarked.map((k) => k + 1).join(', ')} yet. Mark ${unmarked.length > 1 ? 'them' : 'it'}, or press Check again to see the answers.`;
      return;
    }
    let names = 0, lens = 0, nNames = 0;
    const results = [];
    S.checked = true;
    [...$('cards').children].forEach((c, k) => {
      const snd = S.sounds[k];
      const multi = snd.idx.length > 1;
      const correctBeats = NL.frac(snd.len * ts.den / 4);
      const sections = Math.round(snd.len * 4);
      let given = null;
      if (App.byNumber()) given = c.querySelector('.bt').value || null;
      else if (S.ends[k] != null) given = lenOf(S.ends, k);
      const lenOk = App.byNumber() ? given === correctBeats : given === sections;
      lens += lenOk;
      const sels = [...c.querySelectorAll('.nm')];
      const nameMsgs = [];
      let allNames = true;
      snd.idx.forEach((i, j) => {
        const n = notes[i];
        const correctName = NL.name(n);
        const nm = sels[j].value;
        const nameOk = nm === correctName;
        names += nameOk; nNames++;
        allNames &&= nameOk;
        results.push({ name: correctName, nameOk, lenOk });
        const which = multi ? `${['First', 'Second', 'Third', 'Fourth'][j] || 'Next'} note: ` : '';
        let m = nameOk ? `✓ ${which}${multi ? correctName : 'Name right'}` : !nm ? `✗ ${which}name not chosen: it's a ${correctName}` : `✗ ${which}not a ${nm}: it's a ${correctName}`;
        if (!nameOk && n.stacc && nm.startsWith('dotted')) m += ' (that dot is staccato, not a dotted note)';
        if (!nameOk && n.dots && nm && !nm.startsWith('dotted')) m += ' (look for the dot beside the head)';
        if (!nameOk && !n.rest && nm && (nm.includes('minim') !== (n.d === 'h')) && (n.d === 'h' || n.d === 'q')) m += n.d === 'h' ? ' (hollow head = minim)' : ' (filled head = crotchet)';
        nameMsgs.push(`<div style="color:${nameOk ? 'var(--ok)' : 'var(--bad)'}">${m}</div>`);
      });
      c.classList.toggle('ok', allNames && lenOk);
      c.classList.toggle('bad', !(allNames && lenOk));
      const how = multi ? ` = ${soundParts(snd, ts).join(' + ')}, tied: play once and hold` : '';
      let lenMsg;
      if (lenOk) lenMsg = `✓ Length right${multi ? ` (${soundParts(snd, ts).join(' + ')} = ${correctBeats})` : ''}`;
      else if (given == null) lenMsg = `✗ Length not marked: it lasts ${correctBeats} (${sections} sections)${how}`;
      else lenMsg = `✗ Length: you gave ${App.byNumber() ? given : `${given} sections`}, it lasts ${correctBeats} (${sections} sections)${how}`;
      const n0 = notes[snd.idx[0]];
      if (!lenOk && !multi && n0.dots) lenMsg += ` = ${NL.frac(NL.BASE[n0.d] * ts.den / 4)} + half again`;
      if (multi) {
        // Point out when the tied pair is the same length as a single (dotted) note.
        const one = NL.single(snd.len);
        const barQ = NL.barQuarters(ts);
        const crosses = Math.floor(snd.on / barQ + 1e-9) !== Math.floor((snd.on + snd.len - 1e-9) / barQ);
        if (one) lenMsg += `. Same length as one ${NL.name({ d: one.d, dots: one.dots })}${crosses ? ', but a single note can\'t cross the bar line, so it\'s split and tied' : ''}`;
        else if (crosses) lenMsg += '. It crosses the bar line, so it has to be split and tied';
        else lenMsg += `. No single note lasts ${correctBeats}, so it needs a tie`;
      }
      c.querySelector('.why').innerHTML = nameMsgs.join('') + `<div style="color:${lenOk ? 'var(--ok)' : 'var(--bad)'};margin-top:2px">${lenMsg}</div>`;
    });
    const K = S.sounds.length;
    $('fb').textContent = `Names ${names} of ${nNames} right · lengths ${lens} of ${K} right`;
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
      $('play').onclick = () => NL.play(S.bar.notes, S.bar.ts, 60, { countIn: S.bar.ts.num, metronome: true, bars: S.bar.bars });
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
