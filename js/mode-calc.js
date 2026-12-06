/* Build a bar (was Build a bar + Note calculator): add notes and rests, across as many bars as needed. Shows the
 * running total, a timing lane of blocks as wide as each note is long, ties, notes that cross a bar line, how a
 * tied sound is usually written, other ways to write a note, and challenges that tick themselves off. */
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
  // Challenges: each checks the notes as they're built.
  const sumQ = (b) => b.reduce((a, n) => a + NL.quarters(n), 0);
  const is = (ts, num, den) => ts.num === num && ts.den === den;
  const kinds = (b, snd) => snd.idx.map((i) => b[i].d + (b[i].dots ? '.' : '')).join('~');
  const has = (b, t) => b.some((n) => !n.rest && n.d + (n.dots ? '.' : '') === t);
  const CHALLENGES = [
    { text: 'Add a <b>dotted minim</b> and a <b>semibreve</b>. How many bars of 4/4 is that?', test: (b, ts) => is(ts, 4, 4) && has(b, 'h.') && has(b, 'w') },
    { text: 'Make exactly <b>one bar of 3/4</b> using a dotted note.', test: (b, ts) => is(ts, 3, 4) && Math.abs(sumQ(b) - 3) < EPS && b.some((n) => n.dots) },
    { text: 'Make <b>two bars of 6/8</b> using only dotted crotchets and quavers.', test: (b, ts) => is(ts, 6, 8) && Math.abs(sumQ(b) - 6) < EPS && b.every((n) => !n.rest && ['q.', '8'].includes(n.d + (n.dots ? '.' : ''))) },
    { text: 'Fill the length of a <b>dotted minim</b> (3 crotchets) with <b>semiquavers</b> only. How many did it take?', test: (b) => b.length && b.every((n) => n.d === '16' && !n.dots) && Math.abs(sumQ(b) - 3) < EPS },
    { text: 'Make one sound that lasts <b>2½ crotchets</b>. No single note is that long, so tie two notes together.', test: (b) => NL.sounds(b).some((s) => s.idx.length > 1 && Math.abs(s.len - 2.5) < EPS) },
    { text: 'In <b>4/4</b>, start with a crotchet, then make a sound of <b>1½ crotchets</b> on beat 2, written so beat 3 can still be seen.', test: (b, ts) => is(ts, 4, 4) && NL.sounds(b).some((s) => Math.abs(s.on - 1) < EPS && kinds(b, s) === 'q~8') },
    { text: 'In <b>4/4</b>, make a sound of <b>2½ crotchets</b> that starts on the <b>&amp; of beat 2</b> and lasts to the end of the bar.', test: (b, ts) => is(ts, 4, 4) && NL.sounds(b).some((s) => Math.abs(s.on - 1.5) < EPS && kinds(b, s) === '8~h') },
    { text: 'Fill a bar of <b>3/4</b> with a single sound, <b>without</b> using a dotted minim.', test: (b, ts) => is(ts, 3, 4) && Math.abs(sumQ(b) - 3) < EPS && NL.sounds(b).length === 1 && b.length > 1 },
    { text: 'In <b>4/4</b>, make a <b>semibreve</b> that starts on beat 3. It has to cross the bar line, so rewrite it with a tie.', test: (b, ts) => is(ts, 4, 4) && NL.sounds(b).some((s) => Math.abs(s.on - 2) < EPS && Math.abs(s.len - 4) < EPS && s.idx.length > 1) },
  ];

  // Join the last two notes with a tie (or undo the tie).
  function tie() {
    const b = S.built, n = b.length;
    if (n < 2 || b[n - 1].rest || b[n - 2].rest) { App.toast('A tie joins the last two <b>notes</b> (not rests). Add two notes first.'); return; }
    remember();
    b[n - 2].tie = !b[n - 2].tie;
    b[n - 1].key = b[n - 2].tie ? b[n - 2].key : App.pitchFor(b[n - 1], n - 1); // tied notes share a pitch
    draw();
  }

  // How each tied sound would usually be written (rules in NL.spellIssues), within its bar.
  function tips(sounds) {
    const ts = S.ts, barQ = NL.barQuarters(ts), b = S.built;
    const out = [];
    sounds.forEach((snd) => {
      const bar = Math.floor(snd.on / barQ + EPS), on = snd.on - bar * barQ;
      if (snd.rest || on + snd.len > barQ + EPS) return; // crossing a bar line: the warning above covers it
      const cur = snd.idx.map((i) => b[i]);
      const issues = NL.spellIssues(cur, on, ts);
      // Single notes: only the middle-of-the-bar rule (an off-beat crotchet between quavers is a normal syncopation).
      if (cur.length === 1 && !issues.some((x) => x.includes('middle'))) return;
      const best = NL.bestSpelling(on, snd.len, ts);
      const name = cur.map((n) => NL.name(n)).join(' ⁀ ');
      const lab = NL.countLabel(on, ts);
      const where = `from ${lab === '&' ? `the & of beat ${Math.floor(on / NL.beatQ(ts)) + 1}` : `beat ${lab}`}${sounds.length && S.built.length && sumQ(b) > barQ + EPS ? ` of bar ${bar + 1}` : ''}`;
      const u = snd.len * ts.den / 4, len = `${NL.frac(u)} ${NL.unitName(ts, u !== 1)}`;
      if (!issues.length && best && best.length >= cur.length) { out.push({ ok: true, html: `✓ <b>${name}</b> (${len} ${where}) is written the usual way.` }); return; }
      const why = issues.length ? `${NL.cap(issues.join('; '))}.` : `It works, but ${best.length === 1 ? 'one note does it' : 'it can be done with fewer notes'}.`;
      out.push({ ok: false, html: `⚠ <b>${name}</b> (${len} ${where}): ${why} ${best ? `Usually written <b>${best.map((v) => NL.name(v)).join(' ⁀ ')}</b>.` : ''}`, fix: best && { snd, best } });
    });
    const box = $('cTips');
    box.hidden = !out.length;
    box.innerHTML = out.length ? '<div class="bt-h">How it would usually be written</div>' : '';
    out.forEach((t) => {
      const d = document.createElement('div'); d.className = 'bt ' + (t.ok ? 'ok' : 'warn'); d.innerHTML = t.html;
      if (t.fix) {
        const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = 'Use that';
        btn.onclick = () => {
          const { snd, best } = t.fix, last = b[snd.idx[snd.idx.length - 1]], key = b[snd.idx[0]].key;
          remember();
          S.built.splice(snd.idx[0], snd.idx.length, ...best.map((v, j) => ({ d: v.d, dots: v.dots, rest: false, stacc: false, key, tie: j < best.length - 1 ? true : !!last.tie })));
          draw();
        };
        d.appendChild(btn);
      }
      box.appendChild(d);
    });
    if (out.length) box.insertAdjacentHTML('beforeend', '<div class="bt-rules">The rules: use as few tied notes as you can; a note that starts between beats is split at the next beat; in 4/4 keep beat 3 visible (only a note from beat 1, or a minim from beat 2, may run across it); in 6/8 a long note ends on a beat.</div>');
  }

  // Timing lane: one block per note, as wide as it lasts, across all the bars. Also a drop target.
  function lane(span, barQ) {
    const ts = S.ts, el = $('cLane'); el.innerHTML = '';
    const step = ts.den === 8 ? 0.5 : 0.25;
    for (let q = 0; q < span - EPS; q += step) {
      const qb = q % barQ;
      const isBar = q > EPS && qb < EPS, isBeat = Math.abs((qb / NL.beatQ(ts)) % 1) < 1e-6;
      const c = document.createElement('div'); c.className = 'lc' + (isBar ? ' bar' : isBeat ? ' beat' : '');
      c.style.left = (q / span) * 100 + '%';
      if (span <= 8 || isBeat) c.innerHTML = `<span>${NL.countLabel(qb, ts)}</span>`;
      el.appendChild(c);
    }
    let t = 0;
    S.built.forEach((n, i) => {
      const len = NL.quarters(n);
      const tiedIn = i > 0 && S.built[i - 1].tie && !n.rest, tiedOut = n.tie && i + 1 < S.built.length;
      const b = document.createElement('div');
      b.className = 'lblk' + (n.rest ? ' rest' : '') + (tiedIn ? ' tin' : '') + (tiedOut ? ' tout' : '');
      b.style.left = `calc(${(t / span) * 100}% + ${tiedIn ? 0 : 2}px)`;
      b.style.width = `calc(${(len / span) * 100}% - ${(tiedIn ? 0 : 2) + (tiedOut ? 0 : 2)}px)`;
      if (!n.rest) b.style.background = NL.LCOL[n.d];
      b.textContent = (tiedIn ? '⁀ ' : '') + NL.name(n);
      b.title = NL.name(n);
      el.appendChild(b);
      t += len;
    });
  }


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
    lane(span, barQ);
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
    $('cEq').textContent = S.built.length ? S.built.map((n, i) => (i ? (S.built[i - 1].tie && !n.rest ? ' ⁀ ' : ' + ') : '') + `${NL.frac(NL.beats(n, ts))} (${NL.name(n)})`).join('') : 'Tap or drag notes and rests onto the stave or the lane, or press their keys.';
    warn(bad);
    tips(sounds);
    const ch = CHALLENGES[S.chal % CHALLENGES.length], met = S.built.length && ch.test(S.built, ts);
    $('cChal').innerHTML = `${met ? '✅' : '💡'} ${ch.text}${met ? ' <b style="color:var(--ok)">Done!</b>' : ''} <a href="#" id="nextChal" style="color:var(--accent)">another</a>`;
    $('nextChal').onclick = (e) => { e.preventDefault(); S.chal++; draw(); };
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
    App.tilePalette($('cPalette'), S.ts, add, { hint: 'Tap a note, drag it onto the stave or the lane, or press its key (Shift for rests)', keys: true });
  }

  App.modes.calc = {
    init() {
      $('cTs').onchange = (e) => { S.ts = App.parseTs(e.target.value); S.done = ''; palette(); draw(); };
      $('cUndo').onclick = undo;
      $('cTie').onclick = tie;
      $('cClear').onclick = () => { if (S.built.length) remember(); S.built = []; draw(); };
      $('cPlay').onclick = () => {
        const totalQ = S.built.reduce((a, n) => a + NL.quarters(n), 0);
        NL.play(S.built, { num: Math.ceil(totalQ * S.ts.den / 4) || 1, den: S.ts.den }, 80, { countIn: S.ts.num });
      };
      window.addEventListener('keydown', (e) => {
        if (App.current !== 'calc' || e.target.tagName === 'SELECT') return;
        const m = /^Digit([1-8])$/.exec(e.code);
        if (m && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const k = +m[1];
          if (!e.shiftKey) add(App.KEYS[k - 1]);
          else if (App.REST_KEYS[k]) add(App.REST_KEYS[k]); // Shift + the note's key = the matching rest
          e.preventDefault();
        }
        if (e.key === 't' || e.key === 'T') tie();
        if (e.key === 'Backspace') { e.preventDefault(); undo(); }
      });
    },
    show() { palette(); draw(); },
    refresh() { if (App.current === 'calc') { palette(); draw(); } },
    resize: draw,
    state: S,
  };
})();
