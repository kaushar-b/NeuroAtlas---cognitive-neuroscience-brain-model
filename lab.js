/*
 * NeuroAtlas - computational labs
 *   1. Hodgkin-Huxley neuron (action potential)           Ch. 2
 *   2. Hebbian synapse (cells that fire together...)      Ch. 1 / 2 / 9
 *   3. Split-brain & the interpreter                      Ch. 4
 *   4. Neglect: line bisection & clock drawing            Ch. 7
 */
(function (global) {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fit(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { c, w, h };
  }

  /* =============================================================== 1. Hodgkin-Huxley */
  function neuronLab(root) {
    root.innerHTML = `
      <div class="lab-layout">
        <div class="lab-main">
          <canvas class="scope" id="hh-scope" role="img" aria-label="Membrane voltage over time"></canvas>
          <div class="scope-legend">
            <span style="--c:#38d5ff"><i></i>Membrane voltage (mV)</span>
            <span style="--c:#ffb44d"><i></i>Na⁺ activation (m)</span>
            <span style="--c:#a98bff"><i></i>Na⁺ inactivation (h)</span>
            <span style="--c:#ff5f8a"><i></i>K⁺ activation (n)</span>
          </div>
        </div>
        <div class="lab-side">
          <h3>Action potential</h3>
          <p class="lab-text">At rest the inside of a neuron sits near −65 mV, like a loaded spring. Enough input opens sodium gates, sodium rushes in and the voltage spikes. Then potassium gates open, potassium rushes out and the cell resets. The whole spike takes about a thousandth of a second. This is the Hodgkin-Huxley model of the squid axon, integrated live.</p>
          <label class="slider"><span>Injected current <b id="hh-i-val">10</b> µA/cm²</span><input type="range" id="hh-i" min="0" max="30" step="0.5" value="10"></label>
          <label class="slider"><span>Time scale <b id="hh-s-val">0.4</b> ms / frame</span><input type="range" id="hh-s" min="0.1" max="2" step="0.1" value="0.4"></label>
          <div class="lab-buttons">
            <button class="btn tiny primary" id="hh-zap">⚡ Zap (2 ms pulse)</button>
          </div>
          <label class="toggle"><input type="checkbox" id="hh-na"><span>Block sodium channels (TTX)</span></label>
          <label class="toggle"><input type="checkbox" id="hh-k"><span>Block potassium channels (TEA)</span></label>
          <dl class="stat-list">
            <div><dt>Spikes in window</dt><dd id="hh-count">0</dd></div>
            <div><dt>Firing rate</dt><dd id="hh-rate">0 Hz</dd></div>
            <div><dt>Voltage now</dt><dd id="hh-v">-65 mV</dd></div>
          </dl>
        </div>
      </div>`;

    const cv = $('#hh-scope', root);
    let V = -65, m = 0.0529, h = 0.5961, n = 0.3177;
    const DT = 0.02, SAMPLE_EVERY = 5, WINDOW_MS = 60, MAXS = WINDOW_MS / (DT * SAMPLE_EVERY);
    const buf = []; // {v,m,h,n}
    let pulse = 0, spikes = [], tNow = 0, prevV = V, running = false;
    const vtrap = (x, y) => (Math.abs(x / y) < 1e-6 ? y * (1 - x / y / 2) : x / (1 - Math.exp(-x / y)));

    function step(I, gNa, gK) {
      const am = 0.1 * vtrap(V + 40, 10), bm = 4 * Math.exp(-(V + 65) / 18);
      const ah = 0.07 * Math.exp(-(V + 65) / 20), bh = 1 / (1 + Math.exp(-(V + 35) / 10));
      const an = 0.01 * vtrap(V + 55, 10), bn = 0.125 * Math.exp(-(V + 65) / 80);
      m += DT * (am * (1 - m) - bm * m);
      h += DT * (ah * (1 - h) - bh * h);
      n += DT * (an * (1 - n) - bn * n);
      const INa = gNa * m * m * m * h * (V - 50);
      const IK = gK * n * n * n * n * (V + 77);
      const IL = 0.3 * (V + 54.387);
      V += DT * (I - INa - IK - IL);
    }

    function advance(ms) {
      const I0 = +$('#hh-i', root).value;
      const gNa = $('#hh-na', root).checked ? 0 : 120;
      const gK = $('#hh-k', root).checked ? 0 : 36;
      const steps = Math.round(ms / DT);
      for (let s = 0; s < steps; s++) {
        const I = I0 + (pulse > 0 ? 25 : 0);
        if (pulse > 0) pulse -= DT;
        step(I, gNa, gK);
        tNow += DT;
        if (prevV < 0 && V >= 0) spikes.push(tNow);
        prevV = V;
        if (s % SAMPLE_EVERY === 0) { buf.push({ v: V, m, h, n }); if (buf.length > MAXS) buf.shift(); }
      }
      spikes = spikes.filter((t) => t > tNow - WINDOW_MS);
    }

    function draw() {
      const { c, w, h: H } = fit(cv);
      c.clearRect(0, 0, w, H);
      const L = 44, R = 12, T = 12, B = 22;
      const split = H * 0.64;
      const pw = w - L - R;
      const Yv = (v) => T + (1 - (v + 90) / 150) * (split - T - 6);
      const Yg = (g) => split + 14 + (1 - g) * (H - B - split - 14);
      c.font = '10px "IBM Plex Mono", monospace'; c.textAlign = 'right'; c.textBaseline = 'middle';
      c.strokeStyle = 'rgba(159,178,212,.14)'; c.fillStyle = 'rgba(159,178,212,.7)';
      [-80, -65, -40, 0, 40].forEach((v) => {
        c.beginPath(); c.moveTo(L, Yv(v)); c.lineTo(w - R, Yv(v)); c.stroke(); c.fillText(v, L - 6, Yv(v));
      });
      [0, 0.5, 1].forEach((g) => { c.beginPath(); c.moveTo(L, Yg(g)); c.lineTo(w - R, Yg(g)); c.stroke(); c.fillText(g.toFixed(1), L - 6, Yg(g)); });
      c.fillStyle = 'rgba(159,178,212,.5)'; c.textAlign = 'left';
      c.fillText('mV', 6, T + 4); c.fillText('gates', 6, split + 8);
      // annotate rest
      const line = (key, col, mapper, wd) => {
        c.beginPath(); c.strokeStyle = col; c.lineWidth = wd; c.lineJoin = 'round';
        buf.forEach((p, i) => {
          const x = L + (i / (MAXS - 1)) * pw, y = mapper(p[key]);
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        });
        c.stroke();
      };
      line('m', '#ffb44d', Yg, 1.6); line('h', '#a98bff', Yg, 1.6); line('n', '#ff5f8a', Yg, 1.6);
      line('v', '#38d5ff', Yv, 2.4);
      if (!buf.length) return;
      // glow on the leading edge
      const last = buf[buf.length - 1];
      c.fillStyle = '#38d5ff'; c.beginPath(); c.arc(L + pw, Yv(last.v), 4, 0, 6.3); c.fill();
      if (last.v > 0) {
        c.fillStyle = 'rgba(255,180,77,.95)'; c.textAlign = 'right';
        c.fillText('Na⁺ rushes in', L + pw - 10, Yv(last.v) - 12);
      } else if (last.v < -72) {
        c.fillStyle = 'rgba(255,95,138,.95)'; c.textAlign = 'right';
        c.fillText('K⁺ has rushed out', L + pw - 10, Yv(last.v) + 14);
      }
    }

    function stats() {
      $('#hh-count', root).textContent = spikes.length;
      $('#hh-rate', root).textContent = Math.round(spikes.length / (WINDOW_MS / 1000)) + ' Hz';
      $('#hh-v', root).textContent = V.toFixed(0) + ' mV';
    }

    // warm up
    advance(WINDOW_MS);
    function frame() {
      if (!running) return;
      advance(+$('#hh-s', root).value);
      draw(); stats();
      requestAnimationFrame(frame);
    }
    $('#hh-i', root).addEventListener('input', (e) => ($('#hh-i-val', root).textContent = e.target.value));
    $('#hh-s', root).addEventListener('input', (e) => ($('#hh-s-val', root).textContent = e.target.value));
    $('#hh-zap', root).addEventListener('click', () => (pulse = 2));
    // only run while visible
    new IntersectionObserver((es) => {
      const vis = es[0].isIntersecting;
      if (vis && !running && !reduceMotion) { running = true; requestAnimationFrame(frame); }
      if (!vis) running = false;
      if (reduceMotion) { draw(); stats(); }
    }).observe(cv);
    new ResizeObserver(draw).observe(cv);
    return { activate() { draw(); } };
  }

  /* =============================================================== 2. Hebbian synapse */
  function hebbLab(root) {
    const N = 6, ETA = 0.2, THETA = 0.5, W0 = 0.1;
    root.innerHTML = `
      <div class="lab-layout">
        <div class="lab-main">
          <svg class="hebb-svg" viewBox="0 0 560 330" role="group" aria-label="Six input neurons connected to one output neuron"></svg>
          <p class="hebb-log" id="hebb-log" aria-live="polite"></p>
        </div>
        <div class="lab-side">
          <h3>Cells that fire together wire together</h3>
          <p class="lab-text">Donald Hebb proposed in 1949 that when two neurons fire together, their connection strengthens, still the best one-line account of learning. Its cellular version is long-term potentiation. Here a synapse is strengthened only when its input is active <em>and</em> the output neuron fires.</p>
          <ol class="lab-steps">
            <li>Click inputs to choose which ones fire (1, 2 and 3 are on).</li>
            <li>Press <b>Train</b> a few times. A "teacher" makes the output fire at the same moment.</li>
            <li>Switch off inputs 2 and 3, then press <b>Test</b>. Input 1 alone can now fire the output.</li>
          </ol>
          <div class="lab-buttons">
            <button class="btn tiny primary" id="hebb-train">Train (pair with output)</button>
            <button class="btn tiny ghost" id="hebb-test">Test (inputs only)</button>
            <button class="btn tiny ghost" id="hebb-reset">Reset</button>
          </div>
          <dl class="stat-list"><div><dt>Trials</dt><dd id="hebb-trials">0</dd></div><div><dt>Firing threshold</dt><dd>${THETA}</dd></div></dl>
        </div>
      </div>`;
    const svg = $('.hebb-svg', root);
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); (p || svg).appendChild(e); return e; };
    const w = new Array(N).fill(W0);
    const on = [true, true, true, false, false, false];
    let trials = 0;
    const ys = Array.from({ length: N }, (_, i) => 36 + i * 52);
    const out = { x: 430, y: 165 };
    const lines = [], dots = [], bars = [], txt = [];
    ys.forEach((y, i) => {
      lines.push(mk('line', { x1: 96, y1: y, x2: out.x - 36, y2: out.y, class: 'syn' }));
    });
    ys.forEach((y, i) => {
      const g = mk('g', { class: 'in-neuron', tabindex: 0, role: 'button', 'aria-label': `Input ${i + 1}` });
      mk('circle', { cx: 70, cy: y, r: 22 }, g);
      const t = mk('text', { x: 70, y: y + 1, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, g); t.textContent = i + 1;
      g.addEventListener('click', () => { on[i] = !on[i]; paint(); });
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on[i] = !on[i]; paint(); } });
      dots.push(g);
      bars.push(mk('rect', { x: 124, y: y + 12, width: 0, height: 4, rx: 2, class: 'wbar' }));
    });
    const outG = mk('g', { class: 'out-neuron' });
    mk('circle', { cx: out.x, cy: out.y, r: 36 }, outG);
    const ot = mk('text', { x: out.x, y: out.y + 1, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, outG); ot.textContent = 'Output';
    const bt = mk('text', { x: 22, y: 322, class: 'hebb-note' }); bt.textContent = 'Line thickness = synaptic strength (w). Bars show w from 0 to 1.';

    function paint(fired) {
      lines.forEach((l, i) => {
        l.setAttribute('stroke-width', (1 + w[i] * 9).toFixed(1));
        l.style.opacity = (0.25 + w[i] * 0.75).toFixed(2);
        l.classList.toggle('live', !!fired !== false && on[i] && fired !== undefined);
      });
      bars.forEach((b, i) => b.setAttribute('width', (w[i] * 90).toFixed(1)));
      dots.forEach((d, i) => d.classList.toggle('on', on[i]));
      outG.classList.toggle('fire', !!fired);
      $('#hebb-trials', root).textContent = trials;
    }
    function drive() { return w.reduce((s, wi, i) => s + (on[i] ? wi : 0), 0); }
    function log(t) { $('#hebb-log', root).textContent = t; }
    $('#hebb-train', root).addEventListener('click', () => {
      if (!on.some(Boolean)) return log('Switch on at least one input first.');
      trials++;
      on.forEach((a, i) => { if (a) w[i] += ETA * (1 - w[i]); });
      paint(true); log('Teacher fires the output. Active synapses strengthen (LTP).');
      setTimeout(() => paint(), 600);
    });
    $('#hebb-test', root).addEventListener('click', () => {
      if (!on.some(Boolean)) return log('Switch on at least one input first.');
      const d = drive();
      const fires = d >= THETA;
      paint(fires);
      log(fires ? `Summed input ${d.toFixed(2)} ≥ ${THETA}: the output fires on its own. The connection was learned.` : `Summed input ${d.toFixed(2)} < ${THETA}: the output stays silent. These synapses are still too weak.`);
      setTimeout(() => paint(), 900);
    });
    $('#hebb-reset', root).addEventListener('click', () => { w.fill(W0); trials = 0; paint(); log(''); });
    paint();
    return { activate() {} };
  }

  /* =============================================================== 3. Split brain */
  function splitLab(root) {
    root.innerHTML = `
      <div class="lab-layout">
        <div class="lab-main">
          <svg class="split-svg" id="split-svg" viewBox="0 0 560 330" role="img" aria-label="Diagram of visual fields crossing to opposite hemispheres"></svg>
          <div class="split-out" id="split-out"></div>
        </div>
        <div class="lab-side">
          <h3>Showing things to half a brain</h3>
          <p class="lab-text">Each visual field projects to the <em>opposite</em> hemisphere. Normally the corpus callosum lets the halves share notes. After it is cut, each hemisphere is on its own, and only the left one can talk.</p>
          <div class="seg" id="split-cc"><span class="seg-label">Corpus callosum</span><button data-v="intact" class="on">Intact</button><button data-v="cut">Cut</button></div>
          <div class="seg" id="split-exp"><span class="seg-label">Experiment</span><button data-v="word" class="on">Flash a word</button><button data-v="interp">Interpreter</button></div>
          <div class="lab-buttons" id="split-actions"></div>
          <p class="lab-text small" id="split-explain"></p>
        </div>
      </div>`;
    const svg = $('#split-svg', root);
    svg.innerHTML = `
      <defs><marker id="arr" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" fill="currentColor"/></marker></defs>
      <rect class="field" id="f-left"  x="30"  y="14" width="200" height="74" rx="10"/>
      <rect class="field" id="f-right" x="330" y="14" width="200" height="74" rx="10"/>
      <text class="cap" x="130" y="30" text-anchor="middle">LEFT visual field</text>
      <text class="cap" x="430" y="30" text-anchor="middle">RIGHT visual field</text>
      <text class="fix" x="280" y="58" text-anchor="middle" dominant-baseline="middle">+</text>
      <text class="stim" id="s-left"  x="130" y="62" text-anchor="middle"></text>
      <text class="stim" id="s-right" x="430" y="62" text-anchor="middle"></text>
      <path class="route" id="r-left"  d="M130 92 C130 130 380 110 400 150"/>
      <path class="route" id="r-right" d="M430 92 C430 130 180 110 160 150"/>
      <g id="hemi-l"><ellipse class="hemi" cx="165" cy="215" rx="115" ry="60"/><text class="cap" x="165" y="205" text-anchor="middle">LEFT hemisphere</text><text class="sub" x="165" y="224" text-anchor="middle">speech · interpreter</text></g>
      <g id="hemi-r"><ellipse class="hemi" cx="395" cy="215" rx="115" ry="60"/><text class="cap" x="395" y="205" text-anchor="middle">RIGHT hemisphere</text><text class="sub" x="395" y="224" text-anchor="middle">space · faces · no speech</text></g>
      <g id="cc"><line class="cc-line" x1="250" y1="215" x2="310" y2="215"/><text class="sub" x="280" y="284" text-anchor="middle" id="cc-label">corpus callosum</text></g>
      <text class="sub" x="165" y="300" text-anchor="middle">controls RIGHT hand</text>
      <text class="sub" x="395" y="300" text-anchor="middle">controls LEFT hand</text>`;

    let cc = 'intact', exp = 'word', field = null;
    const out = $('#split-out', root);
    const set = (id, v) => ($('#' + id, root).textContent = v);

    function actions() {
      const a = $('#split-actions', root);
      if (exp === 'word') {
        a.innerHTML = `<button class="btn tiny primary" data-f="left">Flash “KEY” to LEFT field</button><button class="btn tiny primary" data-f="right">Flash “KEY” to RIGHT field</button>`;
        $('#split-explain', root).textContent = 'The patient stares at the dot. A word is flashed too briefly for the eyes to move. Then we ask what was seen, and let each hand feel for the object under a curtain.';
      } else {
        a.innerHTML = `<button class="btn tiny primary" data-f="both">Show chicken claw (right) + snow scene (left)</button>`;
        $('#split-explain', root).textContent = 'The left hemisphere sees a chicken claw, the right sees a snowy scene. Each hand then picks a matching picture. Finally we ask the speaking hemisphere: why did you pick those?';
      }
    }
    function reset() {
      set('s-left', ''); set('s-right', '');
      $('#f-left', root).classList.remove('lit'); $('#f-right', root).classList.remove('lit');
      $('#r-left', root).classList.remove('lit'); $('#r-right', root).classList.remove('lit');
      $('#hemi-l', root).classList.remove('lit'); $('#hemi-r', root).classList.remove('lit');
      out.innerHTML = `<p class="hint">Choose a stimulus to see what each half of the brain does with it.</p>`;
    }
    function paintCC() {
      $('#cc', root).classList.toggle('cut', cc === 'cut');
      set('cc-label', cc === 'cut' ? '✂ corpus callosum cut' : 'corpus callosum intact');
    }
    function card(title, text, cls) { return `<div class="out-card ${cls || ''}"><span>${title}</span><b>${text}</b></div>`; }

    function run(f) {
      reset();
      const L = f === 'left' || f === 'both', R = f === 'right' || f === 'both';
      if (exp === 'word') {
        set(f === 'left' ? 's-left' : 's-right', 'KEY');
      } else { set('s-left', '❄ snow scene'); set('s-right', '🐔 chicken claw'); }
      $('#f-left', root).classList.toggle('lit', L); $('#f-right', root).classList.toggle('lit', R);
      $('#r-left', root).classList.toggle('lit', L); $('#r-right', root).classList.toggle('lit', R);
      $('#hemi-r', root).classList.toggle('lit', L);   // left field -> right hemisphere
      $('#hemi-l', root).classList.toggle('lit', R);   // right field -> left hemisphere
      if (exp === 'word') {
        if (cc === 'intact') {
          out.innerHTML = card('Says', '“I saw the word KEY.”') + card('Left hand', 'picks the key ✓', 'ok') + card('Right hand', 'picks the key ✓', 'ok');
        } else if (f === 'right') {
          out.innerHTML = card('Says', '“I saw the word KEY.”') + card('Right hand', 'picks the key ✓', 'ok') + card('Left hand', 'fumbles, no idea ✗', 'bad');
        } else {
          out.innerHTML = card('Says', '“I saw nothing.”', 'bad') + card('Left hand', 'picks the key ✓', 'ok') + card('Right hand', 'fumbles, no idea ✗', 'bad') +
            `<p class="note">The right hemisphere knew. It just could not say.</p>`;
        }
      } else if (cc === 'intact') {
        out.innerHTML = card('Right hand', 'points to the chicken') + card('Left hand', 'points to the snow shovel') + card('Says', '“The claw goes with the chicken, and the shovel goes with the snow.”', 'ok');
      } else {
        out.innerHTML = card('Right hand', 'points to the chicken') + card('Left hand', 'points to the snow shovel') +
          card('Says (why the shovel?)', '“The claw goes with the chicken, and you need a shovel to clean out the chicken shed.”', 'interp') +
          `<p class="note"><b>The interpreter.</b> The talking left hemisphere never saw the snow, so instead of saying “I don't know” it invented a plausible story.</p>`;
      }
    }

    $('#split-cc', root).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', e.currentTarget).forEach((x) => x.classList.toggle('on', x === b)); cc = b.dataset.v; paintCC(); reset(); });
    $('#split-exp', root).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', e.currentTarget).forEach((x) => x.classList.toggle('on', x === b)); exp = b.dataset.v; actions(); reset(); });
    $('#split-actions', root).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) run(b.dataset.f); });
    actions(); paintCC(); reset();
    return { activate() {} };
  }

  /* =============================================================== 4. Neglect */
  function neglectLab(root) {
    root.innerHTML = `
      <div class="lab-layout">
        <div class="lab-main"><canvas class="scope tall" id="ng-canvas" role="img" aria-label="Line bisection and clock drawing of a patient with neglect"></canvas></div>
        <div class="lab-side">
          <h3>Neglect: half the world vanishes</h3>
          <p class="lab-text">After damage to the right parietal lobe, patients can ignore the left side of space. Asked to mark the middle of a line they cut it far to the right; asked to copy a clock they draw only the right half, with all the numbers crammed in. The left side is not blind. It is simply not attended to.</p>
          <label class="slider"><span>Right parietal damage <b id="ng-val">60</b>%</span><input type="range" id="ng-d" min="0" max="100" value="60"></label>
          <dl class="stat-list">
            <div><dt>Line mark vs true centre</dt><dd id="ng-off">+0%</dd></div>
            <div><dt>Left-half clock drawn</dt><dd id="ng-clock">100%</dd></div>
          </dl>
          <p class="lab-text small">A schematic of the book's description, not a clinical simulation. The Milan cathedral square study shows neglect even in imagination.</p>
        </div>
      </div>`;
    const cv = $('#ng-canvas', root);
    function draw() {
      const d = +$('#ng-d', root).value / 100;
      $('#ng-val', root).textContent = Math.round(d * 100);
      const { c, w, h } = fit(cv);
      if (w < 200 || h < 150) return;
      c.clearRect(0, 0, w, h);
      const half = w / 2;
      // titles
      c.font = '11px "IBM Plex Mono", monospace'; c.fillStyle = 'rgba(159,178,212,.7)'; c.textAlign = 'center';
      c.fillText('LINE BISECTION: “mark the middle”', half / 2, 22);
      c.fillText('CLOCK COPY: “draw a clock”', half + half / 2, 22);
      // line bisection
      const x0 = 34, x1 = half - 34, y = h / 2 + 10, len = x1 - x0, mid = x0 + len / 2;
      const grad = c.createLinearGradient(x0, 0, x1, 0);
      grad.addColorStop(0, `rgba(232,238,252,${1 - d * 0.75})`); grad.addColorStop(0.5, 'rgba(232,238,252,.95)'); grad.addColorStop(1, 'rgba(232,238,252,.95)');
      c.strokeStyle = grad; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
      c.setLineDash([3, 4]); c.strokeStyle = 'rgba(56,213,255,.8)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(mid, y - 30); c.lineTo(mid, y + 30); c.stroke(); c.setLineDash([]);
      const mark = mid + d * 0.38 * len;
      c.strokeStyle = '#ff5f8a'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(mark, y - 22); c.lineTo(mark, y + 22); c.stroke();
      c.fillStyle = 'rgba(56,213,255,.9)'; c.textAlign = 'center'; c.fillText('true centre', mid, y + 48);
      c.fillStyle = '#ff5f8a'; c.fillText('patient’s mark', Math.min(mark, x1 - 40), y - 36);
      c.fillStyle = 'rgba(159,178,212,.6)'; c.textAlign = 'left'; c.fillText('LEFT', x0, y + 74); c.textAlign = 'right'; c.fillText('RIGHT', x1, y + 74);
      $('#ng-off', root).textContent = (mark >= mid ? '+' : '') + Math.round(((mark - mid) / len) * 100) + '%';
      // clock
      const cx = half + half / 2, cy = h / 2 + 12, R = Math.min(half / 2 - 40, h / 2 - 50);
      c.lineWidth = 3; c.lineCap = 'round';
      for (let seg = 0; seg < 48; seg++) {
        const a0 = (seg / 48) * Math.PI * 2 - Math.PI / 2, a1 = ((seg + 1.2) / 48) * Math.PI * 2 - Math.PI / 2;
        const midA = (a0 + a1) / 2;
        const isLeft = Math.cos(midA) < -0.0001;
        c.strokeStyle = `rgba(232,238,252,${isLeft ? Math.max(0, 1 - d * 1.15) : 0.95})`;
        c.beginPath(); c.arc(cx, cy, R, a0, a1); c.stroke();
      }
      c.font = '600 13px "Inter Tight", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 1; i <= 12; i++) {
        const th = (i / 12) * Math.PI * 2;
        const sx = Math.sin(th), sy = -Math.cos(th);
        const x = cx + (R - 16) * sx, y2 = cy + (R - 16) * sy;
        const squeezed = cx + (R - 16) * (0.5 + 0.5 * sx);
        const xx = x + d * (squeezed - x);
        c.fillStyle = '#ffb44d'; c.fillText(i, xx, y2);
      }
      c.textBaseline = 'alphabetic';
      $('#ng-clock', root).textContent = Math.round(Math.max(0, 1 - d * 1.15) * 100) + '%';
    }
    $('#ng-d', root).addEventListener('input', draw);
    new ResizeObserver(draw).observe(cv);
    return { activate() { draw(); } };
  }

  /* =============================================================== tab host */
  const LABS = [
    { id: 'neuron', title: 'Action potential', chapter: 'Ch. 2', build: neuronLab },
    { id: 'hebb', title: 'Hebbian synapse', chapter: 'Ch. 1 · 9', build: hebbLab },
    { id: 'split', title: 'Split brain', chapter: 'Ch. 4', build: splitLab },
    { id: 'neglect', title: 'Neglect', chapter: 'Ch. 7', build: neglectLab }
  ];
  const instances = {};
  let tabsEl, panelsEl;

  function init(tabs, panels) {
    tabsEl = tabs; panelsEl = panels;
    tabs.innerHTML = LABS.map((l, i) => `<button role="tab" data-id="${l.id}" aria-selected="${i === 0}" class="${i === 0 ? 'on' : ''}"><b>${l.title}</b><span>${l.chapter}</span></button>`).join('');
    panels.innerHTML = LABS.map((l, i) => `<div class="lab-panel" role="tabpanel" id="lab-${l.id}" ${i ? 'hidden' : ''}></div>`).join('');
    LABS.forEach((l) => (instances[l.id] = l.build($('#lab-' + l.id, panels))));
    tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(b.dataset.id); });
  }
  function open(id) {
    $$('button', tabsEl).forEach((b) => { const on = b.dataset.id === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    LABS.forEach((l) => { $('#lab-' + l.id, panelsEl).hidden = l.id !== id; });
    requestAnimationFrame(() => instances[id] && instances[id].activate());
  }

  global.NeuroLab = { init, open };
})(window);
