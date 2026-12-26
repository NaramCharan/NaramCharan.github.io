/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js objects outside React rendering. */
"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode, type EffectComposer as Composer } from "postprocessing";
import * as THREE from "three";
import { loadHolo, type Shape } from "@/lib/holo";
import Pace from "../three/Pace";
import { rested } from "../three/scrolling";
import Warm from "../three/Warm";
import { isTouch, movingPace, useSharpness } from "../three/effort";
import Platform from "./Platform";
import { buildSwarm, FLOOR } from "./swarm";

/**
 * The holotable behind the Projects list. One swarm of blocks rebuilds itself
 * into each project's real data as its card comes up. The page owns the
 * layout: every project has a `[data-holo]` slot, and the camera is shifted
 * so the shape always stands in the right one.
 *
 * On phones and tablets the canvas is only as big as a slot and sits in the one on screen,
 * so it scrolls with the page by itself. Following the scroll from behind the
 * page took a new frame at every step, and still came a moment late.
 */

/** Height on screen from the platform's near edge to the shape's far top, and the point halfway. */
function framing({ pitch, top, deep }: Shape["view"]) {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  return { height: (top * c + (deep + FLOOR) * s) * 1.08, centre: (top * c + (deep - FLOOR) * s) / (2 * c) };
}

const centre = new THREE.Vector3();

/** The block under the pointer (screen x, y): nearest centre, front ones first. */
function pick({ place, size, source }: Shape, matrix: THREE.Matrix4, camera: THREE.Camera, box: DOMRect, x: number, y: number) {
  let best = -1;
  let score = 1;
  for (let i = 0; i < source.length; i++) {
    if (source[i] < 0) continue;
    const k = i * 4;
    centre.set(place[k], place[k + 1] + size[k + 1] * 0.35, place[k + 2]).applyMatrix4(matrix).project(camera);
    const dx = ((centre.x + 1) / 2) * box.width + box.left - x;
    const dy = ((1 - centre.y) / 2) * box.height + box.top - y;
    const d = Math.hypot(dx, dy) / 13;
    if (d < 1 && d * 0.25 + centre.z < score) {
      score = d * 0.25 + centre.z;
      best = i;
    }
  }
  return best;
}

type Loaded = Awaited<ReturnType<typeof loadHolo>>;

const FOV = 26;
const HALF = Math.tan(((FOV / 2) * Math.PI) / 180);
const REBUILD = 1.9; // seconds from one shape to the next
const WIDTH = FLOOR * 2.24; // the platform, rim included, with air on both sides
const { lerp, clamp, damp, smoothstep } = THREE.MathUtils;

/** The light sweep each shape carries at rest: along `axis`, from → to, then a pause. */
const SWEEPS = [
  { axis: [0, 1, 0], from: 0, to: 0, width: 1, seconds: 4, pause: 0, power: 0, gold: 0 },
  { axis: [0, 1, 0], from: 4.6, to: -0.2, width: 0.05, seconds: 3.4, pause: 1.6, power: 0.8, gold: 0 }, // a scanner, top to bottom
  { axis: [1, 0, 0], from: 1.6, to: 2.6, width: 0.03, seconds: 4.6, pause: 1, power: 0.9, gold: 1 }, // the forecast, week by week
  { axis: [0, 1, 0], from: 0, to: 3, width: 0.16, seconds: 3.6, pause: 1.4, power: 0.5, gold: 1 }, // leavers, on their way out
  { axis: [0, 0.9, 1], from: -1.5, to: 5, width: 0.07, seconds: 5.2, pause: 0.7, power: 1, gold: 0 }, // character by character, block by block
  { axis: [0, 1, 0], from: 4.3, to: 0, width: 0.13, seconds: 4.4, pause: 1.2, power: 0.3, gold: 0 }, // page by page
];

function Scene({
  track,
  tip,
  only,
  loaded,
  reduced,
  pace,
}: {
  track: RefObject<HTMLElement | null>;
  tip: RefObject<HTMLElement | null>;
  only: number | null;
  loaded: Loaded;
  reduced: boolean;
  pace: RefObject<number>;
}) {
  const { shapes, readouts } = loaded;
  const swarm = useMemo(() => buildSwarm(shapes, !isTouch()), [shapes]);
  useEffect(() => () => swarm.dispose(), [swarm]);

  const table = useRef<THREE.Group>(null);
  const state = useRef({ at: 0, sweep: 0, spin: 0, turn: 0, tilt: 0, speed: 0, held: false, x: -1, y: -1, moved: false, frame: 0, place: 0, only: null as number | null });
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);

  // The canvas lies behind the page, so the slots take the pointer for it.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const s = state.current;
    const slot = (e: Event) => (e.target as Element).closest?.<HTMLElement>("[data-holo]");
    let last = 0;
    let touched = false;
    const down = (e: PointerEvent) => {
      const target = slot(e);
      if (!target || e.button) return;
      touched = e.pointerType !== "mouse";
      s.held = true;
      s.x = last = e.clientX; // a tap has no move to tell where it is
      s.y = e.clientY;
      target.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const over = slot(e);
      s.x = over ? e.clientX : -1;
      s.y = e.clientY;
      s.moved = true;
      if (s.held) {
        s.speed = (e.clientX - last) * 0.007;
        s.turn += s.speed;
        last = e.clientX;
        invalidate();
      }
    };
    const up = () => {
      s.held = false;
      s.moved = true;
    };
    const leave = (e: PointerEvent) => {
      if (e.type === "pointerleave" && e.pointerType !== "mouse") return; // a tap keeps its readout until the next touch, or until the page scrolls
      s.held = false;
      s.x = -1;
      s.moved = true;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", leave);
    el.addEventListener("pointerleave", leave);
    const scroll = () => {
      if (touched && !s.held && s.x >= 0) {
        s.x = -1;
        s.moved = true;
        if (tip.current) tip.current.dataset.on = ""; // the canvas may be off screen by now, and draw no more
      }
      if (reduced) invalidate();
    };
    addEventListener("scroll", scroll, { passive: true });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", leave);
      el.removeEventListener("pointerleave", leave);
      removeEventListener("scroll", scroll);
    };
  }, [track, tip, invalidate, reduced]);

  useFrame(({ camera: cam, size, clock }, delta) => {
    const s = state.current;
    const camera = cam as THREE.PerspectiveCamera;
    const el = track.current;
    if (!el || !table.current) return;
    const dt = Math.min(delta, 0.05);
    const box = gl.domElement.getBoundingClientRect();
    const slots = [...el.querySelectorAll<HTMLElement>("[data-holo]")].map((n) => n.getBoundingClientRect());
    if (!slots.length) return;
    const beside = slots[0].left > window.innerWidth * 0.3; // slots sit next to the cards, not above them

    // Which project is being read? The last one whose slot has come far enough up.
    const line = window.innerHeight * (beside ? 0.6 : 0.8);
    let target = slots[0].top < window.innerHeight * 1.05 ? 1 : 0;
    slots.forEach((r, i) => {
      if (r.top < line) target = Math.max(target, i + 1);
    });
    if (only !== null) {
      target = only + 1;
      if (s.only !== only) {
        // Its picture was standing here: the shape takes over as it is, and shows with a turn that it is live.
        s.at = target;
        s.speed = reduced ? 0 : 0.055;
      }
      s.only = only;
    }
    if (reduced) s.at = target;
    else {
      const gap = target - s.at;
      s.at += Math.sign(gap) * Math.min(Math.abs(gap), (dt / REBUILD) * Math.max(1, Math.abs(gap) ** 2.5));
    }
    const from = Math.min(Math.floor(s.at), shapes.length - 2);
    const t = s.at - from;
    const ease = smoothstep(t, 0, 1);
    const resting = Math.round(s.at);
    const settled = clamp(1 - Math.abs(s.at - resting) * 5, 0, 1);
    const mix = (key: keyof Shape["view"]) => lerp(shapes[from].view[key], shapes[from + 1].view[key], ease);
    const pitch = mix("pitch");
    const { height, centre: middle } = framing({ yaw: 0, pitch, top: mix("top"), deep: mix("deep") });

    // Where on screen the shape belongs, in canvas pixels.
    const frame = (i: number) => {
      const r = slots[beside ? clamp(i - 1, 0, slots.length - 1) : Number(gl.domElement.dataset.slot) || 0];
      return beside
        ? { x: (r.left + 24 + box.right) / 2 - box.left, y: 64 + (size.height - 64 - 148) / 2, w: box.right - r.left - 44, h: size.height - 64 - 184 }
        : { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top, w: r.width + 24, h: r.height };
    };
    const a = frame(from);
    const b = frame(from + 1);
    const scale = Math.min(lerp(a.w, b.w, ease) / WIDTH, lerp(a.h, b.h, ease) / height);
    // Seen from as far as on a canvas the height of the screen. Up close the platform would bulge out of the slot.
    const reach = HALF * (beside ? 1 : 0.48);
    const distance = size.height / (2 * reach * scale);

    // Dragging turns the shape; let go and it coasts, then swings back.
    if (!s.held) {
      s.turn += s.speed;
      s.speed = damp(s.speed, 0, 3, dt);
      s.turn = damp(s.turn, 0, settled < 1 ? 4 : 0.35, dt);
    }
    const library = shapes.length - 1;
    s.spin = reduced ? 0 : (s.spin + dt * 0.16) % (Math.PI * 2);
    const drift = reduced ? 0 : Math.sin(clock.elapsedTime * 0.32) * 0.07;
    const spinning = clamp(s.at - (library - 1), 0, 1);
    table.current.rotation.y = mix("yaw") + s.turn + drift * (1 - spinning) + s.spin * smoothstep(spinning, 0, 1);
    table.current.updateMatrixWorld();

    camera.position.set(0, middle + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
    camera.lookAt(0, middle, 0);
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(reach));
    camera.near = distance * 0.3;
    camera.far = distance * 2.5;
    camera.setViewOffset(size.width, size.height, size.width / 2 - lerp(a.x, b.x, ease), size.height / 2 - lerp(a.y, b.y, ease), size.width, size.height);
    camera.updateMatrixWorld();

    // At rest the stage only drifts: half the frames look the same. So do shadows in every other one drawn.
    const place = slots[clamp(resting - 1, 0, slots.length - 1)].top - (beside ? 0 : box.top);
    const moving = !settled || s.held || Math.abs(s.speed) > 0.0005 || Math.abs(s.turn) > 0.01 || (!beside && place !== s.place);
    s.place = place;
    s.frame++;
    pace.current = moving ? movingPace() : 2;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = reduced || s.frame % 2 === 0;

    const u = swarm.uniforms;
    table.current.worldToLocal(u.uEye.value.copy(camera.position));
    u.uShape.value = s.at;
    u.uTime.value = clock.elapsedTime;
    u.uRelief.value = clamp(1 - Math.abs(s.at - 1), 0, 1);
    u.uLift.value = reduced ? 0 : clamp(1 - Math.abs(s.at - 3), 0, 1);
    const sweep = SWEEPS[resting];
    s.sweep = settled ? s.sweep + dt : 0;
    const beat = (s.sweep % (sweep.seconds + sweep.pause)) / sweep.seconds;
    u.uWave.value.set(sweep.axis[0], sweep.axis[1], sweep.axis[2], sweep.width);
    u.uWaveAt.value = lerp(sweep.from, sweep.to, beat);
    u.uWaveGold.value = sweep.gold;
    u.uWavePower.value = reduced || beat > 1 ? 0 : sweep.power * settled * Math.min(1, beat * 12, (1 - beat) * 12);

    // Beside the cards, a caption only shows while it waits at the foot of the screen, clear of the shape.
    el.querySelectorAll<HTMLElement>("[data-holo-caption]").forEach((c) => {
      const off = Math.abs(c.getBoundingClientRect().top - (window.innerHeight - 124));
      const opacity = beside ? clamp(1.5 - off / 60, 0, 1).toFixed(2) : "";
      if (c.dataset.at !== opacity) c.style.opacity = c.dataset.at = opacity;
    });

    // Readout for the block under the pointer.
    if (s.moved || !settled) {
      s.moved = false;
      const picked = s.x >= 0 && !s.held && settled === 1 && resting ? pick(shapes[resting], table.current.matrixWorld, camera, box, s.x, s.y) : -1;
      const words = picked < 0 ? "" : readouts[resting](shapes[resting].source[picked]);
      u.uPicked.value = words ? picked : -1;
      if (tip.current) {
        tip.current.dataset.on = words ? "1" : "";
        if (words) {
          tip.current.textContent = words;
          const w = tip.current.offsetWidth;
          tip.current.style.transform = `translate(${clamp(s.x - w / 2, 8, window.innerWidth - w - 8)}px, ${s.y - 46}px)`;
        }
      }
    }
  });

  return (
    <group ref={table}>
      <primitive object={swarm.mesh} />
      <primitive object={swarm.reflection} />
      <Platform />
    </group>
  );
}

export default function HoloStage({
  track,
  tip,
  only,
  visible,
  reduced,
  onLive,
  onFail,
}: {
  track: RefObject<HTMLElement | null>;
  tip: RefObject<HTMLElement | null>;
  /** On a phone: the one project whose shape was asked for. The canvas stays in its slot. */
  only: number | null;
  visible: boolean;
  reduced: boolean;
  /** Called once there is something to see: the pictures in the slots can go. */
  onLive: () => void;
  onFail: () => void;
}) {
  const failed = useRef(onFail);
  const [near, setNear] = useState(true);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [touch] = useState(isTouch);
  const sharpness = useSharpness(touch ? 1.5 : 1.75); // 1.75 looks the same as 2, with a quarter fewer pixels
  const pace = useRef(1);
  const composer = useRef<Composer>(null);
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    let gone = false;
    loadHolo().then(
      (data) => rested().then(() => !gone && setLoaded(data)),
      () => !gone && failed.current(),
    );
    return () => void (gone = true);
  }, []);
  // On phones and tablets the slots pass by between the cards; draw only while one is near, and go and stand in it.
  useEffect(() => {
    const el = track.current;
    const stage = el?.querySelector<HTMLElement>(".holo-stage");
    if (!el || !stage) return;
    const slots = [...el.querySelectorAll<HTMLElement>("[data-holo]")];
    const seen = new Set<Element>();
    const move = () => {
      const middle = (n: Element) => Math.abs(n.getBoundingClientRect().top + n.clientHeight / 2 - window.innerHeight / 2);
      const slot = slots.filter((n) => seen.has(n)).sort((a, b) => middle(a) - middle(b))[0];
      const canvas = stage.querySelector("canvas");
      if (!slot || !canvas) return;
      canvas.dataset.slot = String(slots.indexOf(slot));
      stage.style.setProperty("--slot", `${Math.round(slot.getBoundingClientRect().top - el.getBoundingClientRect().top)}px`);
    };
    const on = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
        move();
        setNear(seen.size > 0);
      },
      { rootMargin: matchMedia("(width < 64rem)").matches ? "15% 0px" : "0px" }, // time to get into the slot
    );
    slots.filter((_, i) => only === null || i === only).forEach((n) => on.observe(n));
    const grown = new ResizeObserver(move); // text above can still change height, as fonts load
    grown.observe(el);
    return () => {
      on.disconnect();
      grown.disconnect();
    };
  }, [track, loaded, only]);
  if (!loaded) return null;
  const running = warm && visible && near;

  return (
    <Canvas
      className={`transition-opacity duration-700 ${warm ? "" : "opacity-0"}`}
      camera={{ fov: FOV, position: [0, 2, 20] }}
      frameloop={running ? "demand" : "never"}
      dpr={[1, sharpness]}
      resize={{ scroll: false }}
      shadows="percentage"
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
    >
      <Pace pace={pace} running={running && !reduced} />
      {/* The page's #05080f, before the tone mapping deepens it: no seam at the section's edges. */}
      <color attach="background" args={[0.0156, 0.0165, 0.0189]} />
      {/* Low key light from the left, so every block throws its shadow across the next. */}
      <directionalLight
        position={[-5, 6.4, 5.4]}
        intensity={3.4}
        color="#fff1e0"
        castShadow
        shadow-mapSize={touch ? [1024, 1024] : [2048, 2048]}
        shadow-radius={2.2}
        shadow-bias={-0.0006}
        shadow-normalBias={0.012}
      >
        <orthographicCamera attach="shadow-camera" args={[-3.6, 3.6, 3.9, -3.3, 1, 18]} />
      </directionalLight>
      <directionalLight position={[6, 2.5, 3]} intensity={0.8} color="#4fc6e0" />
      <directionalLight position={[2, 4, -7]} intensity={2.2} color="#49b8d4" />
      <Scene track={track} tip={tip} only={only} loaded={loaded} reduced={reduced} pace={pace} />
      <EffectComposer ref={composer} multisampling={4}>
        <Bloom intensity={0.7} luminanceThreshold={1} luminanceSmoothing={0.3} mipmapBlur levels={touch ? 6 : 8} radius={0.6} />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
      <Warm
        composer={composer}
        onWarm={() => {
          setWarm(true);
          onLive();
        }}
      >
        <Environment resolution={256} frames={1}>
          <Lightformer intensity={4} color="#f4fbff" position={[-2, 6, 4]} rotation-x={Math.PI / 3} scale={[9, 1.6, 1]} />
          <Lightformer intensity={1.8} color="#dff6ff" position={[-7, 2, 2]} rotation-y={Math.PI / 2.4} scale={[2, 7, 1]} />
          <Lightformer intensity={2.2} color="#37cfe8" position={[7, 2, 1]} rotation-y={-Math.PI / 2.4} scale={[2, 7, 1]} />
          <Lightformer intensity={0.7} color="#ffb765" position={[3, 1, -7]} scale={[7, 1.4, 1]} />
          <Lightformer intensity={0.4} color="#b9dbe8" position={[0, 2, 10]} scale={[14, 8, 1]} />
        </Environment>
      </Warm>
    </Canvas>
  );
}
