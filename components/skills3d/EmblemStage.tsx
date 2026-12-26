"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from "postprocessing";
import * as THREE from "three";
import Warm from "../three/Warm";
import { isDue, isTouch, onScreenFrame, useSharpness } from "../three/effort";
import Database from "./Database";
import DecisionTree from "./DecisionTree";
import FeaturePyramid from "./FeaturePyramid";
import Terminal from "./Terminal";
import { buildMetals, scrap } from "./kit";
import { createSlot, LIT, type Slot } from "./slot";

/**
 * All four emblems from one WebGL context. The WebGL canvas is one emblem in
 * size and never shown: every frame it draws each emblem on screen in turn and
 * copies the picture into the 2D canvas inside that card. So an emblem is part
 * of its card: it scrolls, tilts and fades with it and cannot lag behind, and
 * a tall phone column costs no more than the one or two emblems in view.
 */

const FOV = 26;
/** Half the height of the picture in scene units; the emblems reach about 1.2. */
const REACH = 1.52;

/**
 * Light outside the metal has colour but no alpha yet. Give it as much as it
 * is bright, so the glow lies over the card instead of ending at the outline.
 */
class GlowAlpha extends Effect {
  constructor() {
    super(
      "GlowAlpha",
      /* glsl */ `
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float light = clamp(max(inputColor.r, max(inputColor.g, inputColor.b)), 0.0, 1.0);
        outputColor = vec4(inputColor.rgb, max(inputColor.a, pow(light, 1.0 / 2.2)));
      }`,
      { blendFunction: BlendFunction.SRC },
    );
  }
}

/** The studio's walls: dim, lighter overhead and front left, so no flat face mirrors pure black. */
const WALLS = {
  side: THREE.BackSide,
  depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    varying vec3 vDir;
    void main() {
      vec3 d = normalize(vDir);
      vec3 wall = mix(vec3(0.025, 0.045, 0.065), vec3(0.24, 0.33, 0.4), smoothstep(-0.7, 0.9, d.y));
      wall += vec3(0.42, 0.51, 0.58) * pow(max(dot(d, normalize(vec3(-0.75, -0.2, 0.62))), 0.0), 5.0);
      wall += vec3(0.1, 0.42, 0.5) * pow(max(dot(d, normalize(vec3(0.85, 0.05, 0.5))), 0.0), 4.0);
      gl_FragColor = vec4(wall, 1.0);
    }`,
};

/**
 * The reactor's studio: long softboxes give machined metal its sweeping
 * highlights. Warm compiles the softboxes; the walls have a shader of their
 * own, so they go first (a layout effect runs before Warm's).
 */
function Studio({ composer, onWarm }: { composer: RefObject<EffectComposer | null>; onWarm: () => void }) {
  const { gl, camera } = useThree();
  const walls = useMemo(() => new THREE.ShaderMaterial(WALLS), []);
  useLayoutEffect(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    gl.setRenderTarget(target);
    gl.compile(new THREE.Mesh(new THREE.PlaneGeometry(), walls), camera);
    gl.setRenderTarget(null);
    target.dispose();
    return () => walls.dispose();
  }, [gl, camera, walls]);
  return (
    <Warm composer={composer} onWarm={onWarm}>
      <Environment resolution={256} frames={1}>
        <mesh scale={30} renderOrder={-1} material={walls}>
          <sphereGeometry args={[1, 32, 24]} />
        </mesh>
        <Lightformer intensity={5} color="#f4fbff" position={[-1.5, 5, 4]} rotation-x={Math.PI / 3} scale={[9, 1.1, 1]} />
        <Lightformer intensity={2.6} color="#dff6ff" position={[-6, 0, 3.4]} rotation-y={Math.PI / 2.4} scale={[2.2, 9, 1]} />
        <Lightformer intensity={2.8} color="#37cfe8" position={[6, 0, 3]} rotation-y={-Math.PI / 2.4} scale={[1.6, 6, 1]} />
        <Lightformer intensity={2} color="#ffb765" position={[-3, -5, 3]} rotation-x={-Math.PI / 3} scale={[5, 1, 1]} />
        {/* Faces turned to you: a dim wall with a soft window in its upper left. */}
        <Lightformer intensity={0.7} color="#b9dbe8" position={[0, 1.5, 10]} scale={[14, 8, 1]} />
        <Lightformer intensity={1.9} color="#eaf6ff" position={[-3, 3.4, 8]} scale={[6, 3.4, 1]} target={[0, 0, 0]} />
      </Environment>
    </Warm>
  );
}

type View = {
  slot: Slot;
  emblem: HTMLElement;
  panel: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  onScreen: boolean;
  drawn: boolean;
  /** The frame it was last drawn in. */
  at: number;
  hovered: boolean;
  /** Turned enough this frame to need every frame drawn. */
  turning: boolean;
  /** Pointer from the emblem's centre, -1..1. */
  x: number;
  y: number;
};

const EMBLEMS = [
  { kind: "brain", Parts: FeaturePyramid },
  { kind: "circuit", Parts: DecisionTree },
  { kind: "data", Parts: Database },
  { kind: "engine", Parts: Terminal },
] as const;

function Emblems({
  grid,
  reduced,
  composerRef,
  warm,
  children,
}: {
  grid: HTMLElement;
  reduced: boolean;
  composerRef: RefObject<EffectComposer | null>;
  warm: boolean;
  /** What needs all four emblems in the scene. */
  children: ReactNode;
}) {
  const { gl, scene, camera, size, viewport, invalidate } = useThree();
  const [built, setBuilt] = useState(0);
  // One emblem per task: cutting all that metal in one go would hold up the scroll.
  useEffect(() => {
    if (built === EMBLEMS.length) return;
    const next = setTimeout(() => setBuilt(built + 1));
    return () => clearTimeout(next);
  }, [built]);
  const metals = useMemo(() => buildMetals(), []);
  useEffect(() => () => scrap(metals), [metals]);
  const slots = useMemo(() => EMBLEMS.map((e) => createSlot(e.kind)), []);
  const poses = useRef<(THREE.Group | null)[]>([]);
  const cyan = useRef<THREE.PointLight>(null);
  const gold = useRef<THREE.PointLight>(null);
  const views = useRef<View[]>([]);
  const lost = useRef(false);

  /* ── connect to the cards ── */
  useEffect(() => {
    const listening = new AbortController();
    const signal = listening.signal;
    const byCanvas = new Map<Element, View>();
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => (byCanvas.get(e.target)!.onScreen = e.isIntersecting)),
      { rootMargin: "40px 0px" },
    );
    views.current = slots.flatMap((slot) => {
      const emblem = grid.querySelector<HTMLElement>(`[data-emblem="${slot.kind}"]`);
      const panel = emblem?.closest<HTMLElement>(".hud-panel");
      const canvas = emblem?.querySelector("canvas");
      const ctx = canvas?.getContext("2d");
      if (!emblem || !panel || !canvas || !ctx) return [];
      const view: View = { slot, emblem, panel, canvas, ctx, onScreen: false, drawn: false, at: 0, hovered: false, turning: true, x: 0, y: 0 };
      byCanvas.set(canvas, view);
      io.observe(canvas);
      panel.addEventListener(
        "pointermove",
        (e) => {
          if (e.pointerType !== "mouse") return;
          const r = emblem.getBoundingClientRect();
          view.hovered = true;
          view.x = THREE.MathUtils.clamp((e.clientX - r.left - r.width / 2) / 320, -1, 1);
          view.y = THREE.MathUtils.clamp((e.clientY - r.top - r.height / 2) / 240, -1, 1);
        },
        { signal },
      );
      panel.addEventListener("pointerleave", () => void (view.hovered = false), { signal });
      return [view];
    });
    // If the GPU drops the context, the flat icons come back for good.
    const onLost = () => {
      lost.current = true;
      views.current.forEach(retire);
    };
    gl.domElement.addEventListener("webglcontextlost", onLost, { signal });
    invalidate();
    return () => {
      listening.abort();
      io.disconnect();
      views.current.forEach(retire);
      views.current = [];
    };
  }, [gl, grid, slots, invalidate]);

  /* ── light and glass ── */
  useEffect(() => {
    const c = new EffectComposer(gl, { multisampling: 4, frameBufferType: THREE.HalfFloatType });
    c.addPass(new RenderPass(scene, camera));
    const finish = new EffectPass(
      camera,
      // Only real light sources are brighter than 1, so only they bloom.
      new BloomEffect({ intensity: 0.6, luminanceThreshold: 1, luminanceSmoothing: 0.3, mipmapBlur: true, radius: 0.6, levels: isTouch() ? 5 : 6 }),
      new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
      new GlowAlpha(),
    );
    finish.dithering = true;
    c.addPass(finish);
    composerRef.current = c;
    return () => {
      c.dispose();
      composerRef.current = null;
    };
  }, [gl, scene, camera, composerRef]);

  useEffect(() => {
    composerRef.current?.setSize(size.width, size.height);
    views.current.forEach((v) => (v.drawn = false));
    invalidate();
  }, [size, viewport.dpr, reduced, warm, composerRef, invalidate]);

  /* ── move: runs before the parts read their slot ── */
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const height = window.innerHeight;
    views.current.forEach((v, i) => {
      const { slot } = v;
      slot.time = state.clock.elapsedTime;
      if (reduced) {
        slot.age = 99;
        return;
      }
      const waiting = v.panel.hasAttribute("data-await");
      // A card that was already on screen isn't taken apart: only its light strikes.
      if (!waiting && !v.drawn && slot.age === 0) slot.age = LIT - 0.1;
      if (!v.onScreen) return;
      if (!waiting) slot.age += dt;
      const r = v.canvas.getBoundingClientRect();
      const scroll = THREE.MathUtils.clamp((r.top + r.height / 2) / height, 0, 1) - 0.5;
      const sway = Math.sin(slot.time * 0.45 + i * 1.7);
      const near = v.hovered ? 1 : 0;
      const before = slot.yaw;
      slot.hover = THREE.MathUtils.damp(slot.hover, near, 6, dt);
      slot.yaw = THREE.MathUtils.damp(slot.yaw, scroll * 0.9 + sway * 0.09 + near * v.x * 0.42, 5, dt);
      slot.pitch = THREE.MathUtils.damp(slot.pitch, scroll * -0.18 + Math.cos(slot.time * 0.37 + i) * 0.035 + near * v.y * 0.26, 5, dt);
      v.turning = Math.abs(slot.yaw - before) > 0.0015;
    });
  }, -1);

  /* ── draw the emblems on screen, one after another ── */
  const frame = useRef(0);
  const last = useRef(-Infinity);
  const [perFrame] = useState(() => (isTouch() ? 1 : 2));
  useFrame((_, delta) => {
    const c = composerRef.current;
    if (!c || lost.current) return;
    const now = performance.now();
    if (!reduced) {
      onScreenFrame(now);
      if (!isDue(now - last.current, 1)) return;
    }
    last.current = now;
    frame.current++;
    const source = gl.domElement;
    // Off-screen emblems are drawn once, one a frame, so they arrive in their card instead of fading in over the flat icon.
    const early = views.current.find((v) => !v.drawn && !v.onScreen);
    // The ones that have waited longest go first, so four in view cost no more than two.
    const due = views.current
      .filter((v) => {
        if (!v.onScreen) return v === early || (reduced && !v.drawn);
        // At rest an emblem only drifts: every other frame is plenty, and halves the work.
        const atRest = v.drawn && v.slot.age > LIT + 2 && !v.hovered && !v.turning;
        return frame.current - v.at > (atRest ? 1 : 0);
      })
      .sort((a, b) => a.at - b.at);
    (reduced ? due : due.slice(0, perFrame)).forEach((v) => {
      const index = slots.indexOf(v.slot);
      v.at = frame.current;
      poses.current.forEach((g, i) => g && (g.visible = i === index));
      const pose = poses.current[index]!;
      pose.rotation.set(v.slot.pitch, v.slot.yaw, 0);
      pose.updateMatrixWorld();
      for (const [light, from] of [[cyan.current, v.slot.cyan], [gold.current, v.slot.gold]] as const) {
        if (!light) continue;
        light.position.copy(from.at).applyMatrix4(pose.matrixWorld);
        light.intensity = from.power;
      }
      c.render(delta);
      if (v.canvas.width !== source.width) {
        v.canvas.width = source.width;
        v.canvas.height = source.height;
      } else v.ctx.clearRect(0, 0, source.width, source.height);
      v.ctx.drawImage(source, 0, 0);
      if (v.drawn) return;
      v.drawn = true;
      v.emblem.dataset.live = "";
    });
    if (views.current.some((v) => !v.drawn)) invalidate();
  }, 1);

  return (
    <>
      <pointLight ref={cyan} color="#58dff5" distance={4} intensity={0} />
      <pointLight ref={gold} color="#ffab45" distance={3} intensity={0} />
      {EMBLEMS.slice(0, built).map(({ kind, Parts }, i) => (
        <group key={kind} ref={(g) => void (poses.current[i] = g)}>
          <Parts slot={slots[i]} metals={metals} />
        </group>
      ))}
      {built === EMBLEMS.length && children}
    </>
  );
}

function retire(v: View) {
  delete v.emblem.dataset.live;
  v.drawn = false;
}

export default function EmblemStage({
  gridRef,
  visible,
  reduced,
}: {
  gridRef: RefObject<HTMLElement | null>;
  visible: boolean;
  reduced: boolean;
}) {
  const composer = useRef<EffectComposer>(null);
  const [warm, setWarm] = useState(false);
  const [host, setHost] = useState<{ grid: HTMLElement; tile: number }>();
  // Up to twice as large as shown, so chamfers stay clean.
  const [touch] = useState(isTouch);
  const scale = useSharpness(Math.min(window.devicePixelRatio * 1.5, touch ? 1.75 : 2));

  useEffect(() => {
    const grid = gridRef.current;
    const first = grid?.querySelector("[data-emblem] canvas");
    if (!grid || !first) return;
    const ro = new ResizeObserver(([e]) => setHost({ grid, tile: Math.round(e.contentRect.width) }));
    ro.observe(first);
    return () => ro.disconnect();
  }, [gridRef]);

  if (!host?.tile) return null;
  return (
    <div className="invisible absolute left-0 top-0" style={{ width: host.tile, height: host.tile }}>
      <Canvas
        flat
        frameloop={!warm ? "never" : visible && !reduced ? "always" : "demand"}
        dpr={scale}
        resize={{ scroll: false }}
        shadows="percentage"
        camera={{ fov: FOV, near: 1, far: 20, position: [0, 0, REACH / Math.tan((FOV / 2) * (Math.PI / 180))] }}
        gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
      >
        {/* Key light, high left, raking across the chamfers. */}
        <directionalLight
          position={[-3, 4.4, 4.6]}
          intensity={2.6}
          color="#fff3e4"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-radius={2.5}
          shadow-bias={-0.0015}
          shadow-normalBias={0.03}
        >
          <orthographicCamera attach="shadow-camera" args={[-1.7, 1.7, 1.7, -1.7, 1, 12]} />
        </directionalLight>
        <directionalLight position={[5, -1.5, 3]} intensity={0.8} color="#58c7de" />
        <directionalLight position={[-2, -5, -5]} intensity={1.2} color="#3fa6bd" />
        <Emblems grid={host.grid} reduced={reduced} composerRef={composer} warm={warm}>
          <Studio composer={composer} onWarm={() => setWarm(true)} />
        </Emblems>
      </Canvas>
    </div>
  );
}
