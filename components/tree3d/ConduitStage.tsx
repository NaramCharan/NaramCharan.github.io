"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";
import { useStage } from "../three/useStage";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import { useLayout } from "./useLayout";

// If the download fails, the line drawing simply stays.
const ConduitCanvas = dynamic(() => import("./ConduitCanvas").catch(() => ({ default: () => null })), { ssr: false });

/**
 * Where the 3D conduit lives: a layer over the top of the tree, wider than the
 * machine so that no glow is ever cut off. Until it has drawn (or without
 * WebGL) the page keeps its line drawing.
 */
export default function ConduitStage({ drawn, onDrawn }: { drawn: boolean; onDrawn: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const { mounted, visible } = useStage(host);
  const still = usePrefersReducedMotion();
  const layout = useLayout(host);
  // The first frames are drawn a screen ahead, so shaders are compiled before anyone looks.
  const running = visible || !drawn;
  return (
    <div
      ref={host}
      aria-hidden
      className={`pointer-events-none absolute -inset-x-4 -bottom-12 -top-14 transition-opacity duration-500 sm:-inset-x-6 ${drawn ? "" : "opacity-0"}`}
    >
      {mounted && layout && <ConduitCanvas layout={layout} running={running} still={still} onDrawn={onDrawn} />}
    </div>
  );
}
