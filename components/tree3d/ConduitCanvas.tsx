"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode, type EffectComposer as Composer } from "postprocessing";
import Pace from "../three/Pace";
import Warm from "../three/Warm";
import { isTouch, movingPace, useSharpness } from "../three/effort";
import Conduit from "./Conduit";
import { conduit } from "./signal";
import { PX, type Layout } from "./useLayout";

const DISTANCE = 13;
const NEAR = 8;
const FAR = 22;

/**
 * A view camera with lens shift. The page's plane (z = 0) always lands exactly
 * on the pixels it was measured from, so tubes meet their boxes at any width,
 * while the eye itself stands above and follows the scroll: whatever sits in
 * front of or behind the page slides against it. It also sets the pace: only
 * drifting gas is left to see while nothing builds, strikes, pulses or scrolls.
 */
function Eye({ layout, paceRef }: { layout: Layout; paceRef: RefObject<number> }) {
  const top = useRef(0);
  useFrame(({ camera, gl }) => {
    const rect = gl.domElement.getBoundingClientRect();
    const { build, lit, pulse } = conduit;
    paceRef.current = rect.top !== top.current || build < 1 || lit < 1 || (pulse > -0.15 && pulse < 1.35) ? movingPace() : 2;
    top.current = rect.top;
    const below = (rect.top + rect.height / 2 - window.innerHeight / 2) / PX;
    const x = 0;
    const y = -layout.height / 2 + 3.4 + Math.max(-3.4, Math.min(5, below * 0.7));
    const k = NEAR / DISTANCE;
    const half = layout.width / 2;
    camera.position.set(x, y, DISTANCE);
    camera.rotation.set(0, 0, 0);
    camera.projectionMatrix.makePerspective((-half - x) * k, (half - x) * k, -y * k, (-layout.height - y) * k, NEAR, FAR);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }, -1);
  return null;
}

/**
 * Tells the page when there is something to look at, redraws a still scene
 * when it changes, and leaves the shadow map alone while nothing moves in it.
 */
function Drawn({ onDrawn, redraw }: { onDrawn: () => void; redraw: string }) {
  const invalidate = useThree((s) => s.invalidate);
  const frames = useRef(0);
  const shadows = useRef("");
  useFrame(({ gl }) => {
    frames.current += 1;
    if (frames.current < 3) invalidate();
    else if (frames.current === 3) onDrawn();
    const pose = `${Math.min(frames.current, 3)}${conduit.build}${redraw}`;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = pose !== shadows.current;
    shadows.current = pose;
  });
  useEffect(() => invalidate(), [invalidate, redraw]);
  return null;
}

export default function ConduitCanvas({
  layout,
  running,
  still,
  onDrawn,
}: {
  layout: Layout;
  running: boolean;
  still: boolean;
  onDrawn: () => void;
  /** For the stand-in in ConduitStage, when this file can't be fetched. */
  onFail: () => void;
}) {
  const [touch] = useState(isTouch);
  const sharpness = useSharpness(touch ? 1.5 : 1.75);
  const composer = useRef<Composer>(null);
  const pace = useRef(1);
  const [warm, setWarm] = useState(false);
  return (
    <Canvas
      className="!absolute inset-y-0"
      style={{ pointerEvents: "none", width: layout.width * PX, left: `calc(50% - ${(layout.width * PX) / 2}px)` }}
      camera={{ manual: true, near: NEAR, far: FAR, position: [0, 0, DISTANCE] }}
      frameloop={warm && running ? "demand" : "never"}
      dpr={[1, sharpness]}
      resize={{ scroll: false }}
      shadows="percentage"
      gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
    >
      <Pace pace={pace} running={warm && running && !still} />
      <Eye layout={layout} paceRef={pace} />
      <Drawn onDrawn={onDrawn} redraw={`${warm}${running}${still}${JSON.stringify(layout)}`} />

      <directionalLight
        position={[-2.6, 4.4, 8]}
        intensity={2.4}
        color="#fff3e4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.012}
      >
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 4, -5, 1, 16]} />
      </directionalLight>
      <directionalLight position={[5, -2, 3]} intensity={0.7} color="#58c7de" />
      <directionalLight position={[-2, -6, -6]} intensity={1} color="#3fa6bd" />

      <EffectComposer ref={composer} multisampling={4}>
        <Bloom intensity={0.8} luminanceThreshold={1} luminanceSmoothing={0.3} mipmapBlur levels={touch ? 6 : 8} radius={0.6} />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>

      <Conduit layout={layout}>
        <Warm composer={composer} onWarm={() => setWarm(true)}>
          {/* The hero's studio: long softboxes give turned metal its sweeping highlights. */}
          <Environment resolution={512} frames={1}>
            <Lightformer intensity={5} color="#f4fbff" position={[-1.5, 5, 4]} rotation-x={Math.PI / 3} scale={[9, 1.1, 1]} />
            <Lightformer intensity={2.2} color="#dff6ff" position={[-6, 1, 3]} rotation-y={Math.PI / 2.4} scale={[1.2, 7, 1]} />
            <Lightformer intensity={2.6} color="#37cfe8" position={[6, 0, 3]} rotation-y={-Math.PI / 2.4} scale={[1.6, 6, 1]} />
            <Lightformer intensity={2} color="#ffb765" position={[-3, -5, 3]} rotation-x={-Math.PI / 3} scale={[5, 1, 1]} />
            <Lightformer intensity={0.5} color="#b9dbe8" position={[0, 1.5, 10]} scale={[14, 8, 1]} />
            {/* Behind and above: a rim along the top of everything. */}
            <Lightformer intensity={3.2} color="#cfeefa" position={[0, 5, -5.5]} scale={[14, 1.6, 1]} />
            {/* The eye stands above the page, so upright faces mirror what is low in front. */}
            <Lightformer intensity={0.9} color="#a9d3e2" position={[-3, -4.2, 8]} rotation-x={-Math.PI / 7} scale={[8, 1.6, 1]} />
          </Environment>
        </Warm>
      </Conduit>
    </Canvas>
  );
}
