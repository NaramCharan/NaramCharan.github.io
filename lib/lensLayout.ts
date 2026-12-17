/**
 * Where the hero's glasses sit on screen, in CSS pixels.
 *
 * The 3D frame (reactor3d/Specs.tsx) and the text on its left lens
 * (IntroDashboard) both read this, so they line up at any size, and the text
 * is already in place before the 3D has loaded.
 */

const NAV = 68;

/** Frame measurements, in the model's own units. `drop`: the text sits this far below centre, clear of the header. */
export const LENS = { x: 0.9, width: 1.3, height: 1.1, rim: 0.1, drop: 0.04 };
const SPAN = 2 * (LENS.x + LENS.width / 2 + LENS.rim);

export function lensLayout(width: number, height: number) {
  const usable = height - NAV;
  // Too narrow for two lenses: look through one, with its rim above and below.
  // Matches the max-aspect-ratio: 11/10 queries in IntroDashboard.
  const solo = width / height < 1.1;
  const unit = solo ? (usable * 0.86) / (LENS.height + LENS.rim * 2) : Math.min((width * 1.04) / SPAN, usable / 1.5);
  const y = NAV + usable * (solo ? 0.47 : 0.505);
  return {
    solo,
    /** CSS pixels per model unit. */
    unit,
    /** Screen position of the frame's centre. */
    x: solo ? width / 2 + LENS.x * unit : width / 2,
    y,
    /** The readable area of the lens that carries the text. */
    panel: {
      x: solo ? width / 2 : width / 2 - LENS.x * unit,
      y: y + LENS.drop * unit,
      width: Math.min(LENS.width * unit * 0.88, width - 40),
      height: LENS.height * unit * 0.8,
    },
  };
}
