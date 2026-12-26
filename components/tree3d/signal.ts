/**
 * What the choreography in MLTree tells the 3D conduit. anime.js writes these
 * numbers, the canvas reads them every frame. The resting values are the
 * finished machine: built, lit, no pulse on its way.
 */
export const conduit = {
  /** 0 = parts flying apart, 1 = locked together. */
  build: 1,
  /** How far the gas has ignited along PATH. */
  lit: 1,
  /** Where the pulse is along PATH. It may be before the start or past the end. */
  pulse: -1,
};

/** The light's route from the root (0) to the branch headers (1). */
export const PATH = { core: 0.04, stem: [0.1, 0.24], hub: 0.3, arm: [0.34, 1] } as const;

export function restConduit() {
  Object.assign(conduit, { build: 1, lit: 1, pulse: -1 });
}

let drawn = false;
const waiting = new Set<() => void>();

/** The canvas reports its first finished frame here (and, on unmount, that it is gone). */
export function markDrawn(is: boolean) {
  drawn = is;
  if (!is) return;
  waiting.forEach((run) => run());
  waiting.clear();
}

/** Run once the machine is on screen: now, or when a slow connection has delivered it. Returns a cancel. */
export function whenDrawn(run: () => void) {
  if (drawn) run();
  else waiting.add(run);
  return () => void waiting.delete(run);
}
