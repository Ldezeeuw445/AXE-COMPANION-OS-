/**
 * The landing's scroll film, as numbers.
 *
 * One phone moves through five beats while the page scrolls past a pinned
 * stage. Scroll progress `p` runs 0 → 1 over the pinned stretch; everything on
 * the stage (where the phone is, how it is turned, which real capture is on
 * its screen, which caption is up) is a pure function of `p`, so the component
 * only reads scroll and writes transform/opacity.
 *
 * Dependency-free so `tsx --test` can check it without a bundler.
 */

export const FILM_BEATS = 5;

/** Where the rig sits and how the phone is turned. x/y in vw/vh, angles in degrees. */
export type RigPose = {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rz: number;
  s: number;
  /** How much of the beam is on the phone, 0–1. */
  beam: number;
};

export type RigKeyframe = RigPose & { at: number };

/**
 * Desktop path. Beat centres sit at 0.1, 0.3, 0.5, 0.7, 0.9; each beat holds
 * its pose for a stretch so the caption can be read before the phone moves on.
 * Beats 1 and 4 put the phone right of centre (caption left), beat 2 left
 * (caption right), beat 3 centre (captions both sides), beat 5 settles flat.
 */
export const FILM_KEYFRAMES_DESKTOP: ReadonlyArray<RigKeyframe> = [
  { at: 0.0, x: 15, y: 26, rx: 22, ry: -16, rz: 0, s: 0.9, beam: 1 },
  { at: 0.07, x: 15, y: 0, rx: 6, ry: -14, rz: -1.5, s: 1, beam: 1 },
  { at: 0.14, x: 15, y: 0, rx: 5, ry: -12, rz: -1.5, s: 1, beam: 0.6 },
  { at: 0.26, x: -16, y: 0, rx: 4, ry: 24, rz: 1.5, s: 1, beam: 0 },
  { at: 0.34, x: -16, y: 0, rx: 4, ry: 20, rz: 1.5, s: 1, beam: 0 },
  { at: 0.46, x: 0, y: -1, rx: 9, ry: -4, rz: 0, s: 1.03, beam: 0 },
  { at: 0.54, x: 0, y: -1, rx: 9, ry: 4, rz: 0, s: 1.03, beam: 0 },
  { at: 0.66, x: 16, y: 0, rx: 4, ry: -24, rz: -1.5, s: 1, beam: 0 },
  { at: 0.74, x: 16, y: 0, rx: 4, ry: -20, rz: -1.5, s: 1, beam: 0 },
  { at: 0.86, x: 15, y: 2, rx: 0, ry: 0, rz: 0, s: 0.97, beam: 1 },
  { at: 1.0, x: 15, y: 2, rx: 0, ry: 0, rz: 0, s: 0.97, beam: 1 },
];

/**
 * Phone path: the same beats, no sideways travel (the captions sit under the
 * phone), and about 40% of the tilt so a small screen never shows an edge-on
 * phone.
 */
export const FILM_KEYFRAMES_MOBILE: ReadonlyArray<RigKeyframe> = FILM_KEYFRAMES_DESKTOP.map((k) => ({
  ...k,
  x: 0,
  y: k.at === 0 ? 14 : 0,
  rx: k.rx * 0.4,
  ry: k.ry * 0.4,
  rz: k.rz * 0.4,
  s: 1 + (k.s - 1) * 0.5,
}));

export function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/** Ease in and out, so a move never starts or stops with a jolt. */
export function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/** The pose at progress `p`, eased between the two keyframes around it. */
export function sampleRig(p: number, frames: ReadonlyArray<RigKeyframe>): RigPose {
  const q = clamp01(p);
  let i = 0;
  while (i < frames.length - 2 && q > frames[i + 1].at) i += 1;
  const a = frames[i];
  const b = frames[i + 1];
  const span = b.at - a.at;
  const t = smoothstep(span > 0 ? (q - a.at) / span : 1);
  const mix = (from: number, to: number) => from + (to - from) * t;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    rx: mix(a.rx, b.rx),
    ry: mix(a.ry, b.ry),
    rz: mix(a.rz, b.rz),
    s: mix(a.s, b.s),
    beam: mix(a.beam, b.beam),
  };
}

/**
 * Opacity of something that is up from `from` to `to`, with a cross-fade of
 * `fade` on each side. A window that starts at 0 or ends at 1 has no fade on
 * that side, so the first screen is up before anyone scrolls.
 */
export function windowOpacity(p: number, from: number, to: number, fade: number): number {
  const fadeIn = from <= 0 ? 1 : clamp01((p - (from - fade / 2)) / fade);
  const fadeOut = to >= 1 ? 1 : clamp01((to + fade / 2 - p) / fade);
  return Math.min(fadeIn, fadeOut);
}

/** Which beat is up at progress `p` (0-based). */
export function beatIndex(p: number): number {
  return Math.min(FILM_BEATS - 1, Math.floor(clamp01(p) * FILM_BEATS));
}

/**
 * The screen schedule: each beat splits its stretch evenly between its
 * screens. `screensPerBeat[i]` is how many captures beat i shows.
 */
export function screenWindows(
  screensPerBeat: ReadonlyArray<number>,
): Array<{ beat: number; slot: number; from: number; to: number }> {
  const out: Array<{ beat: number; slot: number; from: number; to: number }> = [];
  const len = 1 / screensPerBeat.length;
  screensPerBeat.forEach((count, beat) => {
    const n = Math.max(1, count);
    for (let slot = 0; slot < n; slot += 1) {
      out.push({
        beat,
        slot,
        from: beat * len + (slot * len) / n,
        to: beat * len + ((slot + 1) * len) / n,
      });
    }
  });
  return out;
}

/** The transform string for the rig at a pose (translate only) and the phone (turn + scale). */
export function rigTransform(pose: RigPose): string {
  return `translate3d(${pose.x.toFixed(2)}vw, ${pose.y.toFixed(2)}vh, 0)`;
}

export function phoneTransform(pose: RigPose): string {
  return `rotateX(${pose.rx.toFixed(2)}deg) rotateY(${pose.ry.toFixed(2)}deg) rotateZ(${pose.rz.toFixed(2)}deg) scale(${pose.s.toFixed(3)})`;
}
