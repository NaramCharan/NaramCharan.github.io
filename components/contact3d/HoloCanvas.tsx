/* eslint-disable react-hooks/immutability -- R3F useFrame updates the scene's own state outside React rendering. */
"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode, type EffectComposer as Composer } from "postprocessing";
import * as THREE from "three";
import Pace from "../three/Pace";
import { rested } from "../three/scrolling";
import Warm from "../three/Warm";
import { isTouch, movingPace, useSharpness } from "../three/effort";
import { prepareGeometry } from "../reactor3d/parts";
import Beam from "./Beam";
import { buildCradle } from "./cradle";
import { firstDraws } from "./firstDraws";
import Floor from "./Floor";
import Machine from "./Machine";
import { BEAM_ARRIVES, ease, pulseHeight, type Panel, type Show } from "./show";

/** Camera: a long lens, low over the floor. */
const DISTANCE = 14;
const ANGLE = THREE.MathUtils.degToRad(15);
/** The stage's height in scene units, and where the core sits in it (0 = the terminal's edge). */
const STAGE_UNITS = 2.15;
const CORE_AT = 0.39;
/** Seconds between scan rings, and how long one takes to climb. */
const SCAN_EVERY = 4.2;
const SCAN_TAKES = 2.6;

type Props = {
  /** The block below the terminal: same width, its top edge is the terminal's bottom edge. */
  stage: RefObject<HTMLDivElement | null>;
  /** px of canvas above the stage. */
  lift: number;
  /** Counts presses on "Copy email". */
  presses: RefObject<number>;
  still: boolean;
  running: boolean;
  onReady: () => void;
  /** Light reached the terminal: a ring (weak), the beam or a pulse (strong). */
  onLand: (strength: number) => void;
  /** For the stand-in in HoloStage, when this file can't be fetched. */
  onFail: () => void;
};

/**
 * Points the camera at the core and slides the picture, like a shift lens, so
 * the reactor sits right under the terminal without changing the view angle.
 */
function Lens({ stage, lift, panel }: Pick<Props, "stage" | "lift"> & { panel: Panel }) {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el || !(camera instanceof THREE.PerspectiveCamera)) return;
    const unit = el.clientHeight / STAGE_UNITS;
    const drop = el.clientHeight * CORE_AT;
    const core = lift + drop;
    const full = 2 * Math.max(core, size.height - core);
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(full / 2 / unit / DISTANCE));
    camera.position.set(0, Math.sin(ANGLE) * DISTANCE, Math.cos(ANGLE) * DISTANCE);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(size.width, full, 0, full / 2 - core, size.width, size.height);

    // The terminal's bottom corners, on the plane through the core.
    const up = drop / unit;
    panel.bottom = up / (Math.cos(ANGLE) + (up * Math.sin(ANGLE)) / DISTANCE);
    panel.half = (el.clientWidth / 2 / unit) * (1 - (panel.bottom * Math.sin(ANGLE)) / DISTANCE);
    invalidate();
  }, [camera, size, stage, lift, panel, invalidate]);
  return null;
}

/** Runs the show: decides when the core strikes, the light spreads and the beam climbs. */
function Director({
  show,
  warm,
  stage,
  presses,
  still,
  pace,
  onReady,
  onLand,
}: Pick<Props, "stage" | "presses" | "still" | "onReady" | "onLand"> & { show: Show; warm: boolean; pace: RefObject<number> }) {
  const invalidate = useThree((s) => s.invalidate);
  const seen = useRef(presses.current);
  const frames = useRef(0);
  const landed = useRef({ beam: false, pulse: true, scan: true });
  useEffect(() => {
    frames.current = 0;
    invalidate(); // nothing else asks for the first frame when the loop is on demand
  }, [warm, still, invalidate]);
  useFrame((state, delta) => {
    if (!warm) return; // a rehearsal, see firstDraws
    if (++frames.current === 3) onReady();
    if (still) {
      // A few frames for the environment and the floor's mirror to settle, then stop.
      Object.assign(show, { t: 6, core: 60, spread: 60, beam: 1, scan: 0.42 });
      if (frames.current < 6) state.invalidate();
      return;
    }
    const dt = Math.min(delta, 0.05);
    show.t += dt;
    const el = stage.current;
    if (!el) return;

    if (show.core < 0) {
      // useMotion clears this the moment the terminal is due to appear.
      const waiting = document.querySelector("#contact [data-terminal]")?.hasAttribute("data-await");
      if (!waiting && frames.current > 3) show.core = 0;
    } else show.core += dt;

    if (show.spread >= 0) show.spread += dt;
    // The rest lights up only once there is someone to see it.
    else if (show.core > 0.35 && el.getBoundingClientRect().top + el.clientHeight * 0.45 < window.innerHeight) show.spread = 0;

    const arrives = BEAM_ARRIVES / 1000;
    show.beam = ease((show.core - 0.4) / (arrives - 0.4 + 0.15));
    if (!landed.current.beam && show.core >= arrives) {
      landed.current.beam = true;
      onLand(1);
    }

    show.pulse += dt;
    if (presses.current !== seen.current) {
      seen.current = presses.current;
      if (show.beam === 1) {
        show.pulse = 0;
        landed.current.pulse = false;
      }
    }
    if (!landed.current.pulse && pulseHeight(show) >= 1) {
      landed.current.pulse = true;
      onLand(1);
    }

    const cycle = (show.spread - 2.4) % SCAN_EVERY;
    show.scan = show.spread > 2.4 && cycle < SCAN_TAKES ? cycle / SCAN_TAKES : -1;
    if (show.scan >= 0) landed.current.scan = false;
    else if (!landed.current.scan) {
      landed.current.scan = true;
      onLand(0.35);
    }

    // Between rings the machine only drifts: half the frames look the same.
    pace.current = (show.core >= 0 && show.spread < 3) || show.pulse < 3 || show.scan >= 0 ? movingPace() : 2;
  });
  return null;
}

/** All there is to draw. Kept apart from the state in HoloCanvas: re-rendering the composer rebuilds its passes. */
const Stage = memo(function Stage({
  show,
  panel,
  composer,
  onWarm,
}: {
  show: Show;
  panel: Panel;
  composer: RefObject<Composer | null>;
  onWarm: () => void;
}) {
  const cradle = useRef<THREE.Group>(null);
  const get = useThree((s) => s.get);
  const live = useRef(false);
  const [touch] = useState(isTouch);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);
  const compiled = () => firstDraws(get(), show, () => live.current).then((done) => done && onWarm());
  return (
    <>
      {/* Key light from behind, over the terminal's shoulder: at this angle the
          metal is only as bright as what it mirrors from the far side. */}
      <directionalLight
        position={[-5.6, 4.6, -2.6]}
        intensity={2}
        color="#fff3e4"
        castShadow
        shadow-mapSize={touch ? [1024, 1024] : [2048, 2048]}
        shadow-radius={2.5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      >
        <orthographicCamera attach="shadow-camera" args={[-3.4, 3.4, 3.4, -3.4, 1, 16]} />
      </directionalLight>
      <directionalLight position={[5, 2.4, 4]} intensity={0.5} color="#a9cfdc" />

      <Machine show={show} cradle={cradle} />
      <Beam show={show} panel={panel} />
      <Floor show={show} cradle={cradle} />

      <EffectComposer ref={composer} multisampling={4}>
        <Bloom intensity={0.6} luminanceThreshold={1} luminanceSmoothing={0.3} mipmapBlur levels={touch ? 6 : 8} radius={0.62} />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
      <Warm draw={false} composer={composer} onWarm={compiled}>
        <Environment resolution={512} frames={1}>
          {/* The rings' flat faces mirror a narrow patch of sky behind them. Two slanted
              strips cross it, so light lies across the disc in diagonal bands. */}
          <group position={[-0.4, 2.75, -9]} rotation-z={0.5}>
            <Lightformer intensity={9} color="#f4fbff" scale={[9, 0.42, 1]} />
          </group>
          <group position={[2.4, 2.5, -9]} rotation-z={0.42}>
            <Lightformer intensity={3} color="#c9eef7" scale={[7, 0.16, 1]} />
          </group>
          <Lightformer target={[0, 0, 0]} intensity={2.5} color="#f4fbff" position={[-3, 5.5, -8]} scale={[10, 0.8, 1]} />
          <Lightformer target={[0, 0, 0]} intensity={1.1} color="#dff6ff" position={[0, 8, -4]} scale={[9, 2.5, 1]} />
          <Lightformer target={[0, 0, 0]} intensity={2.4} color="#dff6ff" position={[-9, 2.6, 0]} scale={[6, 1.4, 1]} />
          <Lightformer target={[0, 0, 0]} intensity={2} color="#7fdcec" position={[9, 2, 0]} scale={[6, 1.6, 1]} />
          {/* What faces the camera mirrors the floor in front: give it something to catch. */}
          <Lightformer target={[0, 0, 0]} intensity={1.5} color="#ffb765" position={[-4.5, -2.2, 7]} scale={[4, 0.6, 1]} />
          <Lightformer target={[0, 0, 0]} intensity={0.9} color="#9fdcea" position={[3.5, -2.6, 8]} scale={[7, 0.7, 1]} />
          <Lightformer target={[0, 0, 0]} intensity={0.45} color="#d5e2e8" position={[0, 5, 10]} scale={[14, 5, 1]} />
        </Environment>
      </Warm>
    </>
  );
});

export default function HoloCanvas({ stage, lift, presses, still, running, onReady, onLand }: Props) {
  const [touch] = useState(isTouch);
  const sharpness = useSharpness(touch ? 1.5 : 1.75); // 1.75 looks the same as 2, with a quarter fewer pixels
  const [built, setBuilt] = useState(false);
  const [warm, setWarm] = useState(false);
  const [onWarm] = useState(() => () => setWarm(true));
  const composer = useRef<Composer>(null);
  const pace = useRef(1);
  const show = useMemo<Show>(() => ({ built: false, t: 0, core: -1, spread: -1, pulse: 99, beam: 0, scan: -1 }), []);
  const panel = useMemo<Panel>(() => ({ half: 3, bottom: 0.9 }), []);
  useEffect(() => {
    let gone = false;
    prepareGeometry()
      .then(rested)
      .then(() => {
        if (gone) return;
        buildCradle();
        setBuilt(true);
      });
    return () => void (gone = true);
  }, []);
  if (!built) return null;

  return (
    <Canvas
      className="!absolute inset-0"
      style={{ pointerEvents: "none" }}
      frameloop={warm && (still || running) ? "demand" : "never"}
      dpr={[1, sharpness]}
      resize={{ scroll: false }}
      shadows="percentage"
      camera={{ manual: true, near: 4, far: 40 }}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.setClearColor("#000", 1)}
    >
      <Pace pace={pace} running={warm && running && !still} />
      <Lens stage={stage} lift={lift} panel={panel} />
      <Director
        show={show}
        warm={warm}
        stage={stage}
        presses={presses}
        still={still}
        pace={pace}
        onReady={onReady}
        onLand={onLand}
      />
      <Stage show={show} panel={panel} composer={composer} onWarm={onWarm} />
    </Canvas>
  );
}
