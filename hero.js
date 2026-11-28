/*
 * NeuroAtlas - hero background: a living network drawn inside the brain silhouette.
 */
(function () {
  'use strict';
  const canvas = document.getElementById('hero-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = 1000, H = 650;
  const path = new Path2D(BrainView.CEREBRUM);
  const colors = ['#38d5ff', '#a98bff', '#ffb44d', '#4fe3b1', '#ff5f8a'];

  // rejection-sample points inside the silhouette
  const probe = document.createElement('canvas').getContext('2d');
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pts = [];
  while (pts.length < 150) {
    const x = 100 + rnd() * 830, y = 60 + rnd() * 450;
    if (probe.isPointInPath(path, x, y)) pts.push({ x, y, c: colors[Math.floor(rnd() * colors.length)], r: 1.2 + rnd() * 2, ph: rnd() * 6.3 });
  }
  const links = [];
  pts.forEach((a, i) => pts.forEach((b, j) => {
    if (j > i) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 78) links.push({ a, b, d }); }
  }));
  const pulses = [];

  let w = 0, h = 0, scale = 1, ox = 0, oy = 0, running = false;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // anchor the brain to the right on wide screens
    scale = Math.min((w * (w > 900 ? 0.62 : 1.05)) / W, (h * 0.95) / H);
    ox = w > 900 ? w - W * scale - w * 0.02 : (w - W * scale) / 2;
    oy = (h - H * scale) / 2;
  }

  function frame(t) {
    ctx.clearRect(0, 0, w, h);
    ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
    ctx.lineWidth = 1 / scale;
    links.forEach((l) => {
      ctx.strokeStyle = `rgba(159,178,212,${0.2 - l.d / 500})`;
      ctx.beginPath(); ctx.moveTo(l.a.x, l.a.y); ctx.lineTo(l.b.x, l.b.y); ctx.stroke();
    });
    if (!reduce && Math.random() < 0.18 && links.length) {
      const l = links[Math.floor(Math.random() * links.length)];
      pulses.push({ l, p: 0, dir: Math.random() < 0.5 });
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const q = pulses[i]; q.p += 0.025;
      if (q.p >= 1) { pulses.splice(i, 1); continue; }
      const f = q.dir ? q.p : 1 - q.p;
      const x = q.l.a.x + (q.l.b.x - q.l.a.x) * f, y = q.l.a.y + (q.l.b.y - q.l.a.y) * f;
      ctx.fillStyle = q.l.a.c; ctx.shadowColor = q.l.a.c; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.3); ctx.fill(); ctx.shadowBlur = 0;
    }
    pts.forEach((p) => {
      const tw = reduce ? 0.7 : 0.55 + 0.45 * Math.sin(t / 900 + p.ph);
      ctx.fillStyle = p.c; ctx.globalAlpha = 0.35 + tw * 0.55;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.3); ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(120,150,210,.35)'; ctx.lineWidth = 1.5 / scale; ctx.stroke(path);
    ctx.restore();
    if (running) requestAnimationFrame(frame);
  }
  resize();
  window.addEventListener('resize', () => { resize(); if (!running) frame(0); });
  new IntersectionObserver((es) => {
    const vis = es[0].isIntersecting;
    if (vis && !running) { running = true; requestAnimationFrame(frame); }
    if (!vis) running = false;
  }).observe(canvas);
  frame(0);
})();
