/* Note Length – shared prototype helpers.
 * Rhythm model, exercise bank, VexFlow rendering, and simple Web Audio playback.
 * Used by all three concept mockups.
 */
(function () {
  const VF = Vex.Flow;
  const NL = (window.NL = {});

  // ---- Rhythm model --------------------------------------------------------
  // A note is { d: 'w'|'h'|'q'|'8'|'16', dots: 0|1, rest: bool, stacc: bool, key: 'c/5', tie: bool }
  // tie: true means the note is tied to the next one (same pitch, held on without a new attack).
  NL.BASE = { w: 4, h: 2, q: 1, '8': 0.5, '16': 0.25 }; // length in crotchets
  NL.UK = { w: 'semibreve', h: 'minim', q: 'crotchet', '8': 'quaver', '16': 'semiquaver' };
  NL.US = { w: 'whole', h: 'half', q: 'quarter', '8': 'eighth', '16': 'sixteenth' };

  NL.quarters = (n) => NL.BASE[n.d] * (n.dots ? 1.5 : 1);
  NL.name = (n) => (n.dots ? 'dotted ' : '') + NL.UK[n.d] + (n.rest ? ' rest' : '');
  NL.cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // Length of n in the time signature's counting unit (crotchets for x/4, quavers for x/8)
  NL.beats = (n, ts) => NL.quarters(n) * (ts.den / 4);
  NL.barQuarters = (ts) => ts.num * (4 / ts.den);

  // Nice fraction display: 1.5 -> "1½", 0.25 -> "¼"
  NL.frac = (x) => {
    const whole = Math.floor(x + 1e-9);
    const r = Math.round((x - whole) * 8) / 8;
    const map = { 0: '', 0.125: '⅛', 0.25: '¼', 0.375: '⅜', 0.5: '½', 0.625: '⅝', 0.75: '¾', 0.875: '⅞' };
    const f = map[r] ?? '';
    if (whole === 0 && f) return f;
    return String(whole) + f;
  };
  NL.unitName = (ts, plural = true) => (ts.den === 8 ? 'quaver' : 'crotchet') + (plural ? 's' : '');

  // Compact text notation: "q:e5 8:f5 8:g5! h.:c5 qr"
  //   duration (w h q 8 16) + optional '.' (dotted) + optional 'r' (rest)
  //   optional ':pitch'  and optional '!' (staccato)
  const PITCHES = ['c/5', 'd/5', 'e/5', 'g/4', 'a/4', 'b/4', 'f/5', 'e/5', 'd/5', 'c/5', 'g/5', 'a/4'];
  NL.parse = (str) => {
    let p = 0;
    return str.trim().split(/\s+/).map((tok) => {
      const m = tok.match(/^(w|h|q|8|16)(\.?)(r?)(?::([a-g])(\d))?(!?)$/);
      if (!m) throw new Error('Bad token ' + tok);
      const n = { d: m[1], dots: m[2] ? 1 : 0, rest: !!m[3], stacc: !!m[6] };
      n.key = n.rest ? 'b/4' : m[4] ? `${m[4]}/${m[5]}` : PITCHES[p++ % PITCHES.length];
      return n;
    });
  };
  NL.toVFDuration = (n) => n.d + (n.dots ? 'd' : '') + (n.rest ? 'r' : '');

  // Sounds: a run of notes joined by ties is one sound (played once, held through).
  // Returns [{ idx: [note indices], on, len (crotchets), rest }].
  NL.sounds = (notes) => {
    const out = [];
    let t = 0;
    notes.forEach((n, i) => {
      const prev = out[out.length - 1];
      if (prev && !n.rest && i > 0 && notes[i - 1].tie && !notes[i - 1].rest) { prev.idx.push(i); prev.len += NL.quarters(n); }
      else out.push({ idx: [i], on: t, len: NL.quarters(n), rest: !!n.rest });
      t += NL.quarters(n);
    });
    return out;
  };
  // Time signature stretched over several bars (for drawing and playing a multi-bar exercise as one line).
  NL.spanTs = (ts, bars = 1) => ({ ...ts, num: ts.num * bars });
  // Single note values (at most one dot), longest first.
  NL.VALUES = ['w', 'h.', 'h', 'q.', 'q', '8.', '8', '16.', '16'].map((t) => ({ d: t.replace('.', ''), dots: t.includes('.') ? 1 : 0, q: { w: 4, h: 2, q: 1, 8: 0.5, 16: 0.25 }[t.replace('.', '')] * (t.includes('.') ? 1.5 : 1) }));
  /** The single note value of a length in crotchets, or null if it needs a tie. */
  NL.single = (q) => NL.VALUES.find((v) => Math.abs(v.q - q) < 1e-9) || null;
  /** Split a length into note values, longest first (greedy). */
  NL.pieces = (len) => {
    const out = [];
    for (const v of NL.VALUES) while (len >= v.q - 1e-9) { out.push(v); len -= v.q; }
    return out;
  };

  // ---- Writing a length the usual way (engraving conventions, kept simple) ----
  // 1. Use as few tied notes as possible.
  // 2. Show the beats: a note that starts between beats shouldn't run on past the next beat (split it there and tie).
  // 3. In 4/4, keep the middle of the bar (beat 3) visible: only a note starting on beat 1, or a minim or
  //    dotted minim starting on beat 2, may run across it.
  // 4. In 6/8, a note that runs past a beat should end on a beat (the beats are dotted crotchets).
  NL.beatQ = (ts) => (ts.den === 8 ? 1.5 : 4 / ts.den);
  /** Problems with writing these tied pieces from `onset` (crotchets from the start of the bar). */
  NL.spellIssues = (pieces, onset, ts) => {
    const out = [], bq = NL.beatQ(ts), E = 1e-9;
    let o = onset;
    pieces.forEach((v) => {
      const len = NL.quarters(v), e = o + len, name = NL.name({ d: v.d, dots: v.dots });
      const beatNo = (q) => Math.round(q / bq) + 1;
      const next = (Math.floor(o / bq + E) + 1) * bq;
      if (Math.abs(o / bq - Math.round(o / bq)) > E && e > next + E) out.push(`the ${name} starts between beats and runs past beat ${beatNo(next)}`);
      else if (ts.den === 8 && e > next + E && Math.abs(e / bq - Math.round(e / bq)) > E) out.push(`the ${name} runs past beat ${beatNo(next)} but doesn't end on a beat (in 6/8 each beat is a dotted crotchet)`);
      else if (ts.num === 4 && ts.den === 4 && o < 2 - E && e > 2 + E && o > E && !(Math.abs(o - 1) < E && v.d === 'h')) out.push(`the ${name} runs across the middle of the bar, hiding beat 3`);
      o = e;
    });
    return out;
  };
  /** The usual way to write a length starting at `onset`: fewest notes that break no rule (longer notes first on a tie). */
  NL.bestSpelling = (onset, len, ts) => {
    const vals = NL.VALUES.filter((v) => !(v.d === '16' && v.dots));
    for (let n = 1; n <= 4; n++) {
      const found = [];
      const go = (left, acc) => {
        if (acc.length === n) { if (Math.abs(left) < 1e-9 && !NL.spellIssues(acc, onset, ts).length) found.push(acc); return; }
        for (const v of vals) if (v.q <= left + 1e-9) go(left - v.q, [...acc, v]);
      };
      go(len, []);
      if (found.length) return found.sort((a, b) => { for (let i = 0; i < a.length; i++) if (a[i].q !== b[i].q) return b[i].q - a[i].q; return 0; })[0];
    }
    return null;
  };

  // Onsets in crotchets
  NL.onsets = (notes) => {
    let t = 0;
    return notes.map((n) => { const o = t; t += NL.quarters(n); return o; });
  };

  // Count syllables: "1 e & a" for x/4, "1 2 3 4 5 6" for x/8
  NL.countLabel = (q, ts) => {
    if (ts.den === 8) {
      const e = q * 2; // quavers
      const i = Math.floor(e + 1e-9);
      return Math.abs(e - i) < 1e-6 ? String(i + 1) : '+';
    }
    const beat = Math.floor(q + 1e-9);
    const sub = Math.round((q - beat) * 4);
    return [String(beat + 1), 'e', '&', 'a'][sub];
  };

  // ---- Exercise bank -------------------------------------------------------
  NL.EXERCISES = [
    { ts: { num: 4, den: 4 }, level: 1, src: 'q:c5 q:d5 h:e5' },
    { ts: { num: 4, den: 4 }, level: 1, src: 'h.:g4 q:c5' },
    { ts: { num: 4, den: 4 }, level: 2, src: 'q.:e5 8:d5 h:c5' },
    { ts: { num: 4, den: 4 }, level: 2, src: 'q:c5! q:e5! 8:g5 8:f5 q:e5' },
    { ts: { num: 4, den: 4 }, level: 2, src: '8:c5 8:d5 8:e5 8:f5 q.:g5 8:e5' },
    { ts: { num: 3, den: 4 }, level: 2, src: 'q.:a4 8:b4 q:c5' },
    { ts: { num: 3, den: 4 }, level: 1, src: 'h.:e5' },
    { ts: { num: 3, den: 4 }, level: 3, src: 'q:g4 8r 8:a4! q:b4!' },
    { ts: { num: 2, den: 4 }, level: 3, src: '16:c5 16:d5 16:e5 16:f5 8.:g5 16:e5' },
    { ts: { num: 6, den: 8 }, level: 3, src: 'q:c5 8:d5 q.:e5' },
    { ts: { num: 6, den: 8 }, level: 3, src: '8:e5 8:d5 8:c5 q.:g4' },
    { ts: { num: 4, den: 4, swing: true }, level: 3, src: '8:c5 8:d5 8:e5 8:g5 q:a4 q:c5' },
    { ts: { num: 4, den: 4, swing: true }, level: 3, src: 'q:e5 8:d5 8:c5 h:g4' },
    { ts: { num: 4, den: 4 }, level: 3, src: 'qr q.:c5 8:e5! q:g5' },
  ].map((e, i) => ({ ...e, id: i, notes: NL.parse(e.src) }));

  NL.tsLabel = (ts) => `${ts.num}/${ts.den}${ts.swing ? ' swing' : ''}`;

  // ---- Rendering -----------------------------------------------------------
  // Default learning-aid colours
  NL.DOT_COLOUR = '#d9480f';   // augmentation (dotted-note) dots
  NL.STACC_COLOUR = '#1c7ed6'; // staccato dots

  /**
   * Render one bar into `el` (a div). Returns geometry helpers.
   * opts: { width, grand, aids (colour dots), noteColours: [css], soft (allow incomplete bar),
   *         clef: true, scale }
   */
  NL.render = (el, notes, ts, opts = {}) => {
    el.innerHTML = '';
    const width = opts.width || 560;
    const scale = opts.scale || 1.25;
    const grand = !!opts.grand;
    const height = grand ? (opts.gap ? 300 : 260) : 150;
    const renderer = new VF.Renderer(el, VF.Renderer.Backends.SVG);
    renderer.resize(width * scale, height * scale);
    const ctx = renderer.getContext();
    ctx.scale(scale, scale);

    const left = grand ? 30 : 10;
    const staveW = width - left - 10;
    const topY = ts.swing ? 30 : 20;
    const stave = new VF.Stave(left, topY, staveW);
    stave.addClef('treble');
    if (opts.timeSig !== false) stave.addTimeSignature(opts.tsLabel || `${ts.num}/${ts.den}`);
    stave.setContext(ctx).draw();

    let bass = null;
    if (grand) {
      bass = new VF.Stave(left, topY + (opts.gap || 100), staveW);
      bass.addClef('bass');
      if (opts.timeSig !== false) bass.addTimeSignature(`${ts.num}/${ts.den}`);
      bass.setContext(ctx).draw();
      new VF.StaveConnector(stave, bass).setType('brace').setContext(ctx).draw();
      new VF.StaveConnector(stave, bass).setType('singleLeft').setContext(ctx).draw();
      new VF.StaveConnector(stave, bass).setType('singleRight').setContext(ctx).draw();
    }

    if (ts.swing) {
      ctx.save();
      ctx.setFont('Georgia', 10, 'bold italic');
      ctx.fillText('Swing – play each pair of quavers long-short', left + 4, 14);
      ctx.restore();
    }

    const vfNotes = notes.map((n, i) => {
      const sn = new VF.StaveNote({ keys: [n.key], duration: NL.toVFDuration(n), auto_stem: true });
      if (n.dots) {
        VF.Dot.buildAndAttach([sn], { all: true });
        if (opts.aids) sn.getModifiersByType('Dot').forEach((d) => d.setStyle({ fillStyle: NL.DOT_COLOUR, strokeStyle: NL.DOT_COLOUR }));
      }
      if (n.stacc) {
        const a = new VF.Articulation('a.').setPosition(VF.Modifier.Position.ABOVE);
        if (opts.aids) a.setStyle({ fillStyle: NL.STACC_COLOUR, strokeStyle: NL.STACC_COLOUR });
        sn.addModifier(a, 0);
      }
      const c = opts.noteColours && opts.noteColours[i];
      if (c) sn.setStyle({ fillStyle: c, strokeStyle: c });
      return sn;
    });

    const onsetsQ = NL.onsets(notes), onsetsQ0 = onsetsQ;
    let xs = [];
    const barX = {};
    if (vfNotes.length) {
      const voice = new VF.Voice({ num_beats: ts.num, beat_value: ts.den });
      voice.setMode(VF.Voice.Mode.SOFT);
      // opts.barsAt: times (in crotchets) of bar lines that fall between notes. An invisible bar
      // note goes there so the formatter leaves a gap, and its x is returned in barX.
      const barNotes = {};
      const ticks = [];
      vfNotes.forEach((sn, i) => {
        const q = onsetsQ0[i];
        if (i > 0 && (opts.barsAt || []).some((b) => Math.abs(b - q) < 1e-6)) {
          // opts.barLines: draw them as real (solid) bar lines.
          const bn = new VF.BarNote(opts.barLines ? (VF.BarlineType ? VF.BarlineType.SINGLE : 1) : (VF.BarlineType ? VF.BarlineType.NONE : 7));
          barNotes[q] = bn; ticks.push(bn);
        }
        ticks.push(sn);
      });
      voice.addTickables(ticks);
      const groups = ts.den === 8 ? [new VF.Fraction(3, 8)] : VF.Beam.getDefaultBeamGroups(`${ts.num}/${ts.den}`);
      const beams = VF.Beam.generateBeams(vfNotes.filter(() => true), { groups, beam_rests: false });
      let fmtW = opts.fmtWidth || (stave.getNoteEndX() - stave.getNoteStartX() - 20);
      if (opts.fill != null) fmtW *= Math.max(0.12, Math.min(1, opts.fill));
      const voices = [voice];
      new VF.Formatter().joinVoices([voice]).format([voice], fmtW);
      voice.draw(ctx, stave);
      beams.forEach((b) => b.setContext(ctx).draw());
      notes.forEach((n, i) => {
        if (!n.tie || n.rest || !vfNotes[i + 1]) return;
        const t = new VF.StaveTie({ first_note: vfNotes[i], last_note: vfNotes[i + 1], first_indices: [0], last_indices: [0] });
        const c = opts.noteColours && opts.noteColours[i];
        if (c) t.setStyle({ fillStyle: c, strokeStyle: c });
        t.setContext(ctx).draw();
      });
      Object.entries(barNotes).forEach(([q, bn]) => { barX[q] = bn.getAbsoluteX(); });
      xs = vfNotes.map((sn) => {
        const bb = sn.getBoundingBox();
        return { x: sn.getAbsoluteX(), head: sn.getAbsoluteX() + (sn.getGlyphWidth ? sn.getGlyphWidth() / 2 : 6), bb };
      });
    }
    if (grand && opts.bassRest !== false) {
      const r = new VF.StaveNote({ keys: ['d/3'], duration: 'wr', clef: 'bass', align_center: true });
      const v2 = new VF.Voice({ num_beats: ts.num, beat_value: ts.den }).setMode(VF.Voice.Mode.SOFT);
      v2.addTickables([r]);
      new VF.Formatter().joinVoices([v2]).format([v2], staveW - 80);
      v2.draw(ctx, bass);
    }

    const startX = stave.getNoteStartX();
    const endX = stave.getX() + stave.getWidth() - 8;
    const total = NL.barQuarters(ts);
    // Map a time (in crotchets) to an x position, interpolating between note onsets.
    const anchors = [{ q: 0, x: xs.length ? Math.min(xs[0].head, startX + 14) : startX + 14 }];
    onsetsQ.forEach((q, i) => { if (i > 0 || q > 0) anchors.push({ q, x: xs[i].head }); else anchors[0].x = xs[0].head; });
    anchors.push({ q: total, x: endX });
    const xAtQ = (q) => {
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i], b = anchors[i + 1];
        if (q <= b.q + 1e-9) return a.x + ((q - a.q) / (b.q - a.q || 1)) * (b.x - a.x);
      }
      return endX;
    };
    return { svg: el.querySelector('svg'), ctx, stave, bass, vfNotes, xs, onsetsQ, xAtQ, barX, scale, startX, endX, staveTop: stave.getYForLine(0), staveBottom: (bass || stave).getYForLine(4) };
  };

  // ---- Audio ---------------------------------------------------------------
  let actx = null;
  const ac = () => (actx ||= new (window.AudioContext || window.webkitAudioContext)());
  const FREQ = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const midiOf = (key) => { const [l, o] = key.split('/'); return 12 * (+o + 1) + FREQ[l]; };
  const hz = (key) => 440 * Math.pow(2, (midiOf(key) - 69) / 12);

  // ---- Piano samples (lib/piano-samples.js), decoded once in the background ----
  // Each sample covers the notes within a semitone or two of it, by changing its playback rate.
  const SAMPLE_MIDI = { A3: 57, C4: 60, 'D#4': 63, 'F#4': 66, A4: 69, C5: 72, 'D#5': 75, 'F#5': 78, A5: 81, C6: 84 };
  const piano = []; // [{ midi, buffer }]
  NL.pianoReady = false;
  NL.useTones = false; // set by the Sound setting
  NL.pianoError = '';
  NL.pianoLoading = (async () => {
    const src = window.NL_PIANO_SAMPLES;
    if (!src) { NL.pianoError = 'samples file not loaded'; return false; }
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) { NL.pianoError = 'browser has no OfflineAudioContext'; return false; }
    const dec = new OAC(1, 1, 44100);
    await Promise.all(Object.entries(src).map(async ([name, b64]) => {
      try {
        const bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        // Callback form too, for older browsers whose decodeAudioData doesn't return a promise.
        const buffer = await new Promise((res, rej) => { const r = dec.decodeAudioData(bytes.buffer, res, rej); if (r && r.then) r.then(res, rej); });
        piano.push({ midi: SAMPLE_MIDI[name], buffer });
      } catch (e) { NL.pianoError = 'could not decode ' + name + ': ' + (e && e.message || e); /* skipped; tones are the fallback */ }
    }));
    NL.pianoReady = piano.length > 0;
    return NL.pianoReady;
  })();
  const nearestSample = (midi) => piano.reduce((best, s) => (Math.abs(s.midi - midi) < Math.abs(best.midi - midi) ? s : best));

  // Sounds currently scheduled, so a new playback can cut off an old one.
  let live = [];
  NL.stop = () => {
    const a = actx; if (!a) return;
    const t = a.currentTime;
    live.forEach(({ src, gain }) => {
      try { gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, 0.03); src.stop(t + 0.2); } catch (e) {}
    });
    live = [];
  };

  /** Play one note at time t for len seconds: a piano sample if loaded, otherwise a simple tone. */
  function voice(a, key, t, len, { stacc = false, accent = false } = {}) {
    const g = a.createGain();
    g.connect(a.destination);
    if (NL.pianoReady && !NL.useTones) {
      const midi = midiOf(key);
      const s = nearestSample(midi);
      const src = a.createBufferSource();
      src.buffer = s.buffer;
      src.playbackRate.value = Math.pow(2, (midi - s.midi) / 12);
      const vol = accent ? 0.75 : 0.6;
      g.gain.setValueAtTime(vol, t);
      // Key released: the damper stops the string quickly but not instantly.
      const off = t + len;
      g.gain.setValueAtTime(vol, off);
      g.gain.setTargetAtTime(0, off, stacc ? 0.03 : 0.06);
      src.connect(g);
      src.start(t);
      src.stop(Math.min(off + 0.5, t + s.buffer.duration / src.playbackRate.value));
      live.push({ src, gain: g });
      return;
    }
    const o = a.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz(key);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.012);
    g.gain.linearRampToValueAtTime(0.22, t + Math.max(0.02, len - 0.03));
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g);
    o.start(t); o.stop(t + len + 0.02);
    live.push({ src: o, gain: g });
  }
  NL.click = (when, accent) => {
    const a = ac(), o = a.createOscillator(), g = a.createGain();
    o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.25, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
    o.connect(g).connect(a.destination);
    o.start(when); o.stop(when + 0.06);
    live.push({ src: o, gain: g }); // so NL.stop() also cancels clicks still to come
  };
  // Swing: in a pair of quavers on a beat (quaver on the beat, then a note on its "&"), the "&" moves
  // to 2/3 of the beat, so the pair is played long-short. Only simple time (x/4).
  NL.swungOnsets = (notes, ts) => {
    const on = NL.onsets(notes);
    if (!ts.swing || ts.den !== 4) return on;
    return on.map((q, i) => {
      const beat = Math.floor(q + 1e-9);
      const pair = i > 0 && Math.abs(on[i - 1] - beat) < 1e-6 && Math.abs(NL.quarters(notes[i - 1]) - 0.5) < 1e-6;
      return pair && Math.abs(q - beat - 0.5) < 1e-6 ? beat + 2 / 3 : q;
    });
  };
  /** Does swing change anything in these notes? */
  NL.hasSwingPairs = (notes) => NL.swungOnsets(notes, { num: 4, den: 4, swing: true }).some((q, i) => Math.abs(q - NL.onsets(notes)[i]) > 1e-6);
  /** Play a bar. Returns { start (AudioContext time), secPerQ }. */
  NL.play = (notes, ts, bpm = 80, { countIn = 0, metronome = false, bars = 1 } = {}) => {
    const a = ac();
    if (a.state === 'suspended' && a.resume) a.resume().catch(() => {});
    NL.stop();
    const spq = (60 / bpm) * (ts.den / 4); // seconds per crotchet (bpm counts the time-signature unit)
    const beatQ = 4 / ts.den;
    const t0 = a.currentTime + 0.15;
    for (let i = 0; i < countIn; i++) NL.click(t0 + i * spq * beatQ, i === 0);
    const start = t0 + countIn * spq * beatQ;
    if (metronome) for (let i = 0; i < ts.num * bars; i++) NL.click(start + i * spq * beatQ, i % ts.num === 0);
    const on = NL.swungOnsets(notes, ts);
    notes.forEach((n, i) => {
      if (n.rest) return;
      if (i > 0 && notes[i - 1].tie && !notes[i - 1].rest) return; // held on from the tied note before
      const t = start + on[i] * spq;
      let j = i; while (notes[j].tie && j + 1 < notes.length) j++; // a tied note sounds until the end of the chain
      const end = j + 1 < notes.length ? start + on[j + 1] * spq : start + NL.barQuarters(ts) * bars * spq;
      // Hold for (almost) the full written length so long notes are clearly heard to the end;
      // staccato notes are released early.
      const len = n.stacc ? Math.max(0.08, (end - t) * 0.35) : Math.max(0.06, end - t - 0.04);
      const accent = Math.abs(on[i] % NL.barQuarters(ts)) < 1e-6; // first beat of each bar a touch louder
      voice(a, n.key, t, len, { stacc: n.stacc, accent });
    });
    return { start, secPerQ: spq, ctx: a };
  };
  NL.now = () => ac().currentTime;
  // How far behind the scheduled time the sound actually reaches the speakers (seconds).
  NL.latency = () => { const a = ac(); return (a.outputLatency || 0) + (a.baseLatency || 0); };

  // ---- Small UI helpers ----------------------------------------------------
  /** Render a single note glyph (for palettes) into el. */
  NL.glyph = (el, n, { w = 64, h = 96, aids = true } = {}) => {
    el.innerHTML = '';
    const r = new VF.Renderer(el, VF.Renderer.Backends.SVG);
    r.resize(w, h);
    const ctx = r.getContext();
    const st = new VF.Stave(0, 4, w);
    st.setContext(ctx).draw();
    const sn = new VF.StaveNote({ keys: ['b/4'], duration: NL.toVFDuration(n), stem_direction: n.d === 'w' ? 1 : 1 });
    if (n.dots) {
      VF.Dot.buildAndAttach([sn], { all: true });
      if (aids) sn.getModifiersByType('Dot').forEach((d) => d.setStyle({ fillStyle: NL.DOT_COLOUR, strokeStyle: NL.DOT_COLOUR }));
    }
    const v = new VF.Voice({ num_beats: 4, beat_value: 4 }).setMode(VF.Voice.Mode.SOFT).addTickables([sn]);
    new VF.Formatter().joinVoices([v]).format([v], 0);
    sn.setXShift(w / 2 - 24 - (n.dots ? 3 : 0));
    v.draw(ctx, st);
  };

  /** Pointer-based drag & drop that works with mouse and touch. */
  NL.draggable = (el, getData, onDrop) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const ghost = el.cloneNode(true);
      ghost.classList.add('drag-ghost');
      Object.assign(ghost.style, { position: 'fixed', pointerEvents: 'none', zIndex: 1000, left: e.clientX - el.offsetWidth / 2 + 'px', top: e.clientY - el.offsetHeight / 2 + 'px', width: el.offsetWidth + 'px' });
      document.body.appendChild(ghost);
      let moved = false;
      const mv = (ev) => {
        moved = true;
        ghost.style.left = ev.clientX - el.offsetWidth / 2 + 'px';
        ghost.style.top = ev.clientY - el.offsetHeight / 2 + 'px';
        document.querySelectorAll('[data-drop]').forEach((d) => {
          const r = d.getBoundingClientRect();
          d.classList.toggle('drop-hover', ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom);
        });
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        ghost.remove();
        let target = null;
        document.querySelectorAll('[data-drop]').forEach((d) => {
          d.classList.remove('drop-hover');
          const r = d.getBoundingClientRect();
          if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) target = d;
        });
        // A plain click (no drag) also counts as "add" – handy on touch screens.
        if (target || !moved) onDrop(getData(), target, ev);
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    });
  };

  // A small horizontal bar showing a note's length: a semibreve fills the track, gridlines mark crotchets.
  NL.LCOL = { w: '#5f3dc4', h: '#1971c2', q: '#2f9e44', '8': '#e8590c', '16': '#c2255c' };
  NL.lengthBar = (n, { height = 8, track = '#e9ecef', grid = '#ced4da' } = {}) => {
    const fill = n.rest ? 'repeating-linear-gradient(45deg,#868e96 0 3px,#ced4da 3px 6px)' : NL.LCOL[n.d];
    return `<div class="lenbar" title="${NL.quarters(n)} of 4 crotchets" style="position:relative;height:${height}px;border-radius:${height / 2}px;margin:4px 6px 2px;background:${track};overflow:hidden">`
      + `<div style="position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(25% - 1px),${grid} calc(25% - 1px) 25%)"></div>`
      + `<div style="position:relative;height:100%;width:${(NL.quarters(n) / 4) * 100}%;background:${fill};border-radius:${height / 2}px"></div></div>`;
  };

  // Palette entries used in build modes
  NL.PALETTE = NL.parse('w h. h q. q 8. 8 16 wr hr qr 8r');
})();
