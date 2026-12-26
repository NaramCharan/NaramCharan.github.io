"use client";

import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";

/**
 * Calls `onSlow` when the GPU really can't keep up: two windows in a row
 * (about a second each) with a median frame over 21ms. Using the median means
 * loading hitches, tab switches and single long frames don't count, so nobody
 * loses sharpness to a hiccup. Give it the `pace` of a canvas that runs on
 * Pace, or its skipped frames look like a slow GPU.
 */
export default function WatchFrameRate({ onSlow, pace }: { onSlow: () => void; pace?: RefObject<number> }) {
  const frames = useRef<number[]>([]);
  const slow = useRef(0);
  useFrame(({ clock }, delta) => {
    if (clock.elapsedTime < 3) return;
    const sample = frames.current;
    sample.push(delta / (pace?.current ?? 1));
    const seconds = sample.reduce((sum, d) => sum + d, 0);
    if (seconds < 1 || sample.length < 7) return;
    const median = sample.sort((x, y) => x - y)[sample.length >> 1];
    frames.current = [];
    slow.current = median > 0.021 ? slow.current + 1 : 0;
    if (slow.current < 2) return;
    slow.current = 0;
    onSlow();
  });
  return null;
}
