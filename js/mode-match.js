/* Same length?: different ways to write one length. Compare two spellings (a dotted note, a tie, a single note),
 * or pick every spelling that lasts as long as a target. The notes on offer follow the level picker. */
(function () {
  const { $ } = App;
  const S = { q: null, answered: false, right: 0, done: 0, run: 0 };
  const EPS = 1e-9;
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Note values available at the current level.
  function pool() {
    const L = App.level();
    const t = ['w', 'h', 'q'];
    if (L >= 2) t.push('h.');
    if (L >= 3) t.push('8');
    if (L >= 4) t.push('q.');
    if (L >= 9) t.push('8.', '16');
    return NL.VALUES.filter((v) => t.includes(v.d + (v.dots ? '.' : '')));
  }
  // Every way to write length `len` with 1 to 3 tied notes, longest first.
  function spellings(len, P, max = 3) {
    const out = [];
    const go = (left, from, acc) => {
      if (Math.abs(left) < EPS) {
        // Keep it readable: one or two notes, or three of the same (quaver⁀quaver⁀quaver); at most one dotted note.
        const ok = acc.length <= 2 || acc.every((v) => v === acc[0] && !v.dots);
        if (ok && acc.filter((v) => v.dots).length <= 1) out.push(acc);
        return;
      }
      if (acc.length >= max) return;
      for (let k = from; k < P.length; k++) if (P[k].q <= left + EPS) go(left - P[k].q, k, [...acc, P[k]]);
    };
    go(len, 0, []);
    return out;
  }
  const lenOf = (sp) => sp.reduce((a, v) => a + v.q, 0);
  const key = (sp) => sp.map((v) => v.d + (v.dots ? '.' : '')).join('~');
  const nameOf = (sp) => sp.map((v) => NL.name(v)).join(' ⁀ ');
  const crot = (q) => `${NL.frac(q)} crotchet${Math.abs(q - 1) < EPS ? '' : 's'}`;
  const sumText = (sp) => (sp.length > 1 ? `${sp.map((v) => NL.frac(v.q)).join(' + ')} = ${crot(lenOf(sp))}` : crot(lenOf(sp)));
  const notesOf = (sp) => sp.map((v, i) => ({ d: v.d, dots: v.dots, key: 'c/5', tie: i < sp.length - 1 }));

  // Lengths that can be written at least two ways with this pool (so there is something to compare).
  function lengths(P) {
    const out = [];
    for (let q = 0.25; q <= 4 + EPS; q += 0.25) if (spellings(q, P).length >= 2) out.push(Math.round(q * 4) / 4);
    return out;
  }
  // A spelling of a nearby (different) length, to compare against.
  function near(len, P) {
    const step = P.some((v) => v.q < 0.5 - EPS) ? 0.25 : 0.5;
    const opts = [];
    for (const d of [step, -step, 2 * step, -2 * step, 1, -1]) {
      const l = len + d;
      if (l > EPS && l <= 4 + EPS) spellings(l, P).forEach((sp) => opts.push(sp));
    }
    return rnd(opts);
  }

  function newQ() {
    const P = pool();
    const Ls = lengths(P);
    S.answered = false;
    $('mFb').innerHTML = ''; $('mFb').className = 'mfb';
    const len = rnd(Ls);
    const all = shuffle(spellings(len, P));
    if (Math.random() < 0.55) {
      // Compare two.
      const a = all[0];
      const same = Math.random() < 0.5;
      // Prefer pairs where at least one side uses a tie or a dot, so it's about spelling.
      const b = same ? all[1] : near(len, P);
      S.q = { type: 'cmp', items: Math.random() < 0.5 ? [a, b] : [b, a] };
    } else {
      // Pick every match for a target.
      const target = all.find((sp) => sp.length === 1) || all[0];
      const rightOnes = all.filter((sp) => sp !== target).slice(0, 1 + Math.floor(Math.random() * Math.min(3, all.length - 1)));
      const wrong = [];
      for (let g = 0; g < 40 && rightOnes.length + wrong.length < 4; g++) {
        const w = near(len, P);
        if (w && ![...rightOnes, ...wrong].some((x) => key(x) === key(w))) wrong.push(w);
      }
      S.q = { type: 'pick', target, items: shuffle([...rightOnes, ...wrong]), len };
    }
    draw();
  }

  function stave(el, sp, width) {
    const num = Math.round(lenOf(sp) * 4);
    NL.render(el, notesOf(sp), { num, den: 16 }, { aids: App.aids(), width, timeSig: false, scale: 1 });
  }
  function item(sp, i) {
    const d = document.createElement('div');
    d.className = 'mitem';
    d.dataset.i = i;
    const st = document.createElement('div'); st.className = 'mst';
    d.appendChild(st);
    d.insertAdjacentHTML('beforeend', `<div class="mcap"></div><div class="mbar"></div><button class="btn quiet mplay" title="Listen">🔈</button>`);
    d.querySelector('.mplay').onclick = (e) => { e.stopPropagation(); NL.play(notesOf(sp), { num: Math.ceil(lenOf(sp)), den: 4 }, 80, { countIn: 2 }); };
    stave(st, sp, Math.max(150, 80 + sp.length * 55));
    return d;
  }

  function draw() {
    const q = S.q, box = $('mQ');
    box.innerHTML = '';
    $('mAns').innerHTML = '';
    if (q.type === 'cmp') {
      $('mPrompt').innerHTML = 'Which lasts longer, or are they <b>the same length</b>?';
      const row = document.createElement('div'); row.className = 'mrow';
      q.items.forEach((sp, i) => row.appendChild(item(sp, i)));
      box.appendChild(row);
      [['First is longer', 0], ['Same length', 1], ['Second is longer', 2]].forEach(([t, v]) => {
        const b = document.createElement('button'); b.className = 'btn'; b.textContent = t;
        b.onclick = () => answerCmp(v, b);
        $('mAns').appendChild(b);
      });
    } else {
      const one = q.target.length === 1;
      $('mPrompt').innerHTML = `Tick <b>every</b> one that lasts as long as ${one ? `a <b>${NL.name(q.target[0])}</b>` : `<b>${nameOf(q.target)}</b>`}:`;
      const tgt = document.createElement('div'); tgt.className = 'mrow';
      const ti = item(q.target, -1); ti.classList.add('target');
      tgt.appendChild(ti);
      box.appendChild(tgt);
      const row = document.createElement('div'); row.className = 'mrow opts';
      q.items.forEach((sp, i) => {
        const it = item(sp, i);
        it.classList.add('pickable');
        it.insertAdjacentHTML('afterbegin', '<div class="tick">✓</div>');
        it.onclick = () => { if (!S.answered) it.classList.toggle('on'); };
        row.appendChild(it);
      });
      box.appendChild(row);
      const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = 'Check';
      b.onclick = answerPick;
      $('mAns').appendChild(b);
    }
  }

  // After answering: name and length under every item, with a bar to scale so equal lengths line up.
  function reveal(extra = []) {
    const q = S.q;
    const items = [...$('mQ').querySelectorAll('.mitem')];
    const sps = items.map((el) => (+el.dataset.i < 0 ? q.target : q.items[+el.dataset.i]));
    const max = Math.max(...sps.map(lenOf));
    items.forEach((el, k) => {
      const sp = sps[k];
      el.querySelector('.mcap').innerHTML = `<b>${NL.cap(nameOf(sp))}</b><br>${sumText(sp)}`;
      const bar = el.querySelector('.mbar');
      bar.innerHTML = sp.map((v) => `<i style="width:${(v.q / max) * 100}%"></i>`).join('');
      bar.style.width = `${(lenOf(sp) / max) * 100}%`;
    });
    extra.forEach(([el, cls]) => el.classList.add(cls));
  }

  function score(ok, html) {
    S.answered = true; S.done++; if (ok) { S.right++; S.run++; } else S.run = 0;
    $('mFb').className = 'mfb ' + (ok ? 'ok' : 'bad');
    $('mFb').innerHTML = html;
    $('mScore').textContent = `${S.right} of ${S.done} right this session${S.run >= 3 ? ` · ${S.run} in a row 🎉` : ''}`;
    $('mAns').querySelectorAll('button').forEach((b) => (b.disabled = true));
    const P = App.progress; const st = (P.match ||= { r: 0, w: 0 }); ok ? st.r++ : st.w++; App.save();
  }
  function why(a, b) {
    const la = lenOf(a), lb = lenOf(b);
    const tell = (sp) => `${NL.cap(nameOf(sp))} = ${sumText(sp)}`;
    return `${tell(a)}. ${tell(b)}.` + (Math.abs(la - lb) < EPS ? ' Same length, written two ways.' : '');
  }
  function answerCmp(v, btn) {
    if (S.answered) return;
    const [a, b] = S.q.items;
    const la = lenOf(a), lb = lenOf(b);
    const truth = Math.abs(la - lb) < EPS ? 1 : la > lb ? 0 : 2;
    const ok = v === truth;
    reveal();
    btn.classList.add(ok ? 'picked-ok' : 'picked-bad');
    const words = ['The first one is longer.', 'They are the same length.', 'The second one is longer.'][truth];
    score(ok, `${ok ? '✓ Right.' : '✗ Not quite.'} ${words} ${why(a, b)}`);
  }
  function answerPick() {
    if (S.answered) return;
    const q = S.q;
    const els = [...$('mQ').querySelectorAll('.pickable')];
    let ok = true;
    const marks = [];
    els.forEach((el) => {
      const sp = q.items[+el.dataset.i];
      const match = Math.abs(lenOf(sp) - q.len) < EPS;
      const on = el.classList.contains('on');
      if (match !== on) ok = false;
      marks.push([el, match ? (on ? 'good' : 'missed') : on ? 'wrongpick' : 'fine']);
    });
    reveal(marks);
    const n = els.filter((el) => Math.abs(lenOf(q.items[+el.dataset.i]) - q.len) < EPS).length;
    score(ok, `${ok ? '✓ Right.' : '✗ Not quite.'} ${NL.cap(nameOf(q.target))} lasts ${crot(q.len)}, so ${n === 1 ? 'one' : n} of these ${n === 1 ? 'matches' : 'match'} (green). ${ok ? '' : 'Dashed outline = a match you missed; red = not the same length.'}`);
  }

  App.modes.match = {
    init() { $('mNext').onclick = newQ; },
    show() { if (!S.q || S.answered) newQ(); else draw(); },
    refresh() { if (App.current === 'match' && S.q) newQ(); },
    resize() {},
    newQ,
    state: S,
    spellings,
  };
})();
