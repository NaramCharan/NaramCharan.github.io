"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import dynamic from "next/dynamic";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import ArcReactorStatic from "../ArcReactorStatic";
import Still from "../Still";
import { useStage } from "../three/useStage";

const HoloCanvas = dynamic(() => import("./HoloCanvas").catch(() => ({ default: CanvasMissing })), { ssr: false });

/** Its code didn't arrive: the drawn reactor takes over. */
function CanvasMissing({ onFail }: { onFail: () => void }) {
  useEffect(onFail, [onFail]);
  return null;
}

/** How far the canvas reaches up behind the terminal, px. The rest of its box ends where the last light does. */
const LIFT = 32;

/**
 * The projector under the contact terminal: the hero's reactor on its back,
 * throwing the terminal up as a hologram. It goes straight after the panel
 * and takes its width, so the light always ends on the panel's lower edge.
 *
 * Without WebGL a drawn reactor lies in its place, and on a phone a picture of
 * the 3D one. While the 3D loads there is nothing: it lights up when it comes.
 * The canvas is pure black where there is no light and is screened onto the
 * page, so it has no visible edge. Its section needs `isolate` and a
 * background for that.
 */
export default function HoloStage({ presses }: { presses: RefObject<number> }) {
  const stage = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLDivElement>(null);
  const still = usePrefersReducedMotion();
  const { mounted, visible, coming } = useStage(stage);
  const [ready, setReady] = useState(false);
  const [landed, setLanded] = useState(false);

  const [failed, setFailed] = useState(false);
  const flat = !ready && (!coming || failed);

  const onReady = useCallback(() => setReady(true), []);
  const onFail = useCallback(() => setFailed(true), []);
  const onLand = useCallback((strength: number) => {
    setLanded(true);
    edge.current?.animate([{ filter: `brightness(${1 + strength * 2})`, opacity: 1 }, {}], { duration: 900, easing: "ease-out" });
    if (strength < 1) return;
    stage.current?.previousElementSibling?.animate(
      [{ borderColor: "rgba(125,231,245,0.8)", boxShadow: "0 0 70px -8px rgba(34,211,238,0.6)" }, {}],
      { duration: 1100, easing: "ease-out" },
    );
  }, []);

  return (
    <div
      ref={stage}
      aria-hidden
      data-projector={ready && !still ? "ready" : undefined}
      className="pointer-events-none relative h-(--h) [--h:204px] sm:[--h:280px] lg:[--h:clamp(280px,44svh,365px)]"
    >
      {/* where the light meets the panel */}
      <div
        ref={edge}
        className={`absolute inset-x-3 -top-px z-10 transition-opacity duration-500 ${flat || still || landed ? "opacity-70" : "opacity-0"}`}
      >
        <div className="h-px bg-linear-to-r from-transparent via-cyan-bright to-transparent" />
        <div className="absolute inset-x-[8%] -top-1 h-2 bg-[radial-gradient(closest-side,rgba(125,231,245,0.55),transparent)]" />
      </div>

      <div data-beam className="absolute bottom-[calc(var(--h)*-0.36)] left-1/2 -z-10 hidden w-max -translate-x-1/2 stills:block" style={{ top: -LIFT }}>
        <Still name="projector" wide="projector-wide" className="h-full w-auto max-w-none" />
      </div>
      {flat && (
        <div className="stills:hidden">
          <div className="absolute top-[42%] left-1/2 -z-10 h-[105%] w-[calc(var(--h)*3.6)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgba(34,211,238,0.16),transparent)]" />
          <div className="absolute top-[42%] left-1/2 -z-10 size-[calc(var(--h)*2.5)] -translate-x-1/2 -translate-y-1/2 opacity-85 [perspective:calc(var(--h)*6.5)] [&_svg]:max-h-none">
            <div className="size-full [transform:rotateX(74deg)]">
              <ArcReactorStatic />
            </div>
          </div>
          <div className="absolute inset-x-0 top-0 -z-10 h-[42%] bg-linear-to-b from-cyan/20 to-cyan/5 [clip-path:polygon(0_0,100%_0,60%_100%,40%_100%)]" />
        </div>
      )}
      {mounted && (
        <div
          className={`absolute bottom-[calc(var(--h)*-0.36)] left-1/2 -z-10 w-screen max-w-[1800px] -translate-x-1/2 mix-blend-screen transition-opacity duration-500 ${ready ? "" : "opacity-0"}`}
          style={{ top: -LIFT }}
        >
          <HoloCanvas
            stage={stage}
            lift={LIFT}
            presses={presses}
            still={still}
            running={visible || !ready} // draw once out of sight, so shaders compile before anyone looks
            onReady={onReady}
            onLand={onLand}
            onFail={onFail}
          />
        </div>
      )}
    </div>
  );
}
