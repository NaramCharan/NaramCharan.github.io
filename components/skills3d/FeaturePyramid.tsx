/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js objects outside React. */
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bezel, block, CYAN, glow, GOLD, lerp, lock, plate, rail, rod, scrap, screw, strike, turnedFace, weld, win, type Metals } from "./kit";
import { LIT, type Slot } from "./slot";

/**
 * Deep Learning: a convolutional network as it is drawn in papers. Square
 * feature maps shrink and thicken from the input to one answer in gold, and
 * a wave of light passes from plate to plate. A plate's slabs are its
 * channels: fewer pixels, more channels, the deeper you go.
 */

// input → deep: half the plate's width, thickness, slabs, place on the axis, cells a side
const PLATES = [
  { half: 0.84, depth: 0.1, slabs: 1, z: -0.86, cells: 6 },
  { half: 0.62, depth: 0.17, slabs: 2, z: -0.36, cells: 4 },
  { half: 0.43, depth: 0.25, slabs: 3, z: 0.12, cells: 3 },
  { half: 0.27, depth: 0.34, slabs: 4, z: 0.57, cells: 2 },
];
const TIP = 0.98;
const RIM = 0.085;
const GAP = 0.016;

/** How strongly a cell fires: a soft blob that drifts and sharpens from plate to plate. */
function activation(plateIndex: number, x: number, y: number) {
  const [cx, cy] = [-0.75 + plateIndex * 0.16, 0.55 - plateIndex * 0.12];
  const blob = Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) * 1.5);
  const grain = Math.abs(Math.sin(x * 12.9898 + y * 78.233 + plateIndex * 37.7) * 43758.5453) % 1;
  return Math.min(1, 0.1 + blob * 0.55 + grain * 0.45);
}

/** The lit windows of one plate, as one mesh. */
function windows(plateIndex: number) {
  const { half, cells } = PLATES[plateIndex];
  const field = (half - RIM) * 2;
  const pitch = field / cells;
  const parts = Array.from({ length: cells * cells }, (_, i) => {
    const u = ((i % cells) + 0.5) / cells;
    const v = (Math.floor(i / cells) + 0.5) / cells;
    const geo = new THREE.PlaneGeometry(pitch * 0.76, pitch * 0.76).translate((u - 0.5) * field, (v - 0.5) * field, 0);
    const level = activation(plateIndex, u * 2 - 1, v * 2 - 1);
    geo.setAttribute("aLevel", new THREE.Float32BufferAttribute(new Array(4).fill(level), 1));
    return geo;
  });
  return weld(...parts);
}

function windowGlass(plateIndex: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPower: { value: 0 },
      uWave: { value: 0 },
      uDeep: { value: new THREE.Color(CYAN) },
      uHot: { value: new THREE.Color("#9af2ff") },
      uPlate: { value: plateIndex },
    },
    vertexShader: /* glsl */ `
      attribute float aLevel;
      varying vec2 vUv; varying float vLevel;
      void main() { vUv = uv * 2.0 - 1.0; vLevel = aLevel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; uniform float uWave; uniform vec3 uDeep; uniform vec3 uHot;
      varying vec2 vUv; varying float vLevel;
      void main() {
        float centre = 1.0 - smoothstep(0.0, 1.35, length(vUv));
        float level = clamp(vLevel * (0.85 + uWave * 0.6), 0.0, 1.4);
        // like a heat map: quiet cells are deep cyan, the strongest burn white
        vec3 lit = uDeep * (0.03 + 1.15 * level * level * level) * (0.55 + 0.6 * centre);
        lit = mix(lit, uHot * 2.6, smoothstep(0.55, 1.15, level) * centre);
        // cold glass still catches a little of the room from the top left
        vec3 cold = uDeep * (0.035 + 0.05 * smoothstep(-0.6, 1.2, vUv.y - vUv.x));
        gl_FragColor = vec4(cold + lit * uPower, 1.0);
      }`,
  });
}

function build() {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const bolt = screw(0.024);
  return {
    plates: PLATES.map(({ half, depth, slabs }, i) => {
      const inset = half - RIM / 2;
      const slab = bezel(half * 2, half * 2, RIM, depth / slabs - GAP, 0.07, 0.012);
      return {
        frame: weld(...Array.from({ length: slabs }, (_, k) => slab.clone().translate(0, 0, ((k + 0.5) / slabs - 0.5) * depth))),
        // fills the plate behind its windows, so it shows only in the gaps between slabs
        core: plate(half * 2 - 0.034, half * 2 - 0.034, depth - 0.09, 0.06, 0.004).translate(0, 0, -0.03),
        back: plate((half - 0.03) * 2, (half - 0.03) * 2, 0.03, 0.05, 0.004).translate(0, 0, depth / 2 - 0.066),
        bolts: weld(...corners.map(([x, y]) => bolt.clone().translate(x * inset, y * inset, depth / 2 + 0.005))),
        windows: windows(i).translate(0, 0, depth / 2 - 0.045),
        edge: rail((half - RIM) * 2, (half - RIM) * 2, 0.025, 0.0095).translate(0, 0, depth / 2 - 0.012),
      };
    }),
    fibres: PLATES.map(({ half, depth, z }, i) => {
      const next = PLATES[i + 1];
      const from = half - RIM / 2;
      const to = next ? next.half - RIM / 2 : 0.05;
      return weld(
        ...corners.map(([x, y]) =>
          rod(
            new THREE.Vector3(x * from, y * from, z + depth / 2),
            new THREE.Vector3(x * to, y * to, next ? z + next.z - z - next.depth / 2 : TIP - 0.04),
            0.011,
            8,
          ),
        ),
      );
    }),
    cup: turnedFace([[0.0001, -0.08], [0.14, -0.08], [0.16, -0.06], [0.16, 0.025], [0.142, 0.043], [0.118, 0.043], [0.104, 0.02], [0.0001, 0.0]], 48),
    bead: new THREE.SphereGeometry(0.096, 24, 16),
    keel: block(0.05, 0.05, 1.5, 0.012),
  };
}

export default function FeaturePyramid({ slot, metals }: { slot: Slot; metals: Metals }) {
  const geo = useMemo(() => build(), []);
  const mat = useMemo(
    () => ({
      windows: PLATES.map((_, i) => windowGlass(i)),
      cores: PLATES.map(() => glow(CYAN, "#8ff0ff")),
      edges: PLATES.map(() => glow(CYAN, "#8ff0ff")),
      fibres: PLATES.map(() => glow(CYAN, "#8ff0ff")),
      bead: glow(GOLD, "#ffe08a"),
    }),
    [],
  );
  useEffect(() => () => scrap({ geo, mat }), [geo, mat]);
  const plates = useRef<THREE.Group>(null);
  const fibres = useRef<THREE.Group>(null);
  const tip = useRef<THREE.Group>(null);

  useFrame(() => {
    const { age, time, hover } = slot;
    const bright = 1 + hover * 0.35;
    // The wave runs input → answer, then rests before the next one.
    const wave = ((time * 0.42) % 1.7) * 4.4 - 0.6;

    plates.current?.children.forEach((g, i) => {
      const k = lock(win(age, 0.1 + i * 0.13, 0.62 + i * 0.13));
      g.position.z = lerp(PLATES[i].z + (i < 2 ? -0.6 : 0.6), PLATES[i].z, k);
      g.position.x = lerp(i % 2 ? 0.35 : -0.35, 0, k);
      g.rotation.z = lerp(i % 2 ? -0.9 : 0.9, 0, k);
      g.scale.setScalar(Math.max(0.001, lerp(0.35, 1, win(k, 0, 0.6))));
      const pulse = Math.exp(-((wave - i) ** 2) * 2.2);
      const on = strike(age, LIT + i * 0.1);
      mat.windows[i].uniforms.uPower.value = on * bright;
      mat.windows[i].uniforms.uWave.value = pulse;
      mat.edges[i].uniforms.uPower.value = on * bright * (0.5 + pulse * 0.7);
      mat.cores[i].uniforms.uPower.value = on * bright * (0.4 + pulse * 0.8);
      mat.fibres[i].uniforms.uPower.value = on * bright * (0.22 + 0.7 * Math.exp(-((wave - i - 0.5) ** 2) * 3));
    });
    // Light only links plates that have locked.
    if (fibres.current) fibres.current.visible = age > LIT - 0.15;
    if (tip.current) tip.current.scale.setScalar(Math.max(0.001, lock(win(age, 0.65, 1.1))));
    const answer = strike(age, LIT + 0.45) * bright * (0.75 + 0.6 * Math.exp(-((wave - 4) ** 2) * 1.6));
    mat.bead.uniforms.uPower.value = answer;
    slot.cyan.at.set(0.1, 0.25, 0.45);
    slot.cyan.power = strike(age, LIT) * bright * 0.5;
    slot.gold.at.set(0, 0, TIP + 0.12);
    slot.gold.power = answer * 0.35;
  });

  return (
    <group rotation={[0.3, 0.74, 0]} position={[0.1, 0, 0]}>
      <group ref={plates}>
        {geo.plates.map((p, i) => (
          <group key={i}>
            <mesh geometry={p.frame} material={metals.frame} castShadow receiveShadow />
            <mesh geometry={p.core} material={mat.cores[i]} />
            <mesh geometry={p.back} material={metals.black} castShadow receiveShadow />
            <mesh geometry={p.bolts} material={metals.polished} />
            <mesh geometry={p.edge} material={mat.edges[i]} />
            <mesh geometry={p.windows} material={mat.windows[i]} />
          </group>
        ))}
      </group>
      <group ref={fibres}>
        {geo.fibres.map((f, i) => (
          <mesh key={i} geometry={f} material={mat.fibres[i]} />
        ))}
      </group>
      <group ref={tip} position-z={TIP}>
        <mesh geometry={geo.cup} material={metals.polished} castShadow receiveShadow />
        <mesh geometry={geo.bead} material={mat.bead} position-z={0.05} />
      </group>
    </group>
  );
}
