"use client";

import { useSyncExternalStore } from "react";

/**
 * Phones, and tablets held upright: they show pictures of the 3D scenes
 * (public/stills) and load three.js only when someone asks for it. Six live
 * scenes on the way down a page is more than a phone can build while it
 * scrolls. The same query is the `stills:` variant in globals.css.
 */
const query = "(pointer: coarse) and (width < 64rem)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export const useStills = () => useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
