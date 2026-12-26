import { useEffect } from "react";

/**
 * Keeps a link like /#projects on its section. The browser jumps there before
 * the hero has grown to its animated height, which pushes the section away
 * again. So land once more whenever the page's height changes, until the
 * visitor takes over or the page has settled.
 */
export function useHashLanding() {
  useEffect(() => {
    const section = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (!section) return;
    const grown = new ResizeObserver(() => section.scrollIntoView({ behavior: "instant" }));
    grown.observe(document.body);
    const stop = () => {
      grown.disconnect();
      clearTimeout(settled);
      hands.forEach((e) => removeEventListener(e, stop));
    };
    const hands = ["wheel", "touchstart", "pointerdown", "keydown"];
    hands.forEach((e) => addEventListener(e, stop, { passive: true }));
    const settled = setTimeout(stop, 4000);
    return stop;
  }, []);
}
