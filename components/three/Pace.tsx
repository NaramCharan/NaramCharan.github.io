"use client";

import { useEffect, type RefObject } from "react";
import { useThree } from "@react-three/fiber";

/**
 * Runs a `frameloop="demand"` canvas: every screen frame while `pace` is 1,
 * every second one while it is 2. A scene that only drifts looks the same at
 * half the frames and costs half the power. The scene sets `pace` as it goes.
 */
export default function Pace({ pace, running }: { pace: RefObject<number>; running: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let id = requestAnimationFrame(function tick() {
      if (frame++ % pace.current === 0) invalidate();
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [pace, running, invalidate]);
  return null;
}
