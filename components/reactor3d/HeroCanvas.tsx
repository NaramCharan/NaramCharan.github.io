"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import type { Group } from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Reactor3D from "./Reactor3D";
import Specs, { Blueprint, createLensView } from "./Specs";

gsap.registerPlugin(ScrollTrigger);

/**
 * Calls `onSlow` when the GPU really can't keep up: two windows in a row
 * (about a second each) with a median frame over 21ms. Using the median means
 * loading hitches, tab switches and single long frames don't count, so nobody
 * loses sharpness to a hiccup.
 */
function WatchFrameRate({ onSlow }: { onSlow: () => void }) {
  const frames = useRef<number[]>([]);
  const slow = useRef(0);
  useFrame(({ clock }, delta) => {
    if (clock.elapsedTime < 3) return;
    const sample = frames.current;
    sample.push(delta);
    const seconds = sample.reduce((sum, d) => sum + d, 0);
    if (seconds < 1 || sample.length < 7) return;
    const median = sample.sort((x, y) => x - y)[sample.length >> 1];
    frames.current = [];
    slow.current = median > 0.021 ? slow.current + 1 : 0;
    if (slow.current < 2) return;
    slow.current = 0;
    onSlow();
  });
  return null;
}

/**
 * Client-only WebGL hero. Owns the shared scroll-progress ref: one ScrollTrigger
 * (scrubbed to the pinned #top track) writes 0..1 into `progress`, which the
 * specs and the reactor read in useFrame. Also drives the DOM overlays via a
 * CSS var + `data-seg` on the track so text/panels stay in sync without React
 * re-renders. Mounts only after hydration (WebGL can't SSR).
 */
export default function HeroCanvas({
  trackId = "top",
}: {
  trackId?: string;
}) {
  const progress = useRef(0);
  const [live, setLive] = useState(true);
  const view = useMemo(() => createLensView(), []);
  const stage = useRef<Group>(null);
  // Full sharpness up to 2x; a GPU that can't hold its frame rate steps down.
  const [sharpness, setSharpness] = useState(2);

  // Stop rendering as soon as the hero leaves the viewport. Reading the
  // project sections should not keep a WebGL/postprocessing loop running.
  useEffect(() => {
    const track = document.getElementById(trackId);
    if (!track) return;
    const io = new IntersectionObserver(
      ([entry]) => setLive(entry.isIntersecting),
      { rootMargin: "0px" }
    );
    io.observe(track);
    return () => io.disconnect();
  }, [trackId]);

  useEffect(() => {
    const track = document.getElementById(trackId);
    if (!track) return;

    const st = ScrollTrigger.create({
      trigger: track,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        progress.current = self.progress;
        track.style.setProperty("--p", self.progress.toFixed(4));
        track.dataset.seg =
          self.progress < 0.28 ? "a" : self.progress < 0.74 ? "b" : "c";
      },
    });
    return () => st.kill();
  }, [trackId]);


  return (
    <Canvas
      className="!absolute inset-0"
      camera={{ position: [0, 0, 9.2], fov: 42 }}
      frameloop={live ? "always" : "never"}
      dpr={[1, sharpness]}
      shadows="percentage"
      // The scene renders into the EffectComposer's own target, so anti-aliasing
      // is set there (multisampling), not on the context.
      gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
    >
      <WatchFrameRate onSlow={() => setSharpness((s) => Math.max(1, s - 0.25))} />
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

      {/* Studio softboxes: long strips give turned metal its sweeping highlights. */}
      <Environment resolution={512} frames={1}>
        <Lightformer intensity={5} color="#f4fbff" position={[-1.5, 5, 4]} rotation-x={Math.PI / 3} scale={[9, 1.1, 1]} />
        <Lightformer intensity={2.2} color="#dff6ff" position={[-6, 1, 3]} rotation-y={Math.PI / 2.4} scale={[1.2, 7, 1]} />
        <Lightformer intensity={2.6} color="#37cfe8" position={[6, 0, 3]} rotation-y={-Math.PI / 2.4} scale={[1.6, 6, 1]} />
        <Lightformer intensity={2} color="#ffb765" position={[-3, -5, 3]} rotation-x={-Math.PI / 3} scale={[5, 1, 1]} />
        {/* Dim wall behind the camera, so faces turned to you aren't black. */}
        <Lightformer intensity={0.5} color="#b9dbe8" position={[0, 1.5, 10]} scale={[14, 8, 1]} />
      </Environment>

      <group ref={stage} position={[0, 0.35, 0]}>
        <Reactor3D progress={progress}>
          <Blueprint progress={progress} view={view} />
        </Reactor3D>
      </group>
      <Specs progress={progress} view={view} stage={stage} />

      <EffectComposer multisampling={4}>
        {/* Only real light sources are brighter than 1, so only they bloom. */}
        <Bloom intensity={0.6} luminanceThreshold={1} luminanceSmoothing={0.3} mipmapBlur radius={0.62} />
        <Vignette eskil={false} offset={0.28} darkness={0.62} blendFunction={BlendFunction.NORMAL} />
        {/* Rolls bright light off to white instead of clipping it to flat cyan. */}
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
    </Canvas>
  );
}
