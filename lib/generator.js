/* Note Length – random bar generator with difficulty levels.
 * Produces musically sensible bars (notes shorter than a beat never cross a beat,
 * long notes start where they normally would), so the notation reads like a real
 * beginner piece rather than random noise.
 */
(function () {
  const NL = window.NL;

  // Each level adds something new on top of the previous one.
  NL.LEVELS = [
    { n: 1, short: 'Basics', title: 'Semibreves, minims, crotchets', ts: ['4/4'], durs: ['w', 'h', 'q'] },
    { n: 2, short: 'Dotted minims', title: 'Dotted minims and 3/4', ts: ['4/4', '3/4'], durs: ['w', 'h.', 'h', 'q'] },
    { n: 3, short: 'Quavers', title: 'Quavers and beams', ts: ['4/4', '3/4', '2/4'], durs: ['w', 'h.', 'h', 'q', '8'] },
    { n: 4, short: 'Dotted crotchets', title: 'Dotted crotchets', ts: ['4/4', '3/4', '2/4'], durs: ['h.', 'h', 'q.', 'q', '8'], want: 'q.' },
    // Ties. barTie: chance of a two-bar exercise with a note tied over the bar line.
    // inTie: chance of a tie inside a bar (a dotted note spelt as a tie, or a length no single note can show).
    { n: 5, short: 'Ties over the bar line', title: 'Ties over the bar line', ts: ['4/4', '3/4'], durs: ['h.', 'h', 'q.', 'q', '8'], barTie: 1 },
    { n: 6, short: 'Same length, new spelling', title: 'Same length, different spelling: ties inside the bar', ts: ['4/4', '3/4', '2/4'], durs: ['h.', 'h', 'q.', 'q', '8'], barTie: 0.35, inTie: 1 },
    { n: 7, short: 'Rests', title: 'Rests', ts: ['4/4', '3/4', '2/4'], durs: ['h.', 'h', 'q.', 'q', '8'], rests: 0.2, barTie: 0.15, inTie: 0.15 },
    { n: 8, short: 'Staccato', title: 'Staccato dots (not dotted notes!)', ts: ['4/4', '3/4', '2/4'], durs: ['h.', 'h', 'q.', 'q', '8'], rests: 0.12, stacc: 0.3, barTie: 0.15, inTie: 0.15 },
    { n: 9, short: 'Semiquavers', title: 'Semiquavers and dotted quavers', ts: ['4/4', '3/4', '2/4'], durs: ['h', 'q.', 'q', '8.', '8', '16'], rests: 0.1, stacc: 0.2, barTie: 0.2, inTie: 0.2 },
    { n: 10, short: '6/8 time', title: 'Compound time: 6/8', ts: ['6/8'], durs: ['h.', 'q.', 'q', '8'], rests: 0.1, stacc: 0.15, barTie: 0.2 },
    { n: 11, short: 'Quaver pairs', title: 'Quaver pairs in 4/4 (try them swung in Tap the rhythm)', ts: ['4/4'], durs: ['h', 'q.', 'q', '8'], rests: 0.1, stacc: 0.15, want: '8', barTie: 0.15 },
    { n: 12, short: 'Mixed', title: 'Everything mixed', ts: ['4/4', '3/4', '2/4', '6/8'], durs: ['w', 'h.', 'h', 'q.', 'q', '8.', '8', '16'], rests: 0.15, stacc: 0.2, barTie: 0.3, inTie: 0.2 },
  ];
  // Levels 5 and 6 (ties) were added later: saved level numbers from 5 up move up by 2.
  NL.LEVELS_ADDED_AT = 5; NL.LEVELS_ADDED = 2;

  const tok = (t) => ({ d: t.replace('.', ''), dots: t.includes('.') ? 1 : 0 });
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  // Long notes are rarer, so bars aren't mostly semibreves.
  const WEIGHT = { w: 1, 'h.': 2, h: 3, 'q.': 3, q: 5, '8.': 2, '8': 5, '16': 3 };
  const pick = (opts) => {
    const tot = opts.reduce((a, t) => a + (WEIGHT[t] || 1), 0);
    let r = Math.random() * tot;
    for (const t of opts) { r -= WEIGHT[t] || 1; if (r <= 0) return t; }
    return opts[opts.length - 1];
  };
  const near = (a, b) => Math.abs(a - b) < 1e-9;

  // C major pitches from G4 to A5, picked as a gentle random walk.
  const SCALE = ['g/4', 'a/4', 'b/4', 'c/5', 'd/5', 'e/5', 'f/5', 'g/5', 'a/5'];

  // Can duration `t` (in crotchets) start at `pos` in a simple-time bar?
  function fitsSimple(t, len, pos, barQ) {
    if (pos + len > barQ + 1e-9) return false;
    const inBeat = pos % 1;
    if (len < 1) {
      // Short notes stay inside one beat. Dotted quaver only on the beat (then a semiquaver).
      if (inBeat + len > 1 + 1e-9) return false;
      if (t === '8.' && !near(inBeat, 0)) return false;
      if (t === '8' && !near(inBeat % 0.5, 0)) return false;
      return true;
    }
    if (!near(inBeat, 0)) return false; // crotchet or longer starts on a beat
    if (t === 'w') return near(pos, 0);
    if (t === 'h.') return near(pos, 0) || (barQ === 4 && near(pos, 1));
    if (t === 'h') return barQ === 4 ? near(pos % 2, 0) : true;
    return true;
  }

  function simpleBar(level, barQ) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const out = [];
      let pos = 0, guard = 0;
      while (pos < barQ - 1e-9 && guard++ < 40) {
        let opts = level.durs.filter((t) => fitsSimple(t, NL.quarters(tok(t)), pos, barQ));
        // After a dotted crotchet / dotted quaver, the matching short note completes the beat.
        if (!opts.length) break;
        // Favour the level's "new" element so it actually appears.
        if (level.want && opts.includes(level.want) && Math.random() < 0.35) opts = [level.want];
        // Quavers come in pairs / groups: if we're mid-beat, prefer short notes.
        const t = pick(opts);
        out.push(tok(t));
        pos += NL.quarters(tok(t));
      }
      if (near(pos, barQ)) {
        if (level.want && !out.some((n) => (n.d + (n.dots ? '.' : '')) === level.want) && attempt < 30) continue;
        return out;
      }
    }
    return [tok('h'), tok('h')];
  }

  // 6/8: two dotted-crotchet beats, each filled with a standard pattern.
  const BEAT68 = [['q.'], ['q', '8'], ['8', '8', '8'], ['8', 'q']];
  function compoundBar(level) {
    if (level.durs.includes('h.') && Math.random() < 0.12) return [tok('h.')];
    const out = [];
    for (let b = 0; b < 2; b++) rnd(BEAT68).forEach((t) => out.push(tok(t)));
    return out;
  }

  // A tie inside one bar (notes [a, b) of `notes`). Either spell a dotted note as a tie (dotted crotchet →
  // crotchet⁀quaver), or join two neighbours whose total no single note can show (minim⁀quaver = 2½).
  function tieInside(notes, a, b) {
    const opts = [];
    for (let i = a; i < b; i++) {
      const n = notes[i];
      if (n.dots && (n.d === 'h' || n.d === 'q')) opts.push({ kind: 'dot', i });
      if (i + 1 < b && !n.tie) {
        const sum = NL.quarters(n) + NL.quarters(notes[i + 1]);
        if (!NL.single(sum)) opts.push({ kind: 'join', i });
      }
    }
    if (!opts.length) return false;
    const o = rnd(opts);
    if (o.kind === 'dot') {
      const n = notes[o.i];
      const half = { h: 'q', q: '8' }[n.d];
      notes.splice(o.i, 1, { d: n.d, dots: 0, tie: true, keep: true }, { d: half, dots: 0, keep: true });
    } else {
      notes[o.i].tie = true; notes[o.i].keep = true; notes[o.i + 1].keep = true;
    }
    return true;
  }

  /** Generate an exercise for a level (number or level object): one bar, or two when there's a tie over the
   * bar line. Returns { ts, notes, level, bars }. */
  NL.generate = (lv, tries = 0) => {
    const level = typeof lv === 'number' ? NL.LEVELS[Math.max(0, Math.min(NL.LEVELS.length - 1, lv - 1))] : lv;
    const tsName = rnd(level.ts);
    const [num, den] = tsName.split(' ')[0].split('/').map(Number);
    const ts = { num, den, swing: tsName.includes('swing') };
    const lv2 = ts.swing ? { ...level, durs: level.durs.filter((t) => !['8.', '16', 'w'].includes(t)) } : level;
    const oneBar = () => (den === 8 ? compoundBar(lv2) : simpleBar(lv2, NL.barQuarters(ts)));
    const bars = level.barTie && Math.random() < level.barTie ? 2 : 1;
    let notes = oneBar();
    if (bars === 2) {
      const first = notes.length;
      notes = notes.concat(oneBar());
      // Tie the last note of bar 1 to the first of bar 2.
      notes[first - 1].tie = true; notes[first - 1].keep = true; notes[first].keep = true;
    }
    const tiesBefore = notes.filter((n) => n.tie).length;
    if (level.inTie && !ts.swing && den !== 8 && Math.random() < level.inTie) {
      // Pick a bar to put it in (bar 2 starts after the notes that fill bar 1).
      let t = 0, cut = notes.length;
      notes.forEach((n, i) => { if (cut === notes.length && t >= NL.barQuarters(ts) - 1e-9) cut = i; t += NL.quarters(n); });
      const tryBars = bars === 2 ? rnd([[0, cut], [cut, notes.length]]) : [0, notes.length];
      if (!tieInside(notes, ...tryBars) && bars === 2) tieInside(notes, ...(tryBars[0] ? [0, cut] : [cut, notes.length]));
    }
    // A level that always has a tie inside the bar: try again if this rhythm had nowhere to put one.
    if (level.inTie >= 1 && notes.filter((n) => n.tie).length === tiesBefore && tries < 30) return NL.generate(lv, tries + 1);
    // Pitches, rests, staccato. Tied notes share one pitch and are never rests or staccato.
    let p = Math.floor(Math.random() * SCALE.length);
    notes.forEach((n, i) => {
      const held = i > 0 && notes[i - 1].tie;
      if (!held) p = Math.max(0, Math.min(SCALE.length - 1, p + rnd([-2, -1, -1, 0, 1, 1, 2])));
      n.key = SCALE[p];
      n.rest = false; n.stacc = false; n.tie = !!n.tie;
      const restable = ['h', 'q', '8'].includes(n.d) && !n.dots && !n.keep;
      if (level.rests && restable && notes.length > 1 && Math.random() < level.rests) { n.rest = true; n.key = 'b/4'; }
      else if (level.stacc && !n.keep && ['q', '8'].includes(n.d) && Math.random() < level.stacc) n.stacc = true;
      delete n.keep;
    });
    // Never an all-rest bar.
    if (notes.every((n) => n.rest)) { notes[0].rest = false; notes[0].key = 'c/5'; }
    return { ts, notes, level: level.n, bars };
  };
})();
