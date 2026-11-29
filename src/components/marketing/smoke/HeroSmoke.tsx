"use client";

import { useEffect, useRef } from "react";
import { createFluidReveal } from "./fluidReveal.js";

/**
 * Smoke over the Companion hero that uncovers real phone screens behind it.
 *
 * The screens are captures of the app on Luka's phone (public/launch/app-real),
 * not mock-ups. They sit hidden in a texture; the GPU fluid (same module as the
 * Trading OS landing) opens them where the smoke is thick. Nothing renders for
 * reduced motion, and nothing breaks without WebGL2: the hero is simply plain.
 */

type Shot = { src: string; x: number; y: number; w: number; rot: number };

const DESK: Shot[] = [
  { src: "/launch/app-real/chart.png", x: 0.03, y: 0.06, w: 230, rot: -7 },
  { src: "/launch/app-real/intel-chokepoints.png", x: 0.22, y: -0.08, w: 190, rot: 4 },
  { src: "/launch/app-real/cockpit.png", x: 0.62, y: -0.06, w: 200, rot: -3 },
  { src: "/launch/app-real/intel-radar.png", x: 0.8, y: 0.07, w: 225, rot: 6 },
  { src: "/launch/app-real/depth.png", x: 0.05, y: 0.46, w: 210, rot: 5 },
  { src: "/launch/app-real/axe-chat.png", x: 0.8, y: 0.44, w: 230, rot: -5 },
];
const PHONE: Shot[] = [
  { src: "/launch/app-real/chart.png", x: -0.12, y: 0.04, w: 150, rot: -7 },
  { src: "/launch/app-real/axe-chat.png", x: 0.7, y: 0.22, w: 150, rot: 6 },
];
const RATIO = 2622 / 1206;

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const im = new Image();
    im.decoding = "async";
    im.onload = () => done(im);
    im.onerror = () => done(null);
    im.src = src;
  });

async function buildScene(w: number, h: number, dpr: number) {
  const shots = w < 768 ? PHONE : DESK;
  const imgs = await Promise.all(shots.map((s) => load(s.src)));
  const c = document.createElement("canvas");
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const x = c.getContext("2d");
  if (!x) return c;
  x.scale(dpr, dpr);
  shots.forEach((s, i) => {
    const im = imgs[i];
    if (!im) return;
    const sw = s.w, sh = s.w * RATIO, r = sw * 0.12;
    x.save();
    x.translate(s.x * w + sw / 2, s.y * h + sh / 2);
    x.rotate((s.rot * Math.PI) / 180);
    x.beginPath();
    x.roundRect(-sw / 2, -sh / 2, sw, sh, r);
    x.clip();
    x.globalAlpha = 0.92;
    x.drawImage(im, -sw / 2, -sh / 2, sw, sh);
    x.restore();
  });
  return c;
}

export function HeroSmoke() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    const hero = cv?.parentElement;
    if (!cv || !hero) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fluid = createFluidReveal(cv);
    if (!fluid) return;

    let alive = true, seen = true, last: { x: number; y: number } | null = null, rt = 0;
    const run = () => (seen && !document.hidden ? fluid.start() : fluid.stop());
    const setup = async () => {
      const r = hero.getBoundingClientRect();
      const dpr = Math.min(1.5, devicePixelRatio || 1) * (r.width < 768 ? 0.75 : 1);
      const scene = await buildScene(r.width, r.height, dpr);
      if (!alive) return;
      cv.width = scene.width;
      cv.height = scene.height;
      fluid.resize();
      fluid.setScene(scene);
      run();
    };
    setup();

    const onMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (last) fluid.pointer(x, y, x - last.x, y - last.y, r.width, r.height);
      last = { x, y };
    };
    const onLeave = () => {
      last = null;
    };
    const onResize = () => {
      clearTimeout(rt);
      rt = window.setTimeout(setup, 250);
    };
    const io = new IntersectionObserver(([en]) => {
      seen = en.isIntersecting;
      run();
    });
    io.observe(hero);
    hero.addEventListener("pointermove", onMove, { passive: true });
    hero.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", run);
    return () => {
      alive = false;
      clearTimeout(rt);
      io.disconnect();
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", run);
      fluid.destroy();
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="axe-hero-smoke pointer-events-none absolute inset-0 z-[2] h-full w-full" />;
}
