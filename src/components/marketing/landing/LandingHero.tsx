"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { LANDING_APP_CAPTURES, LANDING_CAPTURE_NOTE, LANDING_HERO } from "@/lib/marketing/landingCopy";
import { createFogReveal } from "./fogReveal";

const MOTES_DESKTOP = 80;
const MOTES_PHONE = 30;
/** Mote colours: the wordmark's green and cyan. */
const MOTE_GREEN = "#65d96e";
const MOTE_CYAN = "#3fd6e6";
const MOTE_BRIGHT = "#dcfff3";

/** The captures are portrait phone screenshots, 1206x2622. */
const CAPTURE_ASPECT = 2622 / 1206;
/** A wall tile is this share of the hero's width: ~13% on desktop, ~42% on phones. */
const TILE_DESKTOP = 0.13;
const TILE_PHONE = 0.42;

type Mote = { x: number; y: number; r: number; s: number; ph: number; a: number; green: boolean };

/** What the fog hides: real captures of the app, and only those. */
const WALL_SOURCES = Object.values(LANDING_APP_CAPTURES).map((capture) => capture.src);

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new window.Image();
    img.decoding = "async";
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

/**
 * The hero: AXE Companion's own fog, filling the whole hero.
 *
 * One neutral grey fog render, tinted here in the wordmark's run (green into
 * teal into cyan into blue) with a multiply layer, a phone-screen dot matrix
 * through it, and green and cyan motes drifting up. Moving over it parts the
 * fog (fogReveal.js, the only place pointer input is read) and shows a wall of
 * real phone captures of the app underneath; on touch screens a slow wandering
 * point does it by itself.
 *
 * Video and motes pause when the hero is off-screen or the tab is hidden.
 * With prefers-reduced-motion the video never plays (poster frame), the motes
 * are drawn once, and there is no reveal.
 */
export function LandingHero() {
  const heroRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const motesRef = useRef<HTMLCanvasElement>(null);
  const revealRef = useRef<HTMLCanvasElement>(null);
  const chart = LANDING_APP_CAPTURES.chart;

  useEffect(() => {
    const hero = heroRef.current;
    const video = videoRef.current;
    const canvas = motesRef.current;
    if (!hero || !video || !canvas) return;
    const ctx = canvas.getContext("2d");

    const motes: Mote[] = Array.from(
      { length: window.innerWidth < 768 ? MOTES_PHONE : MOTES_DESKTOP },
      () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.5 + Math.random() * 1.3,
        s: 0.005 + Math.random() * 0.014,
        ph: Math.random() * 6.283,
        a: 0.2 + Math.random() * 0.6,
        green: Math.random() < 0.5,
      }),
    );

    const size = () => {
      const r = hero.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
    };

    const draw = (t: number) => {
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      const dpr = W / Math.max(1, canvas.clientWidth);
      ctx.clearRect(0, 0, W, H);
      for (const m of motes) {
        ctx.globalAlpha = m.a * (0.55 + 0.45 * Math.sin(t * 0.002 + m.ph * 3));
        ctx.fillStyle = m.r > 1.3 ? MOTE_BRIGHT : m.green ? MOTE_GREEN : MOTE_CYAN;
        ctx.beginPath();
        ctx.arc((m.x + Math.sin(t * 0.0003 + m.ph) * 0.006) * W, m.y * H, m.r * dpr, 0, 6.283);
        ctx.fill();
      }
    };

    size();
    const resize = new ResizeObserver(() => {
      size();
      draw(performance.now());
    });
    resize.observe(hero);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      // Still fog (the poster), still motes, no reveal.
      video.removeAttribute("autoplay");
      video.pause();
      video.load();
      draw(0);
      return () => resize.disconnect();
    }

    let frame = 0;
    let last = 0;
    const tick = (t: number) => {
      const dt = Math.min(64, t - (last || t));
      last = t;
      for (const m of motes) {
        m.y -= (m.s * dt) / 1000;
        if (m.y < -0.02) {
          m.y = 1.02;
          m.x = Math.random();
        }
      }
      draw(t);
      frame = requestAnimationFrame(tick);
    };

    // React sets `muted` as a property, not an attribute; make sure it is on
    // before play() so the browser allows autoplay.
    video.muted = true;
    let seen = true;
    const run = () => {
      if (seen && !document.hidden) {
        void video.play().catch(() => {});
        if (!frame) {
          last = 0;
          frame = requestAnimationFrame(tick);
        }
      } else {
        video.pause();
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
    const onScreen = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      run();
    });
    onScreen.observe(hero);
    document.addEventListener("visibilitychange", run);
    run();

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      onScreen.disconnect();
      document.removeEventListener("visibilitychange", run);
    };
  }, []);

  // The reveal: a wall of real phone captures under the fog. Created and
  // destroyed with the component, so StrictMode's double mount leaves one.
  useEffect(() => {
    const hero = heroRef.current;
    const canvas = revealRef.current;
    if (!hero || !canvas) return;
    let wall: HTMLImageElement[] | null = null;

    const buildScene = async (w: number, h: number, dpr: number) => {
      wall = wall ?? (await Promise.all(WALL_SOURCES.map(loadImage))).filter((img): img is HTMLImageElement => !!img);
      const scene = document.createElement("canvas");
      scene.width = Math.round(w * dpr);
      scene.height = Math.round(h * dpr);
      const x = scene.getContext("2d");
      if (!x || !wall.length) return scene;
      x.scale(dpr, dpr);
      x.fillStyle = "#040506";
      x.fillRect(0, 0, w, h);

      // staggered columns of phone-screen tiles, edge to edge
      const phone = w < 768;
      const tw = w * (phone ? TILE_PHONE : TILE_DESKTOP);
      const th = tw * CAPTURE_ASPECT;
      const gap = phone ? 12 : Math.max(16, w * 0.012);
      const radius = tw * 0.09;
      let i = 0;
      for (let col = 0, cx = -tw * 0.35; cx < w; col += 1, cx += tw + gap) {
        const offset = col % 2 ? -th * 0.45 : -th * 0.08;
        for (let cy = offset; cy < h; cy += th + gap) {
          const img = wall[(i += 3) % wall.length];
          x.save();
          x.globalAlpha = 0.92;
          x.beginPath();
          x.roundRect(cx, cy, tw, th, radius);
          x.clip();
          x.drawImage(img, cx, cy, tw, th);
          x.restore();
          x.strokeStyle = "rgba(37, 193, 170, 0.45)";
          x.lineWidth = 1;
          x.beginPath();
          x.roundRect(cx + 0.5, cy + 0.5, tw - 1, th - 1, radius);
          x.stroke();
        }
      }
      return scene;
    };

    const reveal = createFogReveal(canvas, hero, buildScene);
    return () => reveal?.destroy();
  }, []);

  return (
    <section ref={heroRef} id="top" className="cl-hero" aria-labelledby="hero-title">
      <div className="cl-mist" aria-hidden="true">
        <video
          ref={videoRef}
          muted
          playsInline
          loop
          autoPlay
          preload="auto"
          poster="/landing/mist/mist-poster.jpg"
          disablePictureInPicture
        >
          <source src="/landing/mist/mist-av1.mp4" type='video/mp4; codecs="av01.0.08M.08"' />
          <source src="/landing/mist/mist-h264.mp4" type="video/mp4" />
        </video>
        <div className="cl-mist-tint" />
        <div className="cl-mist-dots" />
        <canvas ref={motesRef} className="cl-mist-motes" />
      </div>
      <canvas ref={revealRef} className="cl-mist-reveal" aria-hidden="true" />

      <div className="cl-wrap cl-hero-grid">
        <h1 id="hero-title" className="cl-hero-title">
          <span className="cl-rise" style={{ "--i": 0 } as CSSProperties}>
            {LANDING_HERO.titleLead}
          </span>
          <span className="cl-hero-title-2 cl-rise" style={{ "--i": 1 } as CSSProperties}>
            {LANDING_HERO.titleAccent.split(", ").map((part, i, all) => (
              <span key={part} className="inline">
                {part}
                {i < all.length - 1 ? "," : null}
                {i < all.length - 1 ? <br /> : null}
              </span>
            ))}
          </span>
        </h1>

        <div className="cl-hero-copy cl-rise" style={{ "--i": 2 } as CSSProperties}>
          <p className="cl-lede">{LANDING_HERO.body}</p>
          <div className="cl-hero-ctas">
            <Link href="/signup" className="cl-btn cl-btn-primary">
              Create your account
            </Link>
            <a href="#pricing" className="cl-btn cl-btn-ghost">
              See pricing
            </a>
          </div>
          <p className="cl-hero-login">
            Already have an account?{" "}
            <Link href="/login" className="cl-link">
              Log in
            </Link>
          </p>
          <p className="cl-hero-note">{LANDING_CAPTURE_NOTE}</p>
        </div>

        <figure className="cl-hero-stage">
          <div className="cl-phone cl-hero-phone">
            <span className="cl-phone-edge" aria-hidden="true" />
            <span className="cl-beam-hit" aria-hidden="true" />
            <div className="cl-phone-screen">
              <Image
                src={chart.src}
                alt={chart.alt}
                fill
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 999px) 290px, 320px"
              />
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
