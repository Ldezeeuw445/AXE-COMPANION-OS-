/**
 * Parts the hero's fog where the pointer goes and shows what is underneath:
 * real pieces of the app, on the page's own dark. Behind the pointer the fog
 * closes again. On touch screens, where nothing hovers, a slow wandering point
 * does the same now and then, so phones see it too.
 *
 * Framework-free on purpose: the Trading OS landing (plain DOM) and the
 * Companion landing (React) both use this file.
 *
 *   const reveal = createFogReveal(canvas, hostElement, buildScene)
 *   reveal.rebuild()   // after a layout change
 *   reveal.destroy()
 *
 * `buildScene(width, height, dpr)` returns a canvas of that size holding what
 * the fog hides. Transparent pixels in it simply show the fog through.
 * Returns null when reduced motion is asked for: then there is no reveal.
 */

/** A smoky brush: overlapping soft blots, so a hole's edge frays like smoke. */
function makeBrush(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  if (!x) return c;
  const blot = (cx, cy, r, a) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  };
  const h = size / 2;
  blot(h, h, h * 0.92, 0.85);
  for (let i = 0; i < 14; i++) {
    const ang = Math.random() * Math.PI * 2, d = h * (0.25 + Math.random() * 0.45);
    blot(h + Math.cos(ang) * d, h + Math.sin(ang) * d, h * (0.18 + Math.random() * 0.3), 0.35 + Math.random() * 0.4);
  }
  return c;
}

export function createFogReveal(cv, host, buildScene) {
  if (!cv || !host || typeof window === 'undefined') return null;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;

  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const mask = document.createElement('canvas'), mctx = mask.getContext('2d');
  const brushes = [makeBrush(128), makeBrush(128), makeBrush(128)];
  const puffs = [];
  let scene = null, W = 0, H = 0, dpr = 1, alive = true, running = false, seen = true;
  let last = null, lastMove = 0, lt = 0, id = 0, wander = 0, rt = 0;

  const rebuild = async () => {
    const r = host.getBoundingClientRect();
    dpr = Math.min(1.5, devicePixelRatio || 1) * (r.width < 768 ? 0.75 : 1);
    const s = await buildScene(r.width, r.height, dpr);
    if (!alive || !s) return;
    scene = s;
    W = cv.width = mask.width = s.width;
    H = cv.height = mask.height = s.height;
  };

  const puffAt = (x, y, big) => {
    const s = (big ? 220 : 110 + Math.random() * 90) * dpr;
    puffs.push({ x, y, s, b: brushes[(Math.random() * brushes.length) | 0], age: 0, life: big ? 1600 : 900, rot: Math.random() * 6.28 });
  };

  const tick = (t) => {
    if (!alive) return;
    if (!running || !seen || document.hidden) {
      id = 0;
      return;
    }
    const dt = Math.min(48, t - (lt || t));
    lt = t;
    // the fog closes again: a little of every hole fades each frame
    mctx.globalCompositeOperation = 'destination-out';
    mctx.fillStyle = `rgba(0,0,0,${Math.max(0.02, 1 - Math.exp((-1.6 * dt) / 1000))})`;
    mctx.fillRect(0, 0, W, H);
    mctx.globalCompositeOperation = 'source-over';
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.age += dt;
      if (p.age > p.life) {
        puffs.splice(i, 1);
        continue;
      }
      const k = p.age / p.life, s = p.s * (0.7 + 0.6 * k);
      p.y -= 0.02 * dt * dpr; // smoke drifts up as it parts
      mctx.save();
      mctx.globalAlpha = 0.22 * (1 - k);
      mctx.translate(p.x, p.y);
      mctx.rotate(p.rot + k * 0.6);
      mctx.drawImage(p.b, -s / 2, -s / 2, s, s);
      mctx.restore();
    }
    // touch screens: a slow point wanders and parts the fog by itself
    if (!fine) {
      wander += dt;
      if (wander > 140) {
        wander = 0;
        const u = t / 9000;
        puffAt(W * (0.5 + 0.38 * Math.sin(u * 1.3)), H * (0.42 + 0.22 * Math.sin(u * 2.1 + 1)), true);
      }
    }
    ctx.clearRect(0, 0, W, H);
    if (scene) {
      ctx.drawImage(scene, 0, 0);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    }
    // nothing open and nothing moving: rest until the next move
    if (fine && !puffs.length && t - lastMove > 3500) {
      mctx.clearRect(0, 0, W, H);
      ctx.clearRect(0, 0, W, H);
      running = false;
      id = 0;
      return;
    }
    id = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!running) {
      running = true;
      lt = 0;
    }
    if (!id && seen && !document.hidden) id = requestAnimationFrame(tick);
  };

  const onMove = (e) => {
    if (!scene) return;
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * dpr, y = (e.clientY - r.top) * dpr;
    if (last) {
      const dx = x - last.x, dy = y - last.y, n = Math.min(12, Math.ceil(Math.hypot(dx, dy) / (18 * dpr)));
      for (let i = 1; i <= n; i++) puffAt(last.x + (dx * i) / n, last.y + (dy * i) / n, false);
    } else puffAt(x, y, false);
    last = { x, y };
    lastMove = performance.now();
    wake();
  };
  const onLeave = () => {
    last = null;
  };
  const onResize = () => {
    clearTimeout(rt);
    rt = window.setTimeout(rebuild, 250);
  };
  const onVis = () => wake();
  const io = new IntersectionObserver(([en]) => {
    seen = en.isIntersecting;
    if (seen && (running || !fine)) wake();
  });

  if (fine) {
    host.addEventListener('pointermove', onMove, { passive: true });
    host.addEventListener('pointerleave', onLeave);
  }
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVis);
  io.observe(host);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(rebuild).then(() => {
    if (!fine) wake();
  });

  return {
    rebuild,
    destroy() {
      alive = false;
      cancelAnimationFrame(id);
      clearTimeout(rt);
      io.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}
