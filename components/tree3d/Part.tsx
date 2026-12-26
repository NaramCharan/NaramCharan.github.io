"use client";

import { useRef } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { conduit } from "./signal";

const { clamp, lerp } = THREE.MathUtils;
/** Runs in fast, overshoots a hair, seats. */
const seat = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

type Vec = [number, number, number];
type Props = ThreeElements["group"] & {
  /** When this part travels, as a stretch of `conduit.build`. */
  at: [from: number, to: number];
  /** Where it comes from, and how far it is turned on the way, relative to its seat. */
  from?: Vec;
  turn?: Vec;
  /** For parts modelled in place: the point they grow from. */
  origin?: Vec;
};

/** A piece of the machine that flies in and locks into its seat. */
export default function Part({ at, from = [0, 0, 0], turn = [0, 0, 0], origin, children, ...seatProps }: Props) {
  const ref = useRef<THREE.Group>(null);
  const last = useRef(-1);
  useFrame(() => {
    const g = ref.current;
    const k = clamp((conduit.build - at[0]) / (at[1] - at[0]), 0, 1);
    if (!g || k === last.current) return;
    last.current = k;
    const away = 1 - seat(k);
    g.visible = k > 0;
    // no overshoot in depth, or parts would poke through the plate in front of them
    g.position.set(from[0] * away, from[1] * away, from[2] * Math.max(0, away));
    g.rotation.set(turn[0] * away, turn[1] * away, turn[2] * away);
    g.scale.setScalar(lerp(0.55, 1, Math.min(1, k * 1.6)));
  });
  return (
    <group {...(origin && { position: origin })} {...seatProps}>
      <group ref={ref}>{origin ? <group position={[-origin[0], -origin[1], -origin[2]]}>{children}</group> : children}</group>
    </group>
  );
}
