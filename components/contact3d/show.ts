/**
 * What the projector is doing right now. One object, advanced once a frame by
 * the Director in HoloCanvas and read by every part of the scene.
 */
export type Show = {
  /** The machine's parts are in place and joined. */
  built: boolean;
  /** Seconds on the scene's own clock; stands still while off screen. */
  t: number;
  /** Seconds since the core struck, or -1 before that. */
  core: number;
  /** Seconds since the light began to travel outward, or -1 before that. */
  spread: number;
  /** Seconds since the last press on "Copy email". */
  pulse: number;
  /** How far up the beam has climbed, 0..1. */
  beam: number;
  /** How far up the scan ring is, 0..1, or -1 while it waits. */
  scan: number;
};

/** What the scene needs from the page, in scene units. The panel stands on the reactor's centre line. */
export type Panel = { half: number; bottom: number };

/** ms from the core striking to the beam reaching the terminal; the terminal waits this long. */
export const BEAM_ARRIVES = 950;

/** Radius the light travels per second as the reactor ignites. */
const SPEED = 2.1;
/** The same for a pulse, which is much faster. */
const PULSE_SPEED = 7;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;

/** Strikes, overshoots, settles. */
const strike = (age: number) => (age < 0 ? 0 : clamp(age / 0.16) * (1 + 1.3 * Math.exp(-age * 3.2)));

/** How brightly a light burns, given its distance from the core. 1 is its resting level. */
export function glowAt(show: Show, reach: number) {
  if (show.core < 0) return 0;
  const inner = reach < 0.5;
  let level = inner ? strike(show.core) : show.spread < 0 ? 0 : strike(show.spread - (reach - 0.4) / SPEED);
  // The core catches on the third try.
  if (inner && show.core < 0.3) level *= Math.sin(show.core * 62) > -0.2 ? 1 : 0.15;
  const age = show.pulse - reach / PULSE_SPEED;
  return age > 0 ? level * (1 + 2.4 * clamp(age / 0.05) * Math.exp(-age * 5)) : level;
}

/** Where the pulse is on its way up the beam: 0 at the core, 1 at the terminal. */
export const pulseHeight = (show: Show) => (show.pulse - 0.1) / 0.55;
