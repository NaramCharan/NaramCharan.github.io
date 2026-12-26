import type { SkillSystem } from "@/lib/content";
import * as THREE from "three";

export type Kind = SkillSystem["icon"];

/** Seconds into the build when the last part has locked and the light strikes. */
export const LIT = 1.15;

/**
 * One emblem's live state. The stage writes it once per frame; the emblem's
 * parts read it. Plain mutable objects, so nothing re-renders React.
 */
export type Slot = {
  kind: Kind;
  /** Seconds since the card arrived. The parts assemble over 0..LIT. */
  age: number;
  /** Seconds since the page's stage started, for slow loops. */
  time: number;
  /** 0..1, eased: the pointer is on the card. */
  hover: number;
  /** Extra turn on top of the emblem's resting pose, eased. */
  yaw: number;
  pitch: number;
  /** Where the two shared lights sit inside the emblem, and how bright they are. */
  cyan: { at: THREE.Vector3; power: number };
  gold: { at: THREE.Vector3; power: number };
};

export const createSlot = (kind: Kind): Slot => ({
  kind,
  age: 0,
  time: 0,
  hover: 0,
  yaw: 0,
  pitch: 0,
  cyan: { at: new THREE.Vector3(), power: 0 },
  gold: { at: new THREE.Vector3(), power: 0 },
});
