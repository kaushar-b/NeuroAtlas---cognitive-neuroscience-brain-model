/*
 * NeuroAtlas - network model engine.
 * Delayed firing-rate network; identical equations to python/brain_model.py.
 *
 *   tau_i dr_i/dt = -r_i + g( sum_j w_ji r_j(t - d_ji) + I_i(t) - k*mean(r) )
 */
(function (global) {
  'use strict';

  const DT = 2.0;            // ms per step
  const SLOPE = 7.0;
  const THETA = 0.5;
  const GLOBAL_INHIB = 0.5;  // shared inhibitory pool
  const sig = (x) => 1 / (1 + Math.exp(-x));
  const BASE = sig(-SLOPE * THETA);
  const g = (x) => Math.max(0, (sig(SLOPE * (x - THETA)) - BASE) / (1 - BASE));

  /**
   * @param {object} data    NEURO_DATA
   * @param {Array}  inputs  [{node, amp, start, end}]
   * @param {Set|Array} lesions region ids or node ids to silence
   * @param {number} duration ms
   */
  function simulate(data, inputs, lesions, duration) {
    const nodes = data.nodes;
    const N = nodes.length;
    const idx = {};
    nodes.forEach((n, i) => (idx[n.id] = i));
    const lesionSet = new Set(lesions || []);
    const dead = nodes.map((n) => lesionSet.has(n.id) || lesionSet.has(n.region));

    const incoming = nodes.map(() => []);
    data.edges.forEach(([src, dst, w, d]) => {
      incoming[idx[dst]].push([idx[src], w, Math.max(1, Math.round(d / DT))]);
    });

    const steps = Math.floor(duration / DT) + 1;
    const rates = [];
    for (let t = 0; t < steps; t++) rates.push(new Float32Array(N));

    for (let t = 1; t < steps; t++) {
      const now = t * DT;
      const prev = rates[t - 1];
      const cur = rates[t];
      let sum = 0;
      for (let i = 0; i < N; i++) sum += prev[i];
      const pool = (GLOBAL_INHIB * sum) / N;
      for (let i = 0; i < N; i++) {
        if (dead[i]) continue;
        let drive = -pool;
        for (const s of inputs) {
          if (s.node === nodes[i].id && now >= s.start && now < s.end) drive += s.amp;
        }
        for (const [src, w, d] of incoming[i]) {
          const tt = t - d;
          if (tt >= 0) drive += w * rates[tt][src];
        }
        cur[i] = prev[i] + (DT / nodes[i].tau) * (g(drive) - prev[i]);
      }
    }

    const byNode = {};
    nodes.forEach((n, i) => {
      byNode[n.id] = Float32Array.from(rates, (r) => r[i]);
    });
    // per-region activity = max over member nodes
    const byRegion = {};
    nodes.forEach((n) => {
      const arr = byNode[n.id];
      if (!byRegion[n.region]) byRegion[n.region] = Float32Array.from(arr);
      else for (let t = 0; t < steps; t++) byRegion[n.region][t] = Math.max(byRegion[n.region][t], arr[t]);
    });
    return { steps, dt: DT, duration, byNode, byRegion, lesions: [...lesionSet] };
  }

  function readout(result, spec) {
    let best = 0;
    for (let t = 0; t < result.steps; t++) {
      let m = 0;
      spec.nodes.forEach((n) => (m += result.byNode[n][t]));
      best = Math.max(best, m / spec.nodes.length);
    }
    return best;
  }

  function runScenario(data, scenario, lesions) {
    const res = simulate(data, scenario.inputs, lesions, scenario.duration);
    res.readouts = {};
    scenario.readouts.forEach((r) => (res.readouts[r.id] = readout(res, r)));
    return res;
  }

  /** Healthy vs lesioned peaks for every test in a case file. */
  function runCase(data, caseFile) {
    return caseFile.tests.map((test) => {
      const sc = data.scenarios.find((s) => s.id === test.scenario);
      const spec = sc.readouts.find((r) => r.id === test.readout);
      return {
        scenario: sc.title,
        label: spec.label,
        healthy: runScenario(data, sc, []).readouts[test.readout],
        lesioned: runScenario(data, sc, caseFile.lesion).readouts[test.readout]
      };
    });
  }

  global.NeuroModel = { simulate, runScenario, runCase, readout, DT };
})(window);
