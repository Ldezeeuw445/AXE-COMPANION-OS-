"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  LANDING_APP_CAPTURES,
  LANDING_FILM,
  LANDING_FILM_BROKER_NOTES,
  LANDING_INTEL_FEEDS,
} from "@/lib/marketing/landingCopy";
import {
  FILM_BEATS,
  FILM_KEYFRAMES_DESKTOP,
  FILM_KEYFRAMES_MOBILE,
  beatIndex,
  clamp01,
  phoneTransform,
  rigTransform,
  sampleRig,
  screenWindows,
  windowOpacity,
} from "@/lib/marketing/filmTimeline";

/** Every screen the phone shows, in order, with the stretch of scroll it is up for. */
const LAYERS = (() => {
  const windows = screenWindows(LANDING_FILM.map((beat) => beat.screens.length));
  let k = 0;
  return LANDING_FILM.flatMap((beat) =>
    beat.screens.map((id) => ({ id, ...LANDING_APP_CAPTURES[id], ...windows[k++] })),
  );
})();

/** The public sources behind the intel screen, once each, in feed order. */
const INTEL_SOURCES = [
  ...new Set(
    LANDING_INTEL_FEEDS.filter((feed) => !/in-app|feeds here|Reference table/i.test(feed.source)).flatMap(
      (feed) => feed.source.split(/,\s*|\s+and\s+/),
    ),
  ),
];

const SCREEN_FADE = 0.025;
const CAPTION_FADE = 0.04;

/**
 * The film: no stock footage, just the app. One phone in CSS 3D turns, tilts
 * and moves through five beats while the page scrolls past a pinned stage,
 * and its screen cross-fades between real captures. Scroll is read once per
 * animation frame and only transform and opacity are written.
 *
 * Under prefers-reduced-motion nothing is pinned: the beats stand one after
 * another, each with its own still screen (CSS swaps the layout; this effect
 * does not run).
 */
export function LandingFilm() {
  const sectionRef = useRef<HTMLElement>(null);
  const rigRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const seamRef = useRef<HTMLSpanElement>(null);
  const layerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const beatRefs = useRef<Array<HTMLLIElement | null>>([]);
  const [active, setActive] = useState(0);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const rig = rigRef.current;
    const phone = phoneRef.current;
    const beam = beamRef.current;
    const seam = seamRef.current;
    if (!section || !rig || !phone || !beam || !seam || reduce) return;

    const layers = layerRefs.current;
    const beats = beatRefs.current;
    const mobile = window.matchMedia("(max-width: 767px)");
    let top = 0;
    let range = 1;
    let frame = 0;
    let lastBeat = -1;

    const measure = () => {
      top = section.getBoundingClientRect().top + window.scrollY;
      range = Math.max(1, section.offsetHeight - window.innerHeight);
    };

    const render = () => {
      frame = 0;
      const p = clamp01((window.scrollY - top) / range);
      const pose = sampleRig(p, mobile.matches ? FILM_KEYFRAMES_MOBILE : FILM_KEYFRAMES_DESKTOP);
      rig.style.transform = rigTransform(pose);
      phone.style.transform = phoneTransform(pose);
      beam.style.opacity = pose.beam.toFixed(3);
      seam.style.opacity = pose.beam.toFixed(3);

      LAYERS.forEach((layer, k) => {
        const el = layers[k];
        if (el) el.style.opacity = windowOpacity(p, layer.from, layer.to, SCREEN_FADE).toFixed(3);
      });

      beats.forEach((el, i) => {
        if (!el) return;
        // Out, then in: the next caption starts only once the last one is gone.
        const from = i === 0 ? 0 : i / FILM_BEATS + CAPTION_FADE / 2;
        const to = i === FILM_BEATS - 1 ? 1 : (i + 1) / FILM_BEATS - CAPTION_FADE / 2;
        const o = windowOpacity(p, from, to, CAPTION_FADE);
        el.style.opacity = o.toFixed(3);
        el.style.transform = `translate3d(0, ${((1 - o) * 22).toFixed(1)}px, 0)`;
        el.style.visibility = o < 0.02 ? "hidden" : "visible";
      });

      const beat = beatIndex(p);
      if (beat !== lastBeat) {
        lastBeat = beat;
        setActive(beat);
      }
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(render);
    };
    const onResize = () => {
      measure();
      schedule();
    };

    measure();
    render();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize);
    mobile.addEventListener("change", onResize);
    const grow = new ResizeObserver(onResize);
    grow.observe(document.body);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      mobile.removeEventListener("change", onResize);
      grow.disconnect();
      for (const el of [rig, phone, beam, seam, ...layers, ...beats]) {
        el?.removeAttribute("style");
      }
    };
  }, [reduce]);

  const jumpTo = (beat: number) => {
    const section = sectionRef.current;
    if (!section) return;
    const top = section.getBoundingClientRect().top + window.scrollY;
    const range = section.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + range * ((beat + 0.5) / FILM_BEATS), behavior: "smooth" });
  };

  return (
    <section ref={sectionRef} id="film" className="cl-film" aria-label="A tour of the app, beat by beat">
      <div className="cl-film-sticky">
        <div className="cl-film-stage" aria-hidden="true">
          <div ref={rigRef} className="cl-film-rig">
            <div ref={beamRef} className="cl-film-beam" />
            <div className="cl-film-persp">
              <div ref={phoneRef} className="cl-phone cl-film-phone">
                <span className="cl-phone-side cl-phone-side-l" />
                <span className="cl-phone-side cl-phone-side-r" />
                <span className="cl-phone-edge" />
                <span ref={seamRef} className="cl-beam-hit" />
                <div className="cl-phone-screen">
                  {LAYERS.map((layer, k) => (
                    <div
                      key={`${layer.id}-${k}`}
                      ref={(el) => {
                        layerRefs.current[k] = el;
                      }}
                      className="cl-film-screen absolute inset-0"
                      style={{ opacity: k === 0 ? 1 : 0 }}
                    >
                      <Image src={layer.src} alt="" fill sizes="(max-width: 767px) 200px, 320px" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <ol className="cl-beats">
          {LANDING_FILM.map((beat, i) => {
            const still = LANDING_APP_CAPTURES[beat.screens[0]];
            return (
              <li
                key={beat.id}
                ref={(el) => {
                  beatRefs.current[i] = el;
                }}
                className={`cl-beat cl-beat--${beat.id}`}
              >
                <div className="cl-beat-text">
                  <span className="cl-beat-count cl-mono">
                    {String(i + 1).padStart(2, "0")} / {String(FILM_BEATS).padStart(2, "0")}
                  </span>
                  <h2 className="cl-beat-title">{beat.title}</h2>
                  <p className="cl-beat-body">{beat.body}</p>
                  {beat.id === "broker" ? (
                    <div className="cl-beat-notes">
                      {LANDING_FILM_BROKER_NOTES.map((note) => (
                        <p key={note}>{note}</p>
                      ))}
                    </div>
                  ) : null}
                  {beat.id === "ready" ? (
                    <div className="cl-beat-ctas">
                      <Link href="/signup" className="cl-btn cl-btn-primary">
                        Create your account
                      </Link>
                      <a href="#pricing" className="cl-btn cl-btn-ghost">
                        Compare plans
                      </a>
                    </div>
                  ) : null}
                </div>

                {beat.id === "intel" ? (
                  <div className="cl-beat-sourcebox">
                    <p className="cl-beat-sources-label cl-mono">Filled from</p>
                    <ul className="cl-beat-sources">
                      {INTEL_SOURCES.map((source) => (
                        <li key={source}>{source}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <figure className="cl-beat-shot">
                  <div className="cl-phone">
                    <span className="cl-phone-edge" aria-hidden="true" />
                    <div className="cl-phone-screen">
                      <Image src={still.src} alt={still.alt} fill loading="lazy" sizes="260px" />
                    </div>
                  </div>
                </figure>
              </li>
            );
          })}
        </ol>

        <nav className="cl-film-rail" aria-label="Tour chapters">
          {LANDING_FILM.map((beat, i) => (
            <button
              key={beat.id}
              type="button"
              aria-label={`Go to ${beat.title}`}
              aria-current={active === i ? "step" : undefined}
              onClick={() => jumpTo(i)}
            />
          ))}
        </nav>
      </div>
    </section>
  );
}
