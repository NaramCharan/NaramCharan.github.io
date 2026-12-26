let last = -Infinity;
if (typeof window !== "undefined") addEventListener("scroll", () => void (last = performance.now()), { passive: true });

/**
 * True until the page has stood still for a moment. Heavy work that nobody is
 * waiting for can wait for that. The moment is longer than the gap between two
 * flicks of a finger: at 180ms the work began in that gap and met the next flick.
 */
export const scrolling = () => performance.now() - last < 350;

/** Resolves once the page stands still. For what arrives in the middle of a scroll, like a download, and would open a canvas. */
export async function rested() {
  while (scrolling()) await new Promise((resolve) => setTimeout(resolve, 60));
}
