"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import Still from "../Still";
import { useStage } from "../three/useStage";
import { useStills } from "../three/useStills";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import { useLayout } from "./useLayout";

// If the download fails, the line drawing simply stays.
const ConduitCanvas = dynamic(() => import("./ConduitCanvas").catch(() => ({ default: () => null })), { ssr: false });

/**
 * Where the 3D conduit lives: a layer over the top of the tree, wider than the
 * machine so that no glow is ever cut off. Until it has drawn (or without
 * WebGL) the page keeps its line drawing. A phone shows a picture of it: down
 * there the root plate and the hub have one size, so one picture fits.
 */
export default function ConduitStage({ drawn, onDrawn }: { drawn: boolean; onDrawn: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const { mounted, visible } = useStage(host);
  const still = usePrefersReducedMotion();
  const layout = useLayout(host);
  // The first frames are drawn a screen ahead, so shaders are compiled before anyone looks.
  const running = visible || !drawn;
  const stills = useStills();
  useEffect(() => {
    if (stills) onDrawn();
  }, [stills, onDrawn]);
  return (
    <div
      ref={host}
      aria-hidden
      className={`pointer-events-none absolute -inset-x-4 -bottom-12 -top-14 transition-opacity duration-500 sm:-inset-x-6 ${drawn ? "" : "opacity-0"}`}
    >
      <Still name="conduit" wide="conduit-wide" className="absolute top-0 left-1/2 hidden h-full w-auto max-w-none -translate-x-1/2 stills:block" />
      {mounted && layout && <ConduitCanvas layout={layout} running={running} still={still} onDrawn={onDrawn} />}
    </div>
  );
}
