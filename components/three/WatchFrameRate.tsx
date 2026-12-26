"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

/**
 * Calls `onSlow` when the GPU really can't keep up: two windows in a row
 * (about a second each) with a median frame over 21ms. Using the median means
 * loading hitches, tab switches and single long frames don't count, so nobody
 * loses sharpness to a hiccup.
 */
export default function WatchFrameRate({ onSlow }: { onSlow: () => void }) {
  const frames = useRef<number[]>([]);
  const slow = useRef(0);
  useFrame(({ clock }, delta) => {
    if (clock.elapsedTime < 3) return;
    const sample = frames.current;
    sample.push(delta);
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
