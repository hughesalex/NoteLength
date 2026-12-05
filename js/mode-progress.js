/* My progress: stat tiles and charts built from the per-bar history, plus export / import. */
(function () {
  const { $ } = App;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const C1 = 'var(--series-1)', C2 = 'var(--series-2)';
  const NAMES_ORDER = ['semibreve', 'dotted minim', 'minim', 'dotted crotchet', 'crotchet', 'dotted quaver', 'quaver', 'semiquaver'];

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dayLabel = (k) => new Date(k + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  };
  const text = (parent, x, y, str, attrs = {}) => { const t = el('text', { x, y, ...attrs }, parent); t.textContent = str; return t; };

  // Tooltip shared by all charts in a container.
  function tipFor(box) {
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; box.appendChild(tip);
    return {
      show(x, y, rows) {
        tip.replaceChildren();
        rows.forEach((r, i) => {
          const line = document.createElement('div');
          if (r.key) { const k = document.createElement('span'); k.className = 'k'; k.style.borderColor = r.key; line.appendChild(k); }
          if (r.value != null) { const b = document.createElement('b'); b.textContent = r.value; line.appendChild(b); line.appendChild(document.createTextNode(' ')); }
          line.appendChild(document.createTextNode(r.label));
          if (i === 0 && r.value == null) line.style.marginBottom = '2px';
          tip.appendChild(line);
        });
        tip.hidden = false;
        const bw = box.clientWidth, tw = tip.offsetWidth;
        tip.style.left = Math.min(Math.max(0, x + 12), bw - tw) + 'px';
        tip.style.top = Math.max(0, y - tip.offsetHeight - 8) + 'px';
      },
      hide() { tip.hidden = true; },
    };
  }

  function tableView(box, headers, rows) {
    const d = document.createElement('details'); d.className = 'tabletoggle';
    const s = document.createElement('summary'); s.textContent = 'Show as a table'; d.appendChild(s);
    const t = document.createElement('table');
    const hr = document.createElement('tr');
    headers.forEach((h) => { const th = document.createElement('th'); th.textContent = h; hr.appendChild(th); });
    t.appendChild(hr);
    rows.forEach((r) => { const tr = document.createElement('tr'); r.forEach((c) => { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }); t.appendChild(tr); });
    d.appendChild(t); box.appendChild(d);
  }

  function legend(box, items, square) {
    const l = document.createElement('div'); l.className = 'legend';
    items.forEach(([label, color]) => {
      const s = document.createElement('span'); const i = document.createElement('i');
      if (square) { i.className = 'sq'; i.style.background = color; } else i.style.borderColor = color;
      s.appendChild(i); s.appendChild(document.createTextNode(label)); l.appendChild(s);
    });
    box.appendChild(l);
  }

  // ---- Aggregation ----
  function aggregate() {
    const H = App.progress.history || [];
    const days = new Map(), types = new Map();
    let notes = 0, nameR = 0, lenR = 0, perfect = 0;
    H.forEach((b) => {
      const k = dayKey(b.t);
      const d = days.get(k) || { bars: 0, notes: 0, nameR: 0, lenR: 0, perfect: 0 };
      d.bars++;
      let allOk = true;
      b.n.forEach(([name, nOk, lOk]) => {
        d.notes++; d.nameR += nOk; d.lenR += lOk; notes++; nameR += nOk; lenR += lOk;
        if (!(nOk && lOk)) allOk = false;
        const base = name.replace(' rest', ' rest');
        const ty = types.get(base) || { n: 0, nameR: 0, lenR: 0 };
        ty.n++; ty.nameR += nOk; ty.lenR += lOk; types.set(base, ty);
      });
      if (allOk) { d.perfect++; perfect++; }
      days.set(k, d);
    });
    return { H, days: [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])), types, notes, nameR, lenR, perfect };
  }

  // ---- Stat tiles ----
  function tiles(A) {
    const P = App.progress;
    const items = [
      ['Bars checked', String(A.H.length), `${A.days.length} day${A.days.length === 1 ? '' : 's'} of practice`],
      ['Perfect bars', `${pct(A.perfect, A.H.length)}%`, `${A.perfect} of ${A.H.length}`],
      ['Note names right', `${pct(A.nameR, A.notes)}%`, `${A.nameR} of ${A.notes} notes`],
      ['Lengths right', `${pct(A.lenR, A.notes)}%`, `${A.lenR} of ${A.notes} notes`],
      ['Current level', String(P.level), NL.LEVELS[P.level - 1].title],
    ];
    $('pTiles').replaceChildren(...items.map(([l, v, d]) => {
      const t = document.createElement('div'); t.className = 'stat';
      [['l', l], ['v', v], ['d', d]].forEach(([c, s]) => { const e = document.createElement('div'); e.className = c; e.textContent = s; t.appendChild(e); });
      return t;
    }));
  }

  // ---- Accuracy by day: two lines, one 0–100% axis ----
  function accuracyChart(A) {
    const box = $('pAcc'); box.replaceChildren();
    if (!A.days.length) { box.innerHTML = '<div class="empty">No bars checked yet. Check a few bars in Name &amp; count and your charts will appear here.</div>'; return; }
    legend(box, [['Names right', C1], ['Lengths right', C2]]);
    const W = Math.max(320, box.clientWidth), H = 220, m = { l: 40, r: 120, t: 10, b: 26 };
    const svg = el('svg', { width: W, height: H, role: 'img', 'aria-label': 'Accuracy by day' }, box);
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const n = A.days.length;
    const X = (i) => m.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const Y = (v) => m.t + ih - (v / 100) * ih;
    [0, 25, 50, 75, 100].forEach((v) => {
      el('line', { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), stroke: 'var(--grid)', 'stroke-width': 1 }, svg);
      text(svg, m.l - 6, Y(v) + 4, v + '%', { 'text-anchor': 'end' });
    });
    const every = Math.ceil(n / Math.max(1, Math.floor(iw / 70)));
    A.days.forEach(([k], i) => { if (i % every === 0 || i === n - 1) text(svg, X(i), H - 6, dayLabel(k), { 'text-anchor': 'middle' }); });
    const series = [
      { label: 'Names right', color: C1, vals: A.days.map(([, d]) => pct(d.nameR, d.notes)) },
      { label: 'Lengths right', color: C2, vals: A.days.map(([, d]) => pct(d.lenR, d.notes)) },
    ];
    series.forEach((s) => {
      if (n > 1) el('path', { d: s.vals.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(''), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
      if (n <= 20) s.vals.forEach((v, i) => el('circle', { cx: X(i), cy: Y(v), r: 4, fill: s.color, stroke: '#fff', 'stroke-width': 2 }, svg));
    });
    // Direct end labels, unless the two lines finish too close together (the legend covers that case).
    const [a, b] = series.map((s) => s.vals[n - 1]);
    if (Math.abs(Y(a) - Y(b)) >= 14) series.forEach((s) => text(svg, X(n - 1) + 10, Y(s.vals[n - 1]) + 4, `${s.label} ${s.vals[n - 1]}%`, { class: 'lab' }));
    else text(svg, X(n - 1) + 10, (Y(a) + Y(b)) / 2 + 4, `${a}% / ${b}%`, { class: 'lab' });
    // Crosshair + tooltip
    const tip = tipFor(box);
    const cross = el('line', { y1: m.t, y2: m.t + ih, stroke: 'var(--text-secondary)', 'stroke-width': 1, visibility: 'hidden' }, svg);
    const hit = el('rect', { x: m.l - 10, y: 0, width: iw + 20, height: H, fill: 'transparent' }, svg);
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const px = e.clientX - r.left;
      const i = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / iw) * (n - 1))));
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      const [k, d] = A.days[i];
      const lr = svg.getBoundingClientRect(), br = box.getBoundingClientRect();
      tip.show(X(i) + lr.left - br.left, Y(Math.max(series[0].vals[i], series[1].vals[i])) + lr.top - br.top, [
        { label: `${dayLabel(k)} · ${d.bars} bar${d.bars === 1 ? '' : 's'}` },
        { key: C1, value: series[0].vals[i] + '%', label: 'names right' },
        { key: C2, value: series[1].vals[i] + '%', label: 'lengths right' },
      ]);
    });
    hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tip.hide(); });
    tableView(box, ['Day', 'Bars', 'Notes', 'Names right', 'Lengths right'], A.days.map(([k, d]) => [dayLabel(k), d.bars, d.notes, pct(d.nameR, d.notes) + '%', pct(d.lenR, d.notes) + '%']));
  }

  // ---- Tap the rhythm: one line, average timing score per day ----
  function tapChart() {
    const box = $('pTap'); box.replaceChildren();
    const T = App.progress.taps || [];
    if (!T.length) { box.innerHTML = '<div class="empty">No bars tapped yet. Try <i>Tap the rhythm</i> and your timing will show up here.</div>'; return; }
    const m0 = new Map();
    T.forEach((b) => { const k = dayKey(b.t); const d = m0.get(k) || { bars: 0, sum: 0, bpm: 0 }; d.bars++; d.sum += b.pct; d.bpm += b.bpm; m0.set(k, d); });
    const days = [...m0.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const vals = days.map(([, d]) => Math.round(d.sum / d.bars));
    const W = Math.max(320, box.clientWidth), H = 180, m = { l: 40, r: 120, t: 10, b: 26 };
    const svg = el('svg', { width: W, height: H, role: 'img', 'aria-label': 'Tap the rhythm timing score by day' }, box);
    const iw = W - m.l - m.r, ih = H - m.t - m.b, n = days.length;
    const X = (i) => m.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const Y = (v) => m.t + ih - (v / 100) * ih;
    [0, 50, 100].forEach((v) => {
      el('line', { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), stroke: 'var(--grid)', 'stroke-width': 1 }, svg);
      text(svg, m.l - 6, Y(v) + 4, v + '%', { 'text-anchor': 'end' });
    });
    const every = Math.ceil(n / Math.max(1, Math.floor(iw / 70)));
    days.forEach(([k], i) => { if (i % every === 0 || i === n - 1) text(svg, X(i), H - 6, dayLabel(k), { 'text-anchor': 'middle' }); });
    if (n > 1) el('path', { d: vals.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(''), fill: 'none', stroke: C1, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
    if (n <= 20) vals.forEach((v, i) => el('circle', { cx: X(i), cy: Y(v), r: 4, fill: C1, stroke: '#fff', 'stroke-width': 2 }, svg));
    text(svg, X(n - 1) + 10, Y(vals[n - 1]) + 4, `Timing ${vals[n - 1]}%`, { class: 'lab' });
    const tip = tipFor(box);
    const cross = el('line', { y1: m.t, y2: m.t + ih, stroke: 'var(--text-secondary)', 'stroke-width': 1, visibility: 'hidden' }, svg);
    const hit = el('rect', { x: m.l - 10, y: 0, width: iw + 20, height: H, fill: 'transparent' }, svg);
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect(), br = box.getBoundingClientRect();
      const i = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - m.l) / iw) * (n - 1))));
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      const [k, d] = days[i];
      tip.show(X(i) + r.left - br.left, Y(vals[i]) + r.top - br.top, [
        { label: `${dayLabel(k)} · ${d.bars} bar${d.bars === 1 ? '' : 's'} · about ${Math.round(d.bpm / d.bars)} per minute` },
        { key: C1, value: vals[i] + '%', label: 'average timing' },
      ]);
    });
    hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tip.hide(); });
    tableView(box, ['Day', 'Bars tapped', 'Average timing', 'Average speed'], days.map(([k, d], i) => [dayLabel(k), d.bars, vals[i] + '%', Math.round(d.bpm / d.bars) + ' per min']));
  }

  // ---- Accuracy by note type: horizontal paired bars ----
  function typesChart(A) {
    const box = $('pTypes'); box.replaceChildren();
    const rows = [...A.types.entries()].map(([name, t]) => ({ name, n: t.n, a: pct(t.nameR, t.n), b: pct(t.lenR, t.n) }));
    if (!rows.length) { box.innerHTML = '<div class="empty">Nothing yet.</div>'; return; }
    const order = (nm) => { const i = NAMES_ORDER.indexOf(nm.replace(' rest', '')); return i + (nm.includes('rest') ? 0.5 : 0); };
    rows.sort((x, y) => Math.min(x.a, x.b) - Math.min(y.a, y.b) || order(x.name) - order(y.name));
    legend(box, [['Names right', C1], ['Lengths right', C2]], true);
    const W = Math.max(300, box.clientWidth), rowH = 34, m = { l: 128, r: 44, t: 4, b: 20 };
    const H = m.t + rows.length * rowH + m.b;
    const svg = el('svg', { width: W, height: H, role: 'img', 'aria-label': 'Accuracy by note type' }, box);
    const iw = W - m.l - m.r;
    const X = (v) => m.l + (v / 100) * iw;
    [0, 50, 100].forEach((v) => {
      el('line', { x1: X(v), x2: X(v), y1: m.t, y2: H - m.b, stroke: 'var(--grid)', 'stroke-width': 1 }, svg);
      text(svg, X(v), H - 4, v + '%', { 'text-anchor': 'middle' });
    });
    const tip = tipFor(box);
    const barPath = (x0, y, w, h) => {
      const r = Math.min(4, w); // rounded data end, square at the baseline
      return `M${x0},${y}H${x0 + w - r}Q${x0 + w},${y} ${x0 + w},${y + r}V${y + h - r}Q${x0 + w},${y + h} ${x0 + w - r},${y + h}H${x0}Z`;
    };
    rows.forEach((r, i) => {
      const y = m.t + i * rowH + 5;
      text(svg, m.l - 8, y + 14, NL.cap(r.name), { 'text-anchor': 'end', class: 'lab' });
      text(svg, m.l - 8, y + 26, `${r.n} tr${r.n === 1 ? 'y' : 'ies'}`, { 'text-anchor': 'end' });
      [[r.a, C1, 'names right', 0], [r.b, C2, 'lengths right', 12]].forEach(([v, c, lab, dy]) => {
        const w = Math.max(0, (v / 100) * iw);
        if (w > 0) el('path', { d: barPath(m.l, y + dy, w, 10), fill: c }, svg);
        text(svg, m.l + w + 5, y + dy + 9, v + '%');
        const h = el('rect', { x: m.l, y: y + dy - 1, width: iw, height: 12, fill: 'transparent', tabindex: 0 }, svg);
        const show = () => {
          const lr = svg.getBoundingClientRect(), br = box.getBoundingClientRect();
          tip.show(m.l + w + lr.left - br.left, y + dy + lr.top - br.top, [{ label: NL.cap(r.name) }, { key: c, value: v + '%', label: `${lab} (${r.n} tries)` }]);
        };
        h.addEventListener('pointermove', show); h.addEventListener('focus', show);
        h.addEventListener('pointerleave', () => tip.hide()); h.addEventListener('blur', () => tip.hide());
      });
    });
    tableView(box, ['Note', 'Tries', 'Names right', 'Lengths right'], rows.map((r) => [NL.cap(r.name), r.n, r.a + '%', r.b + '%']));
  }

  // ---- Bars per day: last 30 days, one series ----
  function daysChart(A) {
    const box = $('pDays'); box.replaceChildren();
    const map = new Map(A.days);
    const keys = [];
    for (let i = 29; i >= 0; i--) keys.push(dayKey(Date.now() - i * 86400000));
    const vals = keys.map((k) => (map.get(k) || { bars: 0 }).bars);
    const max = Math.max(...vals);
    if (!max) { box.innerHTML = '<div class="empty">No practice in the last 30 days.</div>'; return; }
    const W = Math.max(280, box.clientWidth), H = 150, m = { l: 30, r: 6, t: 16, b: 22 };
    const svg = el('svg', { width: W, height: H, role: 'img', 'aria-label': 'Bars practised per day' }, box);
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const step = iw / keys.length, bw = Math.min(24, step - 2);
    const top = Math.max(4, Math.ceil(max / 4) * 4);
    const Y = (v) => m.t + ih - (v / top) * ih;
    [0, top / 2, top].forEach((v) => {
      el('line', { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), stroke: 'var(--grid)', 'stroke-width': 1 }, svg);
      text(svg, m.l - 6, Y(v) + 4, String(v), { 'text-anchor': 'end' });
    });
    const tip = tipFor(box);
    const maxI = vals.lastIndexOf(max);
    keys.forEach((k, i) => {
      const x = m.l + i * step + (step - bw) / 2, v = vals[i];
      if (v) {
        const y = Y(v), h = m.t + ih - y, r = Math.min(4, h);
        el('path', { d: `M${x},${m.t + ih}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${m.t + ih}Z`, fill: C1 }, svg);
      }
      if (i === maxI) text(svg, x + bw / 2, Y(v) - 4, String(v), { 'text-anchor': 'middle', class: 'lab' });
      if ((keys.length - 1 - i) % 7 === 0) text(svg, x + bw / 2, H - 5, dayLabel(k), { 'text-anchor': i === keys.length - 1 ? 'end' : 'middle' });
      const h = el('rect', { x: m.l + i * step, y: m.t, width: step, height: ih, fill: 'transparent' }, svg);
      h.addEventListener('pointermove', () => {
        const lr = svg.getBoundingClientRect(), br = box.getBoundingClientRect();
        tip.show(x + lr.left - br.left, Y(v) + lr.top - br.top, [{ label: dayLabel(k) }, { key: C1, value: String(v), label: `bar${v === 1 ? '' : 's'} checked` }]);
      });
      h.addEventListener('pointerleave', () => tip.hide());
    });
    tableView(box, ['Day', 'Bars checked'], keys.map((k, i) => [dayLabel(k), vals[i]]).filter((r) => r[1]));
  }

  function levelHistory() {
    const L = App.progress.levels || [];
    const box = $('pLevels');
    if (!L.length) { box.innerHTML = `<div class="empty">You're on level ${App.progress.level}. Level changes will be listed here.</div>`; return; }
    box.className = 'levels';
    box.replaceChildren(...L.slice().reverse().slice(0, 12).map((e) => {
      const d = document.createElement('div');
      const s = document.createElement('span');
      s.textContent = new Date(e.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      d.appendChild(s);
      d.appendChild(document.createTextNode(`${e.how === 'up' ? 'Levelled up to' : 'Chose'} level ${e.level}: ${NL.LEVELS[e.level - 1]?.title || ''}`));
      return d;
    }));
  }

  function draw() { const A = aggregate(); tiles(A); accuracyChart(A); tapChart(); typesChart(A); daysChart(A); levelHistory(); }

  // ---- Export / import ----
  function exportData() {
    const blob = new Blob([JSON.stringify({ app: 'note-length', version: 1, exported: new Date().toISOString(), progress: App.progress }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `note-length-progress-${dayKey(Date.now())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    $('pMsg').textContent = 'Exported. Keep the file somewhere safe, or import it in another browser.';
  }
  function recount(P) {
    P.bars = P.history.length; P.perfect = 0; P.names = {};
    P.history.forEach((b) => {
      if (b.n.every(([, x, y]) => x && y)) P.perfect++;
      b.n.forEach(([name, x, y]) => { const s = (P.names[name] ||= { r: 0, w: 0 }); if (x && y) s.r++; else s.w++; });
    });
  }
  function importData(file) {
    const msg = $('pMsg');
    file.text().then((txt) => {
      let data;
      try { data = JSON.parse(txt); } catch { msg.textContent = "That file isn't a Note Length export."; return; }
      const inc = data && data.app === 'note-length' && data.progress;
      if (inc && !Array.isArray(inc.history)) inc.history = [];
      if (!inc) { msg.textContent = "That file isn't a Note Length export."; return; }
      App.migrate(inc);
      msg.replaceChildren(document.createTextNode(`The file has ${inc.history.length} bars; you have ${App.progress.history.length} here. `));
      const mk = (label, fn) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = label; b.style.marginLeft = '6px'; b.onclick = fn; msg.appendChild(b); };
      mk('Merge them', () => {
        const P = App.progress;
        const seen = new Set(P.history.map((b) => b.t));
        inc.history.forEach((b) => { if (!seen.has(b.t)) P.history.push(b); });
        P.history.sort((a, b) => a.t - b.t);
        const lseen = new Set((P.levels || []).map((l) => l.t));
        P.levels = [...(P.levels || []), ...(inc.levels || []).filter((l) => !lseen.has(l.t))].sort((a, b) => a.t - b.t);
        const tseen = new Set((P.taps || []).map((b) => b.t));
        P.taps = [...(P.taps || []), ...(inc.taps || []).filter((b) => !tseen.has(b.t))].sort((a, b) => a.t - b.t);
        P.level = Math.max(P.level, inc.level || 1);
        recount(P); done('Merged.');
      });
      mk('Replace mine', () => { App.progress = { ...App.fresh(), ...inc }; recount(App.progress); done('Replaced.'); });
      mk('Cancel', () => { msg.textContent = ''; });
    });
  }
  function done(t) { App.save(); App.fillLevels(); App.renderStats(); draw(); $('pMsg').textContent = t; }

  App.modes.progress = {
    init() {
      $('pExport').onclick = exportData;
      $('pImport').onchange = (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; };
      
    },
    show() { draw(); },
    resize: draw,
  };
})();
