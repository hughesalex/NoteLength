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
    { n: 5, short: 'Rests', title: 'Rests', ts: ['4/4', '3/4', '2/4'], durs: ['h.', 'h', 'q.', 'q', '8'], rests: 0.2 },
    { n: 6, short: 'Staccato', title: 'Staccato dots (not dotted notes!)', ts: ['4/4', '3/4', '2/4'], durs: ['h.', 'h', 'q.', 'q', '8'], rests: 0.12, stacc: 0.3 },
    { n: 7, short: 'Semiquavers', title: 'Semiquavers and dotted quavers', ts: ['4/4', '3/4', '2/4'], durs: ['h', 'q.', 'q', '8.', '8', '16'], rests: 0.1, stacc: 0.2 },
    { n: 8, short: '6/8 time', title: 'Compound time: 6/8', ts: ['6/8'], durs: ['h.', 'q.', 'q', '8'], rests: 0.1, stacc: 0.15 },
    { n: 9, short: 'Swing', title: 'Swing', ts: ['4/4 swing'], durs: ['h', 'q.', 'q', '8'], rests: 0.1, stacc: 0.15, want: '8' },
    { n: 10, short: 'Mixed', title: 'Everything mixed', ts: ['4/4', '3/4', '2/4', '6/8', '4/4 swing'], durs: ['w', 'h.', 'h', 'q.', 'q', '8.', '8', '16'], rests: 0.15, stacc: 0.2 },
  ];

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

  /** Generate a bar for a level (number or level object). Returns { ts, notes, level }. */
  NL.generate = (lv) => {
    const level = typeof lv === 'number' ? NL.LEVELS[Math.max(0, Math.min(NL.LEVELS.length - 1, lv - 1))] : lv;
    const tsName = rnd(level.ts);
    const [num, den] = tsName.split(' ')[0].split('/').map(Number);
    const ts = { num, den, swing: tsName.includes('swing') };
    const lv2 = ts.swing ? { ...level, durs: level.durs.filter((t) => !['8.', '16', 'w'].includes(t)) } : level;
    const notes = den === 8 ? compoundBar(lv2) : simpleBar(lv2, NL.barQuarters(ts));
    // Pitches, rests, staccato.
    let p = Math.floor(Math.random() * SCALE.length);
    notes.forEach((n, i) => {
      p = Math.max(0, Math.min(SCALE.length - 1, p + rnd([-2, -1, -1, 0, 1, 1, 2])));
      n.key = SCALE[p];
      n.rest = false; n.stacc = false;
      const restable = ['h', 'q', '8'].includes(n.d) && !n.dots;
      if (level.rests && restable && notes.length > 1 && Math.random() < level.rests) { n.rest = true; n.key = 'b/4'; }
      else if (level.stacc && ['q', '8'].includes(n.d) && Math.random() < level.stacc) n.stacc = true;
    });
    // Never an all-rest bar.
    if (notes.every((n) => n.rest)) { notes[0].rest = false; notes[0].key = 'c/5'; }
    return { ts, notes, level: level.n };
  };
})();
