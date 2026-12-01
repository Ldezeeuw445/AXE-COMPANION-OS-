import assert from "node:assert/strict";
import { test } from "node:test";

import {
  FILM_BEATS,
  FILM_KEYFRAMES_DESKTOP,
  FILM_KEYFRAMES_MOBILE,
  beatIndex,
  sampleRig,
  screenWindows,
  windowOpacity,
} from "./filmTimeline";

test("keyframes run from 0 to 1 in order", () => {
  for (const frames of [FILM_KEYFRAMES_DESKTOP, FILM_KEYFRAMES_MOBILE]) {
    assert.equal(frames[0].at, 0);
    assert.equal(frames[frames.length - 1].at, 1);
    for (let i = 1; i < frames.length; i += 1) {
      assert.ok(frames[i].at > frames[i - 1].at, `keyframe ${i} is out of order`);
    }
  }
});

test("sampleRig hits keyframes exactly and stays inside them between", () => {
  const k = FILM_KEYFRAMES_DESKTOP;
  for (const frame of k) {
    const pose = sampleRig(frame.at, k);
    assert.ok(Math.abs(pose.x - frame.x) < 1e-9, `x at ${frame.at}`);
    assert.ok(Math.abs(pose.ry - frame.ry) < 1e-9, `ry at ${frame.at}`);
  }
  const mid = sampleRig(0.2, k);
  assert.ok(mid.x <= 15 && mid.x >= -16);
  assert.deepEqual(sampleRig(-1, k), sampleRig(0, k), "progress below 0 clamps");
  assert.deepEqual(sampleRig(2, k), sampleRig(1, k), "progress above 1 clamps");
});

test("the film ends flat with the beam back on", () => {
  const end = sampleRig(1, FILM_KEYFRAMES_DESKTOP);
  assert.equal(end.rx, 0);
  assert.equal(end.ry, 0);
  assert.equal(end.beam, 1);
  assert.equal(sampleRig(0.5, FILM_KEYFRAMES_DESKTOP).beam, 0, "no beam mid-film");
});

test("the phone path never travels sideways and tilts less", () => {
  for (const k of FILM_KEYFRAMES_MOBILE) assert.equal(k.x, 0);
  const maxDesk = Math.max(...FILM_KEYFRAMES_DESKTOP.map((k) => Math.abs(k.ry)));
  const maxPhone = Math.max(...FILM_KEYFRAMES_MOBILE.map((k) => Math.abs(k.ry)));
  assert.ok(maxPhone < maxDesk / 2);
});

test("windowOpacity: up inside, down outside, no fade at the edges of the film", () => {
  assert.equal(windowOpacity(0, 0, 0.2, 0.02), 1, "first window is up before scrolling");
  assert.equal(windowOpacity(0.1, 0, 0.2, 0.02), 1);
  assert.equal(windowOpacity(0.5, 0, 0.2, 0.02), 0);
  assert.equal(windowOpacity(1, 0.8, 1, 0.02), 1, "last window stays up at the end");
  const crossing = windowOpacity(0.2, 0, 0.2, 0.02) + windowOpacity(0.2, 0.2, 0.4, 0.02);
  assert.ok(Math.abs(crossing - 1) < 1e-9, "two neighbours cross-fade to a full screen");
});

test("screenWindows tiles 0..1 without gaps", () => {
  const windows = screenWindows([1, 2, 3, 3, 1]);
  assert.equal(windows.length, 10);
  assert.equal(windows[0].from, 0);
  assert.ok(Math.abs(windows[windows.length - 1].to - 1) < 1e-9);
  for (let i = 1; i < windows.length; i += 1) {
    assert.ok(Math.abs(windows[i].from - windows[i - 1].to) < 1e-9, `gap before window ${i}`);
  }
});

test("beatIndex covers every beat once", () => {
  assert.equal(beatIndex(0), 0);
  assert.equal(beatIndex(0.99), FILM_BEATS - 1);
  assert.equal(beatIndex(1), FILM_BEATS - 1);
  assert.equal(beatIndex(0.45), 2);
});
