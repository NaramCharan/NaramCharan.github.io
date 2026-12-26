/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js objects outside React rendering. */
"use client";

import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping } from "@react-three/postprocessing";
import { Effect, ToneMappingMode, type EffectComposer as Composer } from "postprocessing";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Pace from "../three/Pace";
import Warm from "../three/Warm";
import WatchFrameRate from "../three/WatchFrameRate";
import { prepareGeometry } from "./parts";
import Reactor3D from "./Reactor3D";

gsap.registerPlugin(ScrollTrigger);

const FOV = 42;
const FAR = 9.2; // camera distance
const TALL = 2 * FAR * Math.tan(((FOV / 2) * Math.PI) / 180); // scene units from top to bottom of the stage
const BUILD = 0.28; // before this only a few faint parts show, in the corners
const SETTLED = 0.86; // from here on the arms are gone and the reactor is parked above the name

/** The stage's soft dark corners, measured on the whole stage even while the canvas covers a part of it. */
class Vignette extends Effect {
  constructor() {
    super(
      "StageVignette",
      /* glsl */ `
      uniform vec4 box;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float d = distance(box.xy + uv * box.zw, vec2(0.5));
        outputColor = vec4(inputColor.rgb * smoothstep(0.8, 0.22372, d * 0.9), inputColor.a);
      }`,
      { uniforms: new Map([["box", new THREE.Uniform(new THREE.Vector4(0, 0, 1, 1))]]) },
    );
  }
}

/** Where the settled reactor and its glow are, in CSS px: x, y, width, height. Even at fractional sharpness it falls on whole pixels. */
function parkedBox(width: number, height: number) {
  const unit = height / TALL;
  const at = (units: number, middle: number, limit: number) => Math.min(limit, Math.max(0, Math.round((middle + units * unit) / 4) * 4));
  const x = at(-2.2, width / 2, width);
  const y = at(-3.2, height / 2, height);
  return [x, y, at(2.2, width / 2, width) - x, at(1.3, height / 2, height) - y];
}

const size2 = new THREE.Vector2();

/**
 * Spends frames and pixels only where something shows. Every pass runs over
 * the whole canvas, so when the reactor is parked the canvas shrinks to it:
 * a quarter of the pixels, the same picture (the stage behind has the same
 * background, see IntroDashboard).
 */
function Thrift({
  progress,
  pace,
  composer,
  vignette,
  onDrawn,
}: {
  progress: RefObject<number>;
  pace: RefObject<number>;
  composer: RefObject<Composer | null>;
  vignette: Vignette;
  onDrawn: () => void;
}) {
  const last = useRef({ p: -1, still: 0, small: false, sharpness: 0, drawn: false });
  useFrame(({ gl, camera, size, viewport }) => {
    const s = last.current;
    const p = progress.current;
    // Before the build a frame is drawn only when the page scrolls (which sets `pace` to 1); after it the reactor drifts.
    pace.current = p < BUILD ? Infinity : p !== s.p ? 1 : 2;
    s.still = p === s.p ? s.still + 1 : 0;
    s.p = p;
    if (!s.drawn) onDrawn();
    s.drawn = true;

    const target = composer.current;
    if (!target) return;
    // New buffers can cost a frame, so it shrinks once the scroll has rested, never on the way past.
    s.small = p > SETTLED && (s.small || s.still > 10);
    const [x, y, width, height] = s.small ? parkedBox(size.width, size.height) : [0, 0, size.width, size.height];
    // Over the whole stage 1.75 can't be told from 2 and saves a quarter of the pixels.
    const sharpness = Math.min(viewport.dpr, s.small ? 2 : 1.75);
    gl.getSize(size2);
    if (size2.x === width && size2.y === height && s.sharpness === sharpness && gl.getPixelRatio() === sharpness) return;
    s.sharpness = sharpness;
    gl.setPixelRatio(sharpness);
    target.inputBuffer.resolveDepthBuffer = false; // nothing reads it
    target.setSize(width, height); // the canvas, and every buffer behind it
    gl.domElement.style.translate = `${x}px ${y}px`;
    (camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, x, y, width, height);
    vignette.uniforms.get("box")!.value.set(x / size.width, 1 - (y + height) / size.height, width / size.width, height / size.height);
  });
  return null;
}

/** Everything in the canvas. Kept apart from the state in HeroCanvas: re-rendering the composer rebuilds its passes. */
const Stage = memo(function Stage({
  progress,
  pace,
  onWarm,
  onDrawn,
}: {
  progress: RefObject<number>;
  pace: RefObject<number>;
  onWarm: () => void;
  onDrawn: () => void;
}) {
  const composer = useRef<Composer>(null);
  const [vignette] = useState(() => new Vignette());
  return (
    <>
      <color attach="background" args={["#05080f"]} />
      <fog attach="fog" args={["#05080f", 10, 22]} />
      {/* Key light, high left. Low enough to rake across the bevels and drop
          the triangle's shadow onto the coils. */}
      <directionalLight
        position={[-3.4, 4.6, 5]}
        intensity={2.4}
        color="#fff3e4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={2.5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      >
        <orthographicCamera attach="shadow-camera" args={[-3.2, 3.2, 3.2, -3.2, 1, 14]} />
      </directionalLight>
      <directionalLight position={[5, -2, 3]} intensity={0.7} color="#58c7de" />
      {/* Rim light from behind and below lifts the casing off the black. */}
      <directionalLight position={[-2, -6, -6]} intensity={1} color="#3fa6bd" />

      <group position={[0, 0.35, 0]}>
        <Reactor3D progress={progress} />
      </group>
      <Thrift progress={progress} pace={pace} composer={composer} vignette={vignette} onDrawn={onDrawn} />

      <EffectComposer ref={composer} multisampling={4}>
        {/* Only real light sources are brighter than 1, so only they bloom. */}
        <Bloom intensity={0.6} luminanceThreshold={1} luminanceSmoothing={0.3} mipmapBlur radius={0.62} />
        <primitive object={vignette} />
        {/* Rolls bright light off to white instead of clipping it to flat cyan. */}
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>

      <Warm draw composer={composer} onWarm={onWarm}>
        {/* Studio softboxes: long strips give turned metal its sweeping highlights. */}
        <Environment resolution={512} frames={1}>
          <Lightformer intensity={5} color="#f4fbff" position={[-1.5, 5, 4]} rotation-x={Math.PI / 3} scale={[9, 1.1, 1]} />
          <Lightformer intensity={2.2} color="#dff6ff" position={[-6, 1, 3]} rotation-y={Math.PI / 2.4} scale={[1.2, 7, 1]} />
          <Lightformer intensity={2.6} color="#37cfe8" position={[6, 0, 3]} rotation-y={-Math.PI / 2.4} scale={[1.6, 6, 1]} />
          <Lightformer intensity={2} color="#ffb765" position={[-3, -5, 3]} rotation-x={-Math.PI / 3} scale={[5, 1, 1]} />
          {/* Dim wall behind the camera, so faces turned to you aren't black. */}
          <Lightformer intensity={0.5} color="#b9dbe8" position={[0, 1.5, 10]} scale={[14, 8, 1]} />
        </Environment>
      </Warm>
    </>
  );
});

/**
 * Client-only WebGL hero (WebGL can't SSR). One ScrollTrigger on the pinned
 * #top track writes 0..1 into `progress`, which the reactor reads in useFrame.
 * The page's own overlays follow the same scroll in IntroDashboard and never
 * wait for this. `onReady` fires once the first frame is on the canvas.
 */
export default function HeroCanvas({
  trackId = "top",
  visible,
  onReady,
}: {
  trackId?: string;
  /** Reading the project sections should not keep a WebGL/postprocessing loop running. */
  visible: boolean;
  onReady: () => void;
  /** For the stand-in in IntroDashboard, when this file can't be fetched. */
  onFail: () => void;
}) {
  const progress = useRef(0);
  const pace = useRef(1);
  const [built, setBuilt] = useState(false);
  const [warm, setWarm] = useState(false);
  const [onWarm] = useState(() => () => setWarm(true));
  const ready = useRef(onReady);
  const [onDrawn] = useState(() => () => ready.current());
  // Full sharpness up to 2x; a GPU that can't hold its frame rate steps down.
  const [sharpness, setSharpness] = useState(2);

  useEffect(() => {
    let gone = false;
    prepareGeometry().then(() => !gone && setBuilt(true));
    return () => void (gone = true);
  }, []);

  useEffect(() => {
    const track = document.getElementById(trackId);
    if (!track) return;
    const follow = (self: ScrollTrigger) => {
      progress.current = self.progress;
      pace.current = 1;
    };
    const st = ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", scrub: true, onUpdate: follow });
    follow(st);
    return () => st.kill();
  }, [trackId]);

  if (!built) return null;
  const running = warm && visible;

  return (
    <Canvas
      className="!absolute inset-0"
      camera={{ position: [0, 0, FAR], fov: FOV }}
      frameloop={running ? "demand" : "never"}
      dpr={[1, sharpness]}
      shadows="percentage"
      // The scene renders into the EffectComposer's own target, so anti-aliasing
      // is set there (multisampling), not on the context.
      gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
    >
      <Pace pace={pace} running={running} />
      <Stage progress={progress} pace={pace} onWarm={onWarm} onDrawn={onDrawn} />
      {/* After the stage, so it sees the pace this frame was drawn at. */}
      <WatchFrameRate pace={pace} onSlow={() => setSharpness((s) => Math.max(1, s - 0.25))} />
    </Canvas>
  );
}
