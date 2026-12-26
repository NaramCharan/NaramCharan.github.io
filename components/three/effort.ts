"use client";

import { useSyncExternalStore } from "react";
import { scrolling } from "./scrolling";
import { gettingReady } from "./turns";

/**
 * How much the 3D may ask of the graphics chip. One level for the whole page,
 * kept for the visit: what one stage finds out, the next one starts with.
 */
const SHARPNESS = [1, 0.8, 0.64]; // of what a stage asks for
const LOWEST = SHARPNESS.length - 1;
const KEY = "effort";

/**
 * Phones and tablets. Their graphics chips have a fraction of a laptop's
 * power, and their screens are too small to show what is left out for them.
 */
export const isTouch = () => matchMedia("(pointer: coarse)").matches;

let level = 0;
try {
  level = Math.min(LOWEST, Number(sessionStorage.getItem(KEY)) || 0);
} catch {} // storage can be blocked

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The dpr limit for a canvas that would like `best`. */
export function useSharpness(best: number) {
  return Math.max(1, best * SHARPNESS[useSyncExternalStore(subscribe, () => level, () => 0)]);
}

/**
 * Whether a frame is due, `since` ms after the last one: 60 a second at pace 1,
 * 30 at pace 2. By the clock, not by counting screen frames: a 120Hz phone would
 * draw everything twice, and one that saves its battery at 30 would drop to 15.
 */
export const isDue = (since: number, pace: number) => since > pace * 16.7 - 6;

/** The pace of a scene while it moves with the scroll. */
export const movingPace = () => (level === LOWEST ? 2 : 1);

let last = 0;
let since = 0;
let frames = 0;
let late = 0;
let strikes = 0;
let quick = false;

/**
 * Call with the time of every screen frame while a stage runs. It counts late
 * frames instead of averaging: a scroll that stutters every fifth frame has a
 * perfect median. Two bad seconds in a row and the page takes a step down, in
 * the next pause of the scroll: giving a canvas a new size holds the page up
 * until the graphics chip has caught up.
 */
export function onScreenFrame(now: number) {
  const gap = now - last;
  if (gap < 4) return; // two stages, one frame
  last = now;
  if (strikes >= 2 && !scrolling()) stepDown();
  // Away for a while, or a stage was being prepared: says nothing about drawing.
  if (gap > 400 || gettingReady()) {
    since = now;
    frames = late = 0;
    return;
  }
  frames++;
  if (gap > 25) late++;
  if (now - since < 1000) return;
  // A phone that saves its battery shows 30 a second whatever is drawn: only a screen that has shown more can be late.
  if (late < frames / 2) quick = true;
  if (strikes < 2) strikes = quick && late > frames * 0.12 ? strikes + 1 : 0;
  since = now;
  frames = late = 0;
}

function stepDown() {
  strikes = 0;
  if (level === LOWEST) return;
  level++;
  try {
    sessionStorage.setItem(KEY, String(level));
  } catch {}
  listeners.forEach((listener) => listener());
}
