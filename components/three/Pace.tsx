"use client";

import { useEffect, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { isDue, onScreenFrame } from "./effort";

/**
 * Runs a `frameloop="demand"` canvas: 60 frames a second while `pace` is 1, 30
 * while it is 2, none while it is Infinity. A scene that only drifts looks the
 * same at half the frames and costs half the power. The scene sets `pace` as
 * it goes.
 */
export default function Pace({ pace, running }: { pace: RefObject<number>; running: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!running) return;
    let drawn = -Infinity;
    let id = requestAnimationFrame(function tick(now) {
      onScreenFrame(now);
      if (isDue(now - drawn, pace.current)) {
        drawn = now;
        invalidate();
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [pace, running, invalidate]);
  return null;
}
