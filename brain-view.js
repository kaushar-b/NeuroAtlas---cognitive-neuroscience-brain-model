/*
 * NeuroAtlas - SVG "glass brain" renderer.
 * Draws a stylised left-hemisphere lateral view with surface regions, deep structures
 * and connection pathways, and exposes a small API for the app to drive it.
 */
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs = {}, parent) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  // Stylised cerebrum outline (front of the brain at left).
  const CEREBRUM =
    'M118 330 C100 230 190 110 360 80 C520 50 740 80 840 190 C920 260 930 360 880 410 ' +
    'C850 440 780 440 740 430 C690 470 560 500 470 490 C410 485 350 470 320 440 ' +
    'C300 420 290 400 270 395 C220 400 140 390 118 330 Z';

  const LOBES = [
    { id: 'frontal', d: 'M0 0 L520 0 L520 68 C540 150 500 230 455 335 C400 372 340 385 290 395 L0 420 Z', tint: '#1a2a4d', label: ['FRONTAL', 175, 150] },
    { id: 'parietal', d: 'M520 0 L800 0 L800 130 C780 200 760 300 745 365 L650 322 C580 330 510 340 455 335 C500 230 540 150 520 68 Z', tint: '#172648', label: ['PARIETAL', 640, 120] },
    { id: 'occipital', d: 'M800 0 L1000 0 L1000 600 L740 600 L745 365 C760 300 780 200 800 130 Z', tint: '#15223f', label: ['OCCIPITAL', 850, 250] },
    { id: 'temporal', d: 'M290 395 C380 385 470 350 650 322 L745 365 L740 600 L200 600 L200 395 Z', tint: '#1c2c52', label: ['TEMPORAL', 440, 470] }
  ];

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Random-walk "gyri" curves for texture.
  function gyri(rand, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      let x = 140 + rand() * 780, y = 70 + rand() * 420;
      let a = rand() * Math.PI * 2;
      let d = `M${x.toFixed(0)} ${y.toFixed(0)}`;
      const segs = 4 + Math.floor(rand() * 4);
      for (let s = 0; s < segs; s++) {
        a += (rand() - 0.5) * 2.2;
        const len = 22 + rand() * 30;
        const cx = x + Math.cos(a + 0.8) * len * 0.9, cy = y + Math.sin(a + 0.8) * len * 0.9;
        x += Math.cos(a) * len; y += Math.sin(a) * len;
        d += ` Q${cx.toFixed(0)} ${cy.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)}`;
      }
      out.push(d);
    }
    return out;
  }

  function center(r) {
    const s = r.shape;
    if (s.t === 'ellipse') return [s.cx, s.cy];
    return r.label;
  }

  function create(svg, data, handlers) {
    handlers = handlers || {};
    svg.innerHTML = '';
    const regionById = {};
    data.regions.forEach((r) => (regionById[r.id] = r));
    const sysColor = (id) => data.systems[regionById[id].system].color;

    /* ---------- defs ---------- */
    const defs = el('defs', {}, svg);
    const clip = el('clipPath', { id: 'clip-cerebrum' }, defs);
    el('path', { d: CEREBRUM }, clip);
    const grad = el('linearGradient', { id: 'cortex-grad', x1: 0, y1: 0, x2: 0.4, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#1d2c52' }, grad);
    el('stop', { offset: '1', 'stop-color': '#0e1730' }, grad);
    const hatch = el('pattern', { id: 'hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 7, height: 7, fill: '#240d17' }, hatch);
    el('line', { x1: 0, y1: 0, x2: 0, y2: 7, stroke: '#ff4d6d', 'stroke-width': 2.2 }, hatch);

    /* ---------- base: cerebellum & brainstem ---------- */
    const gBase = el('g', { class: 'layer layer-base' }, svg);
    const gBrain = el('g', { class: 'cerebrum' }, svg);
    el('path', { d: CEREBRUM, fill: 'url(#cortex-grad)', class: 'cerebrum-fill' }, gBrain);
    const gClip = el('g', { 'clip-path': 'url(#clip-cerebrum)' }, gBrain);
    LOBES.forEach((l) => {
      el('path', { d: l.d, fill: l.tint, 'fill-opacity': 0.55, class: 'lobe lobe-' + l.id }, gClip);
    });
    const rand = mulberry32(5);
    const gGyri = el('g', { class: 'gyri' }, gClip);
    gyri(rand, 46).forEach((d) => el('path', { d }, gGyri));
    // major landmarks
    el('path', { d: 'M520 68 C540 150 500 230 455 335', class: 'sulcus major' }, gClip);
    el('path', { d: 'M290 395 C380 380 470 350 650 322', class: 'sulcus major' }, gClip);
    el('path', { d: 'M800 130 C780 200 760 300 745 365', class: 'sulcus' }, gClip);
    const gLobeLabels = el('g', { class: 'lobe-labels' }, gClip);
    LOBES.forEach((l) => {
      const t = el('text', { x: l.label[1], y: l.label[2], class: 'lobe-label' }, gLobeLabels);
      t.textContent = l.label[0];
    });
    el('path', { d: CEREBRUM, class: 'cerebrum-outline' }, gBrain);

    /* ---------- regions ---------- */
    const gSurface = el('g', { class: 'layer layer-surface', 'clip-path': 'url(#clip-cerebrum)' }, svg);
    const gTracts = el('g', { class: 'layer layer-tract' }, svg);
    const gEdges = el('g', { class: 'edges' }, svg);
    const gDeep = el('g', { class: 'layer layer-deep' }, svg);
    const gLabels = el('g', { class: 'labels' }, svg);

    const shapes = {};  // id -> svg element
    const labelEls = {};
    const state = { selected: null, hover: null, lesions: new Set(), highlight: null, pathways: 'active', lastA: {} };

    function buildShape(r, parent) {
      const s = r.shape;
      let node;
      if (s.t === 'ellipse') node = el('ellipse', { cx: s.cx, cy: s.cy, rx: s.rx, ry: s.ry }, parent);
      else if (s.t === 'blob') node = el('path', { d: s.d }, parent);
      else {
        node = el('path', { d: s.d, 'stroke-width': s.sw, transform: `translate(${s.dx || 0} 0)`, class: 'stroke-shape' }, parent);
        if (s.dash) node.setAttribute('stroke-dasharray', s.dash);
      }
      node.classList.add('region', 'sys-' + r.system, 'ly-' + r.layer);
      node.dataset.id = r.id;
      node.style.setProperty('--c', sysColor(r.id));
      node.style.setProperty('--a', 0);
      node.setAttribute('tabindex', 0);
      node.setAttribute('role', 'button');
      node.setAttribute('aria-label', `${r.name}. ${r.system}.`);
      node.addEventListener('click', (e) => { e.stopPropagation(); handlers.onSelect && handlers.onSelect(r.id); });
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handlers.onSelect && handlers.onSelect(r.id); }
      });
      node.addEventListener('mouseenter', (e) => { state.hover = r.id; handlers.onHover && handlers.onHover(r.id, e); refreshEdges(); });
      node.addEventListener('mousemove', (e) => handlers.onHover && handlers.onHover(r.id, e));
      node.addEventListener('mouseleave', () => { state.hover = null; handlers.onHover && handlers.onHover(null); refreshEdges(); });
      node.addEventListener('focus', () => { state.hover = r.id; refreshEdges(); });
      node.addEventListener('blur', () => { state.hover = null; refreshEdges(); });
      shapes[r.id] = node;
    }

    // z-order: bigger surface shapes first so small ones stay clickable
    data.regions.filter((r) => r.layer === 'base').forEach((r) => buildShape(r, gBase));
    const surf = data.regions.filter((r) => r.layer === 'surface');
    const area = (r) => (r.shape.t === 'ellipse' ? r.shape.rx * r.shape.ry : 1e6);
    surf.sort((a, b) => area(b) - area(a)).forEach((r) => buildShape(r, gSurface));
    data.regions.filter((r) => r.layer === 'tract').forEach((r) => buildShape(r, gTracts));
    data.regions.filter((r) => r.layer === 'deep').forEach((r) => buildShape(r, gDeep));

    data.regions.forEach((r) => {
      const t = el('text', { x: r.label[0], y: r.label[1], class: 'region-label', 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, gLabels);
      t.textContent = r.short;
      t.dataset.id = r.id;
      t.style.setProperty('--c', sysColor(r.id));
      labelEls[r.id] = t;
    });

    /* ---------- edges (region level) ---------- */
    const nodeRegion = {};
    data.nodes.forEach((n) => (nodeRegion[n.id] = n.region));
    const pairs = {};
    data.edges.forEach(([a, b, w]) => {
      const ra = nodeRegion[a], rb = nodeRegion[b];
      if (ra === rb) return;
      const key = ra + '>' + rb;
      if (!pairs[key] || Math.abs(w) > Math.abs(pairs[key].w)) pairs[key] = { a: ra, b: rb, w };
    });
    const edgeList = [];
    Object.values(pairs).forEach((p) => {
      const A = center(regionById[p.a]), B = center(regionById[p.b]);
      const dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const trim = 16;
      const x1 = A[0] + ux * trim, y1 = A[1] + uy * trim, x2 = B[0] - ux * trim, y2 = B[1] - uy * trim;
      const k = Math.min(60, len * 0.2);
      const cx = (x1 + x2) / 2 - uy * k, cy = (y1 + y2) / 2 + ux * k;
      const path = el('path', { d: `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, class: 'edge' + (p.w < 0 ? ' inhib' : '') }, gEdges);
      path.style.setProperty('--c', sysColor(p.a));
      path.style.setProperty('--a', 0);
      // arrowhead at end
      const tx = x2 - cx, ty = y2 - cy, tl = Math.hypot(tx, ty) || 1;
      const ex = tx / tl, ey = ty / tl, px = -ey, py = ex;
      const s = 6;
      const head = el('path', {
        d: p.w < 0
          ? `M${x2 + px * s} ${y2 + py * s} L${x2 - px * s} ${y2 - py * s}`
          : `M${x2} ${y2} L${x2 - ex * s * 1.6 + px * s} ${y2 - ey * s * 1.6 + py * s} L${x2 - ex * s * 1.6 - px * s} ${y2 - ey * s * 1.6 - py * s} Z`,
        class: 'edge-head' + (p.w < 0 ? ' inhib' : '')
      }, gEdges);
      head.style.setProperty('--c', sysColor(p.a));
      head.style.setProperty('--a', 0);
      edgeList.push({ a: p.a, b: p.b, w: p.w, path, head });
    });

    /* ---------- state refresh ---------- */
    function connected(id) {
      return edgeList.filter((e) => e.a === id || e.b === id);
    }

    function refreshEdges(activity) {
      const act = activity || state.lastA;
      const focus = state.selected || state.hover;
      edgeList.forEach((e) => {
        const src = act[e.a] || 0;
        const touches = focus && (e.a === focus || e.b === focus);
        let a = 0;
        if (state.pathways === 'all') a = 0.18 + src * 0.8;
        else if (state.pathways === 'active') a = src > 0.35 ? (src - 0.2) * 0.9 : 0;
        if (touches) a = Math.max(a, 0.55);
        if (state.pathways === 'off' && !touches) a = 0;
        e.path.style.setProperty('--a', a.toFixed(2));
        e.head.style.setProperty('--a', a.toFixed(2));
        const flowing = src > 0.35 && a > 0;
        e.path.classList.toggle('flow', flowing);
        e.path.classList.toggle('touch', !!touches);
        e.head.classList.toggle('touch', !!touches);
      });
    }

    /* ---------- public API ---------- */
    const api = {
      edges: edgeList,
      connections(id) { return connected(id).map((e) => ({ from: e.a, to: e.b, w: e.w })); },
      setLayer(mode) { svg.dataset.layer = mode; },
      setLabels(on) { svg.classList.toggle('hide-labels', !on); },
      setPathways(mode) { state.pathways = mode; refreshEdges(); },
      select(id) {
        state.selected = id;
        Object.entries(shapes).forEach(([k, n]) => n.classList.toggle('selected', k === id));
        Object.entries(labelEls).forEach(([k, n]) => n.classList.toggle('selected', k === id));
        refreshEdges();
      },
      setLesions(set) {
        state.lesions = new Set(set);
        Object.entries(shapes).forEach(([k, n]) => n.classList.toggle('lesioned', state.lesions.has(k)));
        Object.entries(labelEls).forEach(([k, n]) => n.classList.toggle('lesioned', state.lesions.has(k)));
      },
      /** ids: array of region ids to emphasise; null clears. */
      setHighlight(ids) {
        state.highlight = ids ? new Set(ids) : null;
        svg.classList.toggle('has-highlight', !!ids);
        Object.entries(shapes).forEach(([k, n]) => n.classList.toggle('hl', !!ids && ids.includes(k)));
        Object.entries(labelEls).forEach(([k, n]) => n.classList.toggle('hl', !!ids && ids.includes(k)));
      },
      /** activity: {regionId: 0..1} */
      render(activity) {
        state.lastA = activity || {};
        for (const id in shapes) {
          const a = activity ? Math.round((activity[id] || 0) * 20) / 20 : 0;
          shapes[id].style.setProperty('--a', a);
        }
        refreshEdges(activity || {});
      },
      shapeOf(id) { return shapes[id]; },
      centerOf(id) { return center(regionById[id]); }
    };
    svg.dataset.layer = 'all';
    svg.addEventListener('click', () => handlers.onBackground && handlers.onBackground());
    return api;
  }

  global.BrainView = { create, CEREBRUM };
})(window);
