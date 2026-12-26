"use client";

import { useEffect } from "react";

/**
 * Pauses the endless animations of every section that is off screen. The
 * browser runs them by itself, but it still has to work out each one in every
 * frame, which cost the section on screen a third of its time.
 */
export default function PauseOffScreen() {
  useEffect(() => {
    const paused = new Map<Element, Animation[]>();
    const io = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        // One that was cancelled meanwhile is "idle", and must stay that way.
        paused.get(target)?.forEach((a) => a.playState === "paused" && a.play());
        paused.delete(target);
        if (isIntersecting) continue;
        const loops = target
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations === Infinity);
        loops.forEach((a) => a.pause());
        paused.set(target, loops);
      }
    });
    document.querySelectorAll("main > *").forEach((section) => io.observe(section));
    return () => {
      io.disconnect();
      paused.forEach((loops) => loops.forEach((a) => a.playState === "paused" && a.play()));
    };
  }, []);
  return null;
}
