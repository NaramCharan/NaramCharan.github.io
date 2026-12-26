"use client";

import { createContext, useContext, useMemo, type MutableRefObject, type ReactNode } from "react";

type Ctx = {
  /** Smoothed scroll progress 0..1 (read inside useFrame, never in render). */
  progressRef: MutableRefObject<number>;
  reduced: boolean;
  /** Scales every piece's fly-in offset (tighter on phones). */
  spread: number;
};

const HelmetCtx = createContext<Ctx | null>(null);

export function HelmetProvider({
  progress,
  reduced,
  spread,
  children,
}: {
  progress: MutableRefObject<number>;
  reduced: boolean;
  spread: number;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ progressRef: progress, reduced, spread }), [progress, reduced, spread]);
  return <HelmetCtx.Provider value={value}>{children}</HelmetCtx.Provider>;
}

export function useHelmet() {
  const c = useContext(HelmetCtx);
  if (!c) throw new Error("useHelmet must be used inside <HelmetProvider>");
  return c;
}
