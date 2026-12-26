/** Everything about the helmet is a pure function of scroll progress, 0 to 1. */

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Local 0..1 progress of `p` inside the window [a, b]. */
export const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

export const smooth = (t: number) => t * t * (3 - 2 * t);

/** Ease-out with overshoot: the piece travels past its socket and settles
 *  back, which reads as a mechanical lock-in rather than a soft landing. */
export const lockIn = (t: number, s = 1.35) => {
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};

/** The model is normalised to this height, in world units, centred on the origin. */
export const HEIGHT = 2.04;
