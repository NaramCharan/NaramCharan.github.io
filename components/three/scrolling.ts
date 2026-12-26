let last = -Infinity;
if (typeof window !== "undefined") addEventListener("scroll", () => void (last = performance.now()), { passive: true });

/** True until the page has stood still for a moment. Heavy work that nobody is waiting for can wait for that. */
export const scrolling = () => performance.now() - last < 180;
