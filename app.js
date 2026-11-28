/*
 * NeuroAtlas - application wiring: inspector, simulation dock, lesion lab, indexes.
 */
(function () {
  'use strict';
  const D = window.NEURO_DATA;
  const M = window.NeuroModel;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const regionById = {}; D.regions.forEach((r) => (regionById[r.id] = r));
  const scenarioById = {}; D.scenarios.forEach((s) => (scenarioById[s.id] = s));
  const caseById = {}; D.cases.forEach((c) => (caseById[c.id] = c));
  const chapterByN = {}; D.chapters.forEach((c) => (chapterByN[c.n] = c));
  const sysColor = (sys) => D.systems[sys].color;
  const regionColor = (id) => sysColor(regionById[id].system);
  const TRACE_COLORS = ['#38d5ff', '#ffb44d', '#a98bff', '#ff5f8a', '#4fe3b1', '#d6f25e', '#ff8f6b'];
  const THAL = { thal_v: 'Thal · vision', thal_a: 'Thal · hearing', thal_s: 'Thal · touch', thal_m: 'Thal · motor' };
  const nodeLabel = (id) => THAL[id] || (regionById[id] ? regionById[id].short : id);
  const pct = (v) => Math.round(v * 100);

  const state = {
    selected: null, scenarioId: 'see_face', custom: null,
    lesions: new Set(), activeCase: null,
    chapter: null, system: null,
    t: 0, playing: false, speed: 0.3, result: null, base: null,
    seen: false
  };

  /* ---------------------------------------------------------------- hero stats */
  (function heroStats() {
    const n = [
      [D.chapters.length, 'chapters'],
      [D.regions.filter((r) => !r.tract).length, 'brain regions'],
      [D.scenarios.length, 'simulations'],
      [D.cases.length, 'case files']
    ];
    $('#hero-stats').innerHTML = n.map(([v, l]) => `<li><b>${v}</b><span>${l}</span></li>`).join('');
  })();

  /* ---------------------------------------------------------------- brain view */
  const tooltip = $('#tooltip');
  const stageCanvas = $('.stage-canvas');
  const view = BrainView.create($('#brain-svg'), D, {
    onSelect: (id) => selectRegion(id),
    onBackground: () => selectRegion(null),
    onHover: (id, e) => {
      if (!id) { tooltip.hidden = true; return; }
      const r = regionById[id];
      const a = currentActivity()[id];
      tooltip.innerHTML = `<b>${esc(r.name)}</b><span>${r.tract ? 'tract' : a != null ? pct(a) + '% active' : r.system}</span>`;
      tooltip.hidden = false;
      if (e && e.clientX != null) {
        const box = stageCanvas.getBoundingClientRect();
        tooltip.style.left = Math.min(box.width - 190, Math.max(8, e.clientX - box.left + 14)) + 'px';
        tooltip.style.top = Math.max(8, e.clientY - box.top - 44) + 'px';
      }
    }
  });

  /* layer / pathway / label controls */
  function bindSeg(id, fn) {
    const root = $(id);
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $$('button', root).forEach((x) => x.classList.toggle('on', x === b));
      fn(b.dataset.v);
    });
  }
  bindSeg('#seg-layer', (v) => view.setLayer(v));
  bindSeg('#seg-path', (v) => view.setPathways(v));
  $('#chk-labels').addEventListener('change', (e) => view.setLabels(e.target.checked));

  /* legend (system filter) */
  (function legend() {
    const root = $('#legend');
    root.innerHTML = Object.entries(D.systems).map(([k, s]) =>
      `<button class="legend-chip" data-sys="${k}" style="--c:${s.color}"><i></i>${s.label}</button>`).join('');
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      setSystem(state.system === b.dataset.sys ? null : b.dataset.sys);
    });
  })();
  function setSystem(sys) {
    state.system = sys; state.chapter = null;
    $$('.legend-chip').forEach((b) => b.classList.toggle('on', b.dataset.sys === sys));
    $$('.rail-btn').forEach((b) => b.classList.remove('on'));
    $('.rail-btn[data-n="all"]').classList.add('on');
    $('#rail-note').textContent = sys ? `${D.systems[sys].label} system: ${D.regions.filter((r) => r.system === sys).map((r) => r.short).join(', ')}.` : '';
    view.setHighlight(sys ? D.regions.filter((r) => r.system === sys).map((r) => r.id) : null);
  }

  /* ---------------------------------------------------------------- chapter rail */
  (function rail() {
    const root = $('#chapter-rail');
    root.innerHTML = `<button class="rail-btn on" data-n="all">All</button>` +
      D.chapters.map((c) => `<button class="rail-btn" data-n="${c.n}" title="${esc(c.title)}"><b>${c.n}</b><span>${esc(c.title.split(' ').slice(0, 2).join(' '))}</span></button>`).join('');
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      setChapter(b.dataset.n === 'all' ? null : +b.dataset.n);
    });
  })();
  function setChapter(n) {
    state.chapter = n; state.system = null;
    $$('.legend-chip').forEach((b) => b.classList.remove('on'));
    $$('.rail-btn').forEach((b) => b.classList.toggle('on', (n == null && b.dataset.n === 'all') || +b.dataset.n === n));
    const note = $('#rail-note');
    if (n == null) { note.textContent = ''; view.setHighlight(null); return; }
    const c = chapterByN[n];
    note.innerHTML = `<b>Ch. ${c.n} · ${esc(c.title)}.</b> ${esc(c.story)}` + (c.regions.length ? '' : ' <em>Methods rather than regions: see the double-dissociation logic in the Lesion lab.</em>');
    view.setHighlight(c.regions.length ? c.regions : null);
  }

  /* ---------------------------------------------------------------- inspector */
  const inspector = $('#inspector');
  function renderInspector() {
    const id = state.selected;
    if (!id) {
      const groups = {};
      D.regions.forEach((r) => (groups[r.system] = groups[r.system] || []).push(r));
      inspector.innerHTML = `
        <div class="insp-empty">
          <p class="kicker">Inspector</p>
          <h3>Select a region</h3>
          <p>Click any glowing region on the brain, or choose one below. You will see what it does, what the book says about it, and what happens when it breaks.</p>
          <div class="region-list">${Object.entries(groups).map(([sys, rs]) => `
            <div class="rl-group"><span class="rl-title" style="--c:${sysColor(sys)}"><i></i>${D.systems[sys].label}</span>
            ${rs.map((r) => `<button data-id="${r.id}">${esc(r.short)}</button>`).join('')}</div>`).join('')}
          </div>
        </div>`;
      return;
    }
    const r = regionById[id];
    const conns = view.connections(id);
    const ins = [...new Set(conns.filter((c) => c.to === id).map((c) => c.from))];
    const outs = [...new Set(conns.filter((c) => c.from === id).map((c) => c.to))];
    const lesioned = state.lesions.has(id);
    const canSim = !r.tract;
    inspector.innerHTML = `
      <div class="insp" style="--c:${regionColor(id)}">
        <div class="insp-head">
          <span class="dot"></span>
          <div><h3>${esc(r.name)}</h3><p class="meta">${esc(r.lobe)} · ${D.systems[r.system].label}</p></div>
          <button class="close" aria-label="Close inspector" data-act="close">×</button>
        </div>
        <div class="chips">${r.chapters.map((n) => `<button class="chip" data-chapter="${n}">Ch. ${n}</button>`).join('')}</div>
        ${canSim ? `<div class="meter"><span>Live activity</span><div class="bar"><i id="insp-bar"></i></div><b id="insp-val">0%</b></div>` : `<p class="meta tract-note">White-matter tract. Shown for context; not simulated as a node.</p>`}
        <section><h4>What it does</h4><p>${esc(r.summary)}</p></section>
        <section><h4>In the book</h4><p>${esc(r.book)}</p></section>
        <section><h4>When it breaks</h4><p>${esc(r.breaks)}</p></section>
        ${canSim ? `<section><h4>Connected to</h4>
          <div class="conn"><span>Receives from</span>${ins.length ? ins.map((i) => `<button class="chip small" data-id="${i}">${esc(regionById[i].short)}</button>`).join('') : '<em>external input</em>'}</div>
          <div class="conn"><span>Sends to</span>${outs.length ? outs.map((i) => `<button class="chip small" data-id="${i}">${esc(regionById[i].short)}</button>`).join('') : '<em>output</em>'}</div>
        </section>` : ''}
        <div class="actions">
          ${canSim ? `<button class="btn tiny primary" data-act="stim">⚡ Stimulate</button>
          <button class="btn tiny ${lesioned ? 'danger on' : 'ghost'}" data-act="lesion">${lesioned ? 'Restore region' : '✂ Lesion region'}</button>` : ''}
          ${id === 'cc' ? `<button class="btn tiny primary" data-act="lab-split">Open split-brain demo</button>` : ''}
        </div>
      </div>`;
  }
  inspector.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.id) return selectRegion(b.dataset.id);
    if (b.dataset.chapter) { setChapter(+b.dataset.chapter); return; }
    const act = b.dataset.act;
    if (act === 'close') selectRegion(null);
    if (act === 'stim') stimulate(state.selected);
    if (act === 'lesion') toggleLesion(state.selected);
    if (act === 'lab-split') openLab('split');
  });

  function selectRegion(id) {
    state.selected = id;
    view.select(id);
    renderInspector();
    renderFrame();
  }

  /* ---------------------------------------------------------------- scenarios */
  const sel = $('#sel-scenario');
  function buildScenarioSelect() {
    sel.innerHTML = D.scenarios.map((s) => `<option value="${s.id}">Ch. ${s.chapters.join('/')} · ${esc(s.title)}</option>`).join('') +
      (state.custom ? `<option value="custom">⚡ ${esc(state.custom.title)}</option>` : '');
    sel.value = state.scenarioId;
  }
  sel.addEventListener('change', () => { state.scenarioId = sel.value; recompute(true); });
  const currentScenario = () => (state.scenarioId === 'custom' ? state.custom : scenarioById[state.scenarioId]);

  function stimulate(regionId) {
    const nodes = D.nodes.filter((n) => n.region === regionId).map((n) => n.id);
    if (!nodes.length) return;
    const nodeRegion = {}; D.nodes.forEach((n) => (nodeRegion[n.id] = n.region));
    const targets = {};
    D.edges.forEach(([a, b, w]) => {
      if (nodeRegion[a] === regionId && nodeRegion[b] !== regionId && w > 0) targets[nodeRegion[b]] = Math.max(targets[nodeRegion[b]] || 0, w);
    });
    const top = Object.entries(targets).sort((x, y) => y[1] - x[1]).slice(0, 4).map((x) => x[0]);
    const r = regionById[regionId];
    state.custom = {
      id: 'custom', title: `Stimulate ${r.short}`, chapters: [2], duration: 800,
      story: `Direct electrical stimulation of ${r.name}, a model of Delgado's remote-control button. Watch where the activity travels, then lesion a downstream region and try again.`,
      inputs: nodes.map((n) => ({ node: n, amp: 1.3, start: 40, end: 220 })),
      watch: [regionId, ...top],
      readouts: [{ id: 'self', label: r.short + ' (stimulated)', nodes }, ...top.map((t) => ({ id: t, label: regionById[t].short, nodes: D.nodes.filter((n) => n.region === t).map((n) => n.id) }))]
    };
    state.scenarioId = 'custom';
    buildScenarioSelect();
    recompute(true);
  }

  /* ---------------------------------------------------------------- lesions & cases */
  function toggleLesion(id) {
    if (state.lesions.has(id)) state.lesions.delete(id); else state.lesions.add(id);
    state.activeCase = null;
    afterLesionChange();
  }
  function afterLesionChange() {
    view.setLesions(state.lesions);
    renderInspector();
    renderCaseChips();
    renderCasePanel();
    recompute(true);
  }
  function applyCase(id, scroll) {
    const c = caseById[id];
    state.activeCase = id;
    state.lesions = new Set(c.lesion);
    const first = c.tests[0];
    if (first) state.scenarioId = first.scenario;
    buildScenarioSelect();
    if (c.lesion[0]) { state.selected = c.lesion[0]; view.select(state.selected); }
    else { state.selected = c.lesion[0] || 'cc'; view.select(state.selected); }
    setChapter(c.chapters[0]);
    view.setLesions(state.lesions);
    renderInspector(); renderCaseChips(); renderCasePanel();
    recompute(true);
    if (scroll) $('#model').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }
  $('#btn-clear-lesions').addEventListener('click', () => { state.lesions = new Set(); state.activeCase = null; afterLesionChange(); });

  function renderCaseChips() {
    const root = $('#case-chips');
    root.innerHTML = D.cases.map((c) => `<button class="case-chip ${state.activeCase === c.id ? 'on' : ''}" data-id="${c.id}"><b>${esc(c.name)}</b><span>${esc(c.tag)}</span></button>`).join('');
  }
  $('#case-chips').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const c = caseById[b.dataset.id];
    if (c.lesion.length === 0 && c.lab) { openLab(c.lab); return; }
    applyCase(b.dataset.id);
  });

  function barRow(label, sub, healthy, lesioned) {
    return `<div class="bar-row">
      <div class="bar-label"><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>
      <div class="bar-pair">
        <div class="bar h"><i style="width:${pct(healthy)}%"></i><b>${pct(healthy)}%</b></div>
        ${lesioned != null ? `<div class="bar l"><i style="width:${pct(lesioned)}%"></i><b>${pct(lesioned)}%</b></div>` : ''}
      </div></div>`;
  }

  function renderCasePanel() {
    const root = $('#case-panel');
    if (state.activeCase) {
      const c = caseById[state.activeCase];
      const rows = M.runCase(D, c);
      root.innerHTML = `
        <div class="case-body">
          <div class="case-text">
            <h4>${esc(c.name)} <span class="tag">${esc(c.tag)}</span></h4>
            <p>${esc(c.story)}</p>
            <p class="finding"><b>What the model shows.</b> ${esc(c.finding)}</p>
            ${c.lab ? `<button class="btn tiny ghost" data-lab="${c.lab}">Open the ${c.lab === 'split' ? 'split-brain' : 'neglect'} demo →</button>` : ''}
          </div>
          <div class="case-table">
            <div class="table-head"><span>Test</span><span class="key"><i class="h"></i>healthy<i class="l"></i>lesioned</span></div>
            ${rows.map((r) => barRow(r.label, r.scenario, r.healthy, r.lesioned)).join('')}
          </div>
        </div>`;
    } else if (state.lesions.size) {
      root.innerHTML = `<p class="hint">Lesioned: <b>${[...state.lesions].map((i) => esc(regionById[i].name)).join(', ')}</b>. Choose a stimulus above and compare the readouts: healthy (blue) against lesioned (rose).</p>`;
    } else {
      root.innerHTML = `<p class="hint">Pick a patient above, or select a region and press <b>Lesion region</b>. A lesion clamps that region to zero, so you can ask the same question the book's neurologists asked: what is this part <em>for</em>?</p>`;
    }
  }
  $('#case-panel').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lab]'); if (b) openLab(b.dataset.lab);
  });

  /* ---------------------------------------------------------------- simulation */
  const scrub = $('#scrub');
  const playBtn = $('#btn-play');

  function recompute(restart) {
    const sc = currentScenario();
    state.result = M.runScenario(D, sc, [...state.lesions]);
    state.base = state.lesions.size ? M.runScenario(D, sc, []) : state.result;
    $('#scenario-story').textContent = sc.story;
    $('#time-total').textContent = sc.duration + ' ms';
    $('#readout-title').textContent = 'Readouts · ' + sc.title;
    buildChartLegend(sc);
    renderReadouts(sc);
    if (restart) {
      state.t = 0;
      if (reduceMotion) { state.t = sc.duration; state.playing = false; }
      else play();
    }
    renderFrame();
  }

  function renderReadouts(sc) {
    const lesioned = state.lesions.size > 0;
    $('#readouts').innerHTML = sc.readouts.map((r) =>
      barRow(r.label, '', state.base.readouts[r.id], lesioned ? state.result.readouts[r.id] : null)).join('');
  }

  function series(res, id) { return res.byNode[id] || res.byRegion[id]; }

  function currentActivity() {
    const out = {};
    if (!state.result) return out;
    const i = Math.min(state.result.steps - 1, Math.round(state.t / state.result.dt));
    for (const id in state.result.byRegion) out[id] = state.result.byRegion[id][i];
    out.arcuate = Math.min(out.wernicke || 0, out.broca || 0);
    return out;
  }

  /* chart */
  const chart = $('#chart');
  const cctx = chart.getContext('2d');
  function buildChartLegend(sc) {
    $('#chart-legend').innerHTML = sc.watch.map((id, i) =>
      `<span style="--c:${TRACE_COLORS[i % TRACE_COLORS.length]}"><i></i>${esc(nodeLabel(id))}${state.lesions.has((D.nodes.find((n) => n.id === id) || { region: id }).region) ? ' <em>lesioned</em>' : ''}</span>`).join('');
  }
  function drawChart() {
    const sc = currentScenario();
    if (!sc || !state.result) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = chart.clientWidth, h = chart.clientHeight;
    if (chart.width !== Math.round(w * dpr) || chart.height !== Math.round(h * dpr)) {
      chart.width = Math.round(w * dpr); chart.height = Math.round(h * dpr);
    }
    const c = cctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const L = 30, R = 8, T = 8, B = 20;
    const pw = w - L - R, ph = h - T - B;
    const X = (ms) => L + (ms / sc.duration) * pw;
    const Y = (v) => T + (1 - v) * ph;
    c.font = '10px "IBM Plex Mono", monospace';
    c.textBaseline = 'middle'; c.textAlign = 'right';
    c.strokeStyle = 'rgba(159,178,212,.14)'; c.fillStyle = 'rgba(159,178,212,.7)'; c.lineWidth = 1;
    [0, 0.5, 1].forEach((v) => { c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w - R, Y(v)); c.stroke(); c.fillText(v.toFixed(1), L - 6, Y(v)); });
    c.textAlign = 'center'; c.textBaseline = 'top';
    for (let ms = 0; ms <= sc.duration; ms += 200) { c.fillText(ms, X(ms), h - B + 6); }
    // stimulus bars
    c.fillStyle = 'rgba(255,255,255,.05)';
    sc.inputs.forEach((s) => { c.fillRect(X(s.start), T, X(Math.min(s.end, sc.duration)) - X(s.start), ph); });

    const lesioned = state.lesions.size > 0;
    const n = state.result.steps;
    const upto = Math.min(n - 1, Math.round(state.t / state.result.dt));
    sc.watch.forEach((id, k) => {
      const col = TRACE_COLORS[k % TRACE_COLORS.length];
      const draw = (arr, alpha, dash, lim) => {
        c.beginPath(); c.setLineDash(dash); c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = dash.length ? 1.4 : 2.4;
        for (let i = 0; i <= lim; i++) {
          const x = X(i * state.result.dt), y = Y(arr[i]);
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        }
        c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      };
      if (lesioned) draw(series(state.base, id), 0.4, [3, 4], n - 1);
      draw(series(state.result, id), 1, [], upto);
      const v = series(state.result, id)[upto];
      c.fillStyle = col; c.beginPath(); c.arc(X(upto * state.result.dt), Y(v), 3.4, 0, 6.3); c.fill();
    });
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(X(state.t), T); c.lineTo(X(state.t), T + ph); c.stroke();
  }
  new ResizeObserver(drawChart).observe(chart);

  /* frame render */
  function renderFrame() {
    const act = currentActivity();
    view.render(act);
    drawChart();
    const sc = currentScenario();
    $('#time-label').textContent = Math.round(state.t) + ' ms';
    scrub.value = Math.round((state.t / sc.duration) * 1000);
    playBtn.textContent = state.playing ? '❚❚' : '▶';
    if (state.selected && act[state.selected] != null) {
      const bar = $('#insp-bar'), val = $('#insp-val');
      if (bar) { bar.style.width = pct(act[state.selected]) + '%'; val.textContent = pct(act[state.selected]) + '%'; }
    }
  }

  let raf = 0, last = 0;
  function loop(ts) {
    if (!state.playing) return;
    const sc = currentScenario();
    state.t += (ts - last) * state.speed; last = ts;
    if (state.t >= sc.duration) { state.t = sc.duration; state.playing = false; }
    renderFrame();
    if (state.playing) raf = requestAnimationFrame(loop);
  }
  function play() {
    cancelAnimationFrame(raf);
    const sc = currentScenario();
    if (state.t >= sc.duration) state.t = 0;
    state.playing = true; last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function pause() { state.playing = false; cancelAnimationFrame(raf); renderFrame(); }
  playBtn.addEventListener('click', () => (state.playing ? pause() : play()));
  $('#btn-restart').addEventListener('click', () => { state.t = 0; play(); });
  scrub.addEventListener('input', () => { pause(); state.t = (scrub.value / 1000) * currentScenario().duration; renderFrame(); });
  bindSeg('#seg-speed', (v) => (state.speed = +v));

  /* autoplay when the model scrolls into view */
  new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && !state.seen) { state.seen = true; if (!reduceMotion) { state.t = 0; play(); } }
  }, { threshold: 0.25 }).observe($('.stage'));

  /* ---------------------------------------------------------------- indexes */
  (function caseGrid() {
    $('#case-grid').innerHTML = D.cases.map((c) => `
      <article class="card case-card">
        <p class="tag">${esc(c.tag)} · ${c.chapters.map((n) => 'Ch. ' + n).join(', ')}</p>
        <h3>${esc(c.name)}</h3>
        <p>${esc(c.story)}</p>
        <p class="finding">${esc(c.finding)}</p>
        <div class="card-actions">
          ${c.lesion.length ? `<button class="btn tiny primary" data-case="${c.id}">Run in model</button>` : ''}
          ${c.lab ? `<button class="btn tiny ${c.lesion.length ? 'ghost' : 'primary'}" data-lab="${c.lab}">Open demo</button>` : ''}
        </div>
      </article>`).join('');
    $('#case-grid').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.case) applyCase(b.dataset.case, true);
      if (b.dataset.lab) openLab(b.dataset.lab);
    });
  })();

  (function chapterGrid() {
    $('#chapter-grid').innerHTML = D.chapters.map((c) => `
      <article class="card chapter-card" style="--c:${sysColor(c.system)}">
        <div class="ch-top"><span class="ch-num">${String(c.n).padStart(2, '0')}</span><span class="ch-part">${esc(c.part)}</span></div>
        <h3>${esc(c.title)}</h3>
        <p class="ch-story">${esc(c.story)}</p>
        <ul>${c.ideas.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
        <p class="big"><b>Big idea.</b> ${esc(c.big)}</p>
        <div class="ch-foot">
          <div class="chips">${c.regions.map((r) => `<button class="chip small" data-region="${r}">${esc(regionById[r].short)}</button>`).join('')}</div>
          <button class="btn tiny ghost" data-ch="${c.n}">Show in model</button>
        </div>
      </article>`).join('');
    $('#chapter-grid').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ch) { setChapter(+b.dataset.ch); $('#model').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); }
      if (b.dataset.region) { $('#model').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); selectRegion(b.dataset.region); }
    });
  })();

  /* ---------------------------------------------------------------- lab hook */
  NeuroLab.init($('#lab-tabs'), $('#lab-panels'));
  function openLab(id) {
    NeuroLab.open(id);
    $('#lab').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lab]');
    if (b && !b.closest('#case-grid') && !b.closest('#case-panel')) openLab(b.dataset.lab);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.selected) selectRegion(null); });

  /* ---------------------------------------------------------------- boot */
  buildScenarioSelect();
  renderInspector();
  renderCaseChips();
  renderCasePanel();
  recompute(false);
  if (reduceMotion) { state.t = currentScenario().duration; renderFrame(); }
})();
