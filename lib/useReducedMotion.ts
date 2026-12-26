"use client";

import { useSyncExternalStore } from "react";
const query = "(prefers-reduced-motion: reduce)";
function subscribe(onChange: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
// Start with a readable, static experience while hydration resolves preferences.
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => true);
}

/**
 * For what is on screen when the page opens. The server's HTML ("unknown") is
 * painted up to a second before React takes over, so it must hold both
 * versions and let CSS pick one: `boot:` in globals.css. Otherwise the still
 * version shows first and then jumps to the start of the animation.
 */
export function useMotionWish(): "unknown" | "still" | "moving" {
  return useSyncExternalStore(subscribe, () => (window.matchMedia(query).matches ? "still" : "moving"), () => "unknown");
}
