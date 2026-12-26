"use client";

import { useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { useHelmet } from "./context";
import { lockIn, win } from "./timeline";

type V3 = [number, number, number];

/**
 * One piece of the helmet. It starts at `from`/`spin` and moves to its place
 * across the window `at` (in scroll progress), locking in with an overshoot.
 * Before its window it drifts slightly; after it, it is locked.
 */
export default function Part({
  id,
  at,
  from,
  spin,
  children,
}: {
  id: string;
  at: [number, number];
  from: V3;
  spin: V3;
  children: ReactNode;
}) {
  const { progressRef, reduced, spread } = useHelmet();
  const inner = useRef<Group>(null);
  // Deterministic per-part phase for the idle drift (no Math.random).
  const seed = useMemo(() => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7), [id]);

  useFrame(({ clock }) => {
    const g = inner.current;
    if (!g) return;
    const t = win(progressRef.current, at[0], at[1]);
    const k = t <= 0 ? 0 : t >= 1 ? 1 : lockIn(t);
    const r = (1 - k) * spread; // residual offset (goes slightly negative on overshoot)
    const drift = reduced || t >= 1 ? 0 : Math.sin(clock.elapsedTime * 0.9 + seed) * 0.018 * (1 - t);
    g.position.set(from[0] * r, from[1] * r + drift, from[2] * r);
    const q = 1 - k; // rotation residual is not spread-scaled
    g.rotation.set(spin[0] * q, spin[1] * q + drift * 2, spin[2] * q);
  });

  return <group ref={inner} name={id}>{children}</group>;
}
