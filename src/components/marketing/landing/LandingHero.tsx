"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { LANDING_APP_CAPTURES, LANDING_CAPTURE_NOTE, LANDING_HERO } from "@/lib/marketing/landingCopy";

/**
 * The fog clip (own render, 16:9, pure black outside the fog). Its bright line,
 * where the fog meets the surface, sits at 88% of the clip's height, centred.
 */
const FOG_LINE_Y = 0.88;
const FOG_ASPECT = 9 / 16;
/** The clip is at least this much wider than the hero, and than the phone's stage. */
const FOG_MIN_BOX = 1.08;
const FOG_MIN_STAGE = 1.3;
/** The render stops a hair above its line; tuck that under the phone's edge. */
const FOG_TUCK_PX = 3;
/** The sharp bright edge only shows in a pool this many phone-widths wide; elsewhere the fog fades out by 80%. */
const FOG_POOL_WIDTH = 1.6;
const MOTES_DESKTOP = 70;
const MOTES_PHONE = 28;

type Mote = { x: number; y: number; r: number; s: number; ph: number; a: number };

/**
 * The hero: huly.io's background, our own render. Blue-violet fog drifts above
 * a phone that shows a real screen of the app, with a fine grid through the
 * fog and specks of light drifting up. Nothing here reacts to the pointer.
 *
 * The clip is black outside the fog, so its wrapper blends with `lighten`
 * over a hero that paints its own dark background: the black drops out and
 * only the fog is left. The grid is multiplied into that layer only (the
 * wrapper isolates), so it shows in the fog and nowhere else. The fog's bright
 * line sits on the phone's top edge, where `.cl-beam-hit` draws the lit seam.
 *
 * Video and motes pause when the hero is off-screen or the tab is hidden.
 * With prefers-reduced-motion the video never plays (poster frame) and the
 * motes are drawn once, standing still.
 */
export function LandingHero() {
  const heroRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const motesRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const chart = LANDING_APP_CAPTURES.chart;

  useEffect(() => {
    const hero = heroRef.current;
    const box = boxRef.current;
    const video = videoRef.current;
    const canvas = motesRef.current;
    const stage = stageRef.current;
    const phone = phoneRef.current;
    const copy = copyRef.current;
    if (!hero || !box || !video || !canvas || !stage || !phone || !copy) return;
    const ctx = canvas.getContext("2d");

    const motes: Mote[] = Array.from(
      { length: window.innerWidth < 768 ? MOTES_PHONE : MOTES_DESKTOP },
      () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.5 + Math.random() * 1.3,
        s: 0.006 + Math.random() * 0.016,
        ph: Math.random() * 6.283,
        a: 0.25 + Math.random() * 0.6,
      }),
    );
    /** Where the phone sits across the hero, 0–1: the motes are brightest there. */
    let focusX = 0.5;

    const place = () => {
      const boxRect = box.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const phoneRect = phone.getBoundingClientRect();
      const width = Math.max(boxRect.width * FOG_MIN_BOX, stageRect.width * FOG_MIN_STAGE);
      const height = width * FOG_ASPECT;
      const centre = phoneRect.left - boxRect.left + phoneRect.width / 2;
      const line = phoneRect.top - boxRect.top;
      video.style.width = `${width.toFixed(0)}px`;
      video.style.left = `${(centre - width / 2).toFixed(0)}px`;
      video.style.top = `${(line - height * FOG_LINE_Y + FOG_TUCK_PX).toFixed(0)}px`;
      focusX = centre / Math.max(1, boxRect.width);
      // The pool of light: an ellipse ~1.6x the phone's width on its top edge.
      video.style.setProperty("--fog-rx", `${(phoneRect.width * FOG_POOL_WIDTH * 0.5).toFixed(0)}px`);
      video.style.setProperty("--fog-ry", `${(phoneRect.width * 0.55).toFixed(0)}px`);

      // The motes hang in the fog, above the phone's top edge.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(boxRect.width * dpr);
      canvas.height = Math.round(Math.max(1, line) * dpr);
      canvas.style.height = `${Math.max(1, line).toFixed(0)}px`;

      // Stacked layout (phone under the copy): the fog must not wash over the
      // text, so it only shows below the copy, fading in.
      const copyBottom = copy.getBoundingClientRect().bottom - boxRect.top;
      const stacked = line > copyBottom;
      box.style.setProperty("--beam-from", stacked ? `${copyBottom.toFixed(0)}px` : "-1px");
    };

    const draw = (t: number) => {
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      const dpr = W / Math.max(1, canvas.clientWidth);
      ctx.clearRect(0, 0, W, H);
      for (const m of motes) {
        const x = (m.x + Math.sin(t * 0.0003 + m.ph) * 0.006) * W;
        const y = m.y * H;
        // brighter low down (near the phone) and across from the phone
        const lit = (0.35 + 0.65 * m.y) * (0.6 + 0.4 * Math.exp(-(((m.x - focusX) / 0.35) ** 2)));
        const twinkle = 0.6 + 0.4 * Math.sin(t * 0.002 + m.ph * 3);
        ctx.globalAlpha = m.a * lit * twinkle;
        ctx.fillStyle = m.r > 1.3 ? "#dfe6ff" : "#9fb2ff";
        ctx.beginPath();
        ctx.arc(x, y, m.r * dpr, 0, 6.283);
        ctx.fill();
      }
    };

    place();
    const resize = new ResizeObserver(() => {
      place();
      draw(performance.now());
    });
    resize.observe(hero);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      // Still fog (the poster), still specks.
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

  return (
    <section ref={heroRef} id="top" className="cl-hero" aria-labelledby="hero-title">
      <div ref={boxRef} className="cl-beam" aria-hidden="true">
        <video
          ref={videoRef}
          muted
          playsInline
          loop
          autoPlay
          preload="auto"
          poster="/landing/fog/fog-poster.jpg"
          disablePictureInPicture
        >
          <source src="/landing/fog/fog-av1.mp4" type='video/mp4; codecs="av01.0.08M.08"' />
          <source src="/landing/fog/fog-h264.mp4" type="video/mp4" />
        </video>
        <div className="cl-fog-grid" />
        <canvas ref={motesRef} className="cl-fog-motes" />
      </div>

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

        <div ref={copyRef} className="cl-hero-copy cl-rise" style={{ "--i": 2 } as CSSProperties}>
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

        <figure ref={stageRef} className="cl-hero-stage">
          <div ref={phoneRef} className="cl-phone cl-hero-phone">
            <span className="cl-phone-edge" aria-hidden="true" />
            <span className="cl-beam-hit" aria-hidden="true" />
            <div className="cl-phone-screen">
              <Image
                src={chart.src}
                alt={chart.alt}
                fill
                priority
                sizes="(max-width: 999px) 290px, 320px"
              />
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
