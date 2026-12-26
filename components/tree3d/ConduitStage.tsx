"use client";

import dynamic from "next/dynamic";
import { useEffect, type RefObject } from "react";
import Still from "../Still";
import { useStills } from "../three/useStills";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import { useLayout } from "./useLayout";

const ConduitCanvas = dynamic(() => import("./ConduitCanvas").catch(() => ({ default: CanvasMissing })), { ssr: false });

/** The download failed: the page's line drawing takes over. */
function CanvasMissing({ onFail }: { onFail: () => void }) {
  useEffect(onFail, [onFail]);
  return null;
}

/**
 * Where the 3D conduit lives: a layer over the top of the tree, wider than the
 * machine so that no glow is ever cut off. Without WebGL the page has a line
 * drawing. A phone shows a picture of the machine: down there the root plate
 * and the hub have one size, so one picture fits.
 */
export default function ConduitStage({
  host,
  mounted,
  visible,
  drawn,
  onDrawn,
  onFail,
}: {
  host: RefObject<HTMLDivElement | null>;
  /** From useStage. */
  mounted: boolean;
  visible: boolean;
  drawn: boolean;
  onDrawn: () => void;
  onFail: () => void;
}) {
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
      data-machine
      className={`pointer-events-none absolute -inset-x-4 -bottom-12 -top-14 transition-opacity duration-500 sm:-inset-x-6 ${drawn ? "" : "opacity-0"}`}
    >
      <Still name="conduit" wide="conduit-wide" className="absolute top-0 left-1/2 hidden h-full w-auto max-w-none -translate-x-1/2 stills:block" />
      {mounted && layout && <ConduitCanvas layout={layout} running={running} still={still} onDrawn={onDrawn} onFail={onFail} />}
    </div>
  );
}
