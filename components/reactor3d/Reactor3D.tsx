/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js material instances outside React rendering. */
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { buildGeometry, buildMaterials, COIL_R } from "./parts";

/**
 * The 3D arc reactor (Avengers / Mark VI triangular core design), assembled
 * by the scroll-progress ref (0..1).
 *
 * 1. Turned casing: engraved scale, socket screws, light line in a groove.
 * 2. Rotating vane ring.
 * 3. Stepped well with a brushed floor and an inner track.
 * 4. 8 coils of wound copper wire and 5 gas-tube dividers, in 3 sectors.
 * 5. Gear collar around a polished dish.
 * 6. Inverted triangular frame with a gas tube lying in its channel, and a
 *    lensed node on each corner.
 * 7. The upward triangle core: layered glass with energy moving through it.
 * 8. Assembly arms that reach in during the build and retract on ignition.
 *
 * Ignition starts in the core and travels outward: triangle, nodes, tubes,
 * vanes, rim.
 */
type Props = {
  progress: React.MutableRefObject<number>;
  /** Moves with the reactor but doesn't wait for it to appear (the blueprint). */
  children?: React.ReactNode;
};

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const backOut = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const win = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const lerp = THREE.MathUtils.lerp;
const rad = THREE.MathUtils.degToRad;

// 3 sectors between the triangle's corners: 2 wide coils on top, 3 on each side.
const COILS = [116, 64, 172, 210, 248, 292, 330, 10].map((deg, i) => ({
  angle: rad(deg),
  wide: i < 2,
  from: new THREE.Vector3(
    Math.cos(rad(deg)) * 6.5 + (i % 2 ? 1.5 : -1.5),
    Math.sin(rad(deg)) * 6.5 + (i % 3 === 0 ? 2 : -2),
    i % 2 === 0 ? 3.5 : -3.5,
  ),
  spin: (i % 2 ? 1 : -1) * Math.PI * 2.2,
}));
const TUBES = [90, 190, 230, 310, 350].map((deg, i) => ({
  angle: rad(deg),
  from: new THREE.Vector3(Math.cos(rad(deg)) * 5.5, Math.sin(rad(deg)) * 5.5, i % 2 ? 3 : -3),
}));
const NODES = [30, 150, 270].map(rad);
const NODE_R = 1.24;
const ARMS = [45, 135, 225, 315].map(rad);
const ARM_R = 4.2;

/** Solid part: casts and catches shadows. */
const Solid = (props: ThreeElements["mesh"]) => <mesh castShadow receiveShadow {...props} />;

export default function Reactor3D({ progress, children }: Props) {
  const geo = useMemo(() => buildGeometry(), []);
  const mat = useMemo(() => buildMaterials(), []);
  useEffect(
    () => () => {
      const free = (o: object) =>
        Object.values(o).forEach((v) => (v instanceof THREE.BufferGeometry || v instanceof THREE.Material ? v.dispose() : free(v)));
      free(geo);
      mat.engraved.alphaMap?.dispose();
      free(mat);
    },
    [geo, mat],
  );

  const root = useRef<THREE.Group>(null);
  const parts = useRef<THREE.Group>(null);
  const bezel = useRef<THREE.Group>(null);
  const vanes = useRef<THREE.Group>(null);
  const housing = useRef<THREE.Group>(null);
  const coils = useRef<THREE.Group>(null);
  const tubes = useRef<THREE.Group>(null);
  const collar = useRef<THREE.Group>(null);
  const frame = useRef<THREE.Group>(null);
  const nodes = useRef<THREE.Group>(null);
  const core = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const arms = useRef<THREE.Group>(null);

  useFrame((state) => {
    const pin = process.env.NODE_ENV !== "production" ? (globalThis as { __pin?: number }).__pin : undefined;
    const p = typeof pin === "number" ? pin : progress.current;
    const t = state.clock.elapsedTime;
    const asm = win(p, 0.3, 0.74);

    /* ── assembly: each part flies in and locks across its own window ── */
    const fly = (g: THREE.Group | null, k: number, x: number, y: number, z: number, turn: number) => {
      if (!g) return;
      g.position.set(lerp(x, 0, k), lerp(y, 0, k), lerp(z, 0, k));
      g.rotation.z = lerp(turn, 0, k);
      g.scale.setScalar(lerp(0.5, 1, k));
    };
    const casing = easeOut(win(p, 0.3, 0.46));
    fly(bezel.current, casing, -9, 5, -4, -Math.PI);
    if (bezel.current) bezel.current.rotation.x = lerp(0.8, 0, casing);
    fly(vanes.current, easeOut(win(p, 0.34, 0.5)), 9, 5, -3, Math.PI * 1.2);
    if (vanes.current) vanes.current.rotation.z += t * 0.12;
    fly(housing.current, easeOut(win(p, 0.38, 0.54)), -7, -6.5, -2, -Math.PI * 0.9);

    coils.current?.children.forEach((child, i) => {
      const c = COILS[i];
      const start = 0.4 + (i / 8) * 0.15;
      const k = easeOut(win(p, start, start + 0.15));
      child.position.set(
        lerp(c.from.x, Math.cos(c.angle) * COIL_R, k),
        lerp(c.from.y, Math.sin(c.angle) * COIL_R, k),
        lerp(c.from.z, 0.02, k),
      );
      child.rotation.set(lerp(1.4, 0, k), lerp(-0.9, 0, k), lerp(c.spin, c.angle, k));
      child.scale.setScalar(Math.max(0.001, k));
    });
    tubes.current?.children.forEach((child, i) => {
      const d = TUBES[i];
      const k = easeOut(win(p, 0.46 + i * 0.025, 0.62 + i * 0.025));
      child.position.set(
        lerp(d.from.x, Math.cos(d.angle) * COIL_R, k),
        lerp(d.from.y, Math.sin(d.angle) * COIL_R, k),
        lerp(d.from.z, 0.03, k),
      );
      child.rotation.z = d.angle;
      child.scale.setScalar(Math.max(0.001, k));
    });

    const settleIn = (g: THREE.Object3D | null | undefined, a: number, b: number, turn = 0) => {
      if (!g) return;
      const k = win(p, a, b);
      g.scale.setScalar(Math.max(0.001, backOut(k)));
      g.rotation.z = lerp(turn, 0, easeOut(k));
    };
    settleIn(collar.current, 0.5, 0.66, Math.PI * 1.5);
    if (collar.current && asm > 0.95) collar.current.rotation.z -= t * 0.05;
    settleIn(frame.current, 0.54, 0.7, -Math.PI * 0.8);
    nodes.current?.children.forEach((n, i) => settleIn(n, 0.58 + i * 0.035, 0.68 + i * 0.035));
    settleIn(core.current, 0.62, 0.76);

    /* ── ignition: spreads outward, overshoots, then calms so the name reads ── */
    const calm = win(p, 0.82, 0.95);
    const lit = (from: number, hold: number) => {
      const k = win(p, from, from + 0.055);
      const flash = k * (1 - win(p, from + 0.055, from + 0.15));
      return 0.03 + k * hold * (1 - 0.22 * calm) + flash * hold * 0.8;
    };
    const breathe = 1 + Math.sin(t * 1.7) * 0.05 + Math.sin(t * 4.3) * 0.02;
    mat.core.uniforms.uPower.value = lit(0.66, 1) * breathe;
    mat.core.uniforms.uTime.value = t;
    mat.triGlow.uniforms.uPower.value = lit(0.69, 1) * breathe;
    mat.railGlow.uniforms.uPower.value = lit(0.7, 0.4);
    mat.nodeGlow.uniforms.uPower.value = lit(0.72, 0.6);
    mat.bulbGlow.uniforms.uPower.value = lit(0.72, 1.1);
    mat.tubeGlow.uniforms.uPower.value = lit(0.745, 0.9) * breathe;
    mat.vaneGlow.uniforms.uPower.value = lit(0.77, 0.42);
    mat.rimGlow.uniforms.uPower.value = lit(0.79, 0.4);
    mat.plasma.uniforms.uPower.value = lit(0.735, 1) - 0.03;
    mat.plasma.uniforms.uTime.value = t;
    mat.haze.uniforms.uPower.value = (lit(0.68, 0.16) - 0.03) * breathe;
    if (light.current) light.current.intensity = (lit(0.66, 3.4) - 0.03) * breathe;

    /* ── arms reach in for the build and retract as it ignites ── */
    const engage = easeOut(win(p, 0.34, 0.5)) * (1 - easeOut(win(p, 0.68, 0.84)));
    arms.current?.children.forEach((arm, i) => {
      arm.visible = engage > 0.02;
      const forearm = arm.children[1];
      forearm.rotation.z = lerp(-0.5, -1, engage) + Math.sin(t * 1.5 + i) * 0.05;
      forearm.children[0].rotation.z = lerp(0.2, 0.75, engage) + Math.sin(t * 1.1 + i * 2) * 0.06;
    });

    // Nothing but the specs is on stage until you are looking through them.
    // Tiny rather than hidden, so the GPU has everything ready beforehand.
    parts.current?.scale.setScalar(Math.max(0.001, easeOut(win(p, 0.31, 0.39))));

    /* ── the whole unit: settle above the name, and sway so the metal catches light ── */
    if (root.current) {
      const small = state.size.width < 640;
      const settle = easeOut(win(p, 0.8, 0.96));
      root.current.scale.setScalar(lerp(0.62, 1, easeOut(win(p, 0, 0.3))) * lerp(1, small ? 0.58 : 0.74, settle));
      root.current.position.y = lerp(0, small ? 1.0 : 0.8, settle);
      root.current.rotation.y = Math.sin(t * 0.42) * 0.12 + (1 - asm) * 0.25;
      root.current.rotation.x = lerp(0.35, 0, easeOut(win(p, 0.3, 0.7))) + Math.sin(t * 0.31) * 0.05;
    }
  });

  return (
    <group ref={root}>
      {children}
      <group ref={parts} scale={0.001}>
      <group ref={bezel} scale={0.001}>
        <Solid geometry={geo.bezel} material={mat.casing} />
        <mesh geometry={geo.bezelFace} material={mat.engraved} />
        <mesh geometry={geo.bezelLight} material={mat.rimGlow} position-z={0.055} />
        <Solid geometry={geo.screws} material={mat.steel} />
      </group>

      <group ref={vanes} scale={0.001}>
        <Solid geometry={geo.vaneRing} material={mat.dark} />
        <Solid geometry={geo.vanes} material={mat.steel} />
        <mesh geometry={geo.vaneLights} material={mat.vaneGlow} />
      </group>

      <group ref={housing} scale={0.001}>
        <Solid geometry={geo.wall} material={mat.casing} />
        <mesh geometry={geo.floor} material={mat.floor} receiveShadow />
        <mesh geometry={geo.plasma} material={mat.plasma} position-z={-0.19} />
        <Solid geometry={geo.track} material={mat.casing} />
        <mesh geometry={geo.trackLight} material={mat.railGlow} position-z={0.005} />
        <Solid geometry={geo.pins} material={mat.brass} />
      </group>

      <group ref={coils}>
        {COILS.map((c) => {
          const g = c.wide ? geo.wideCoil : geo.coil;
          return (
            <group key={c.angle} scale={0.001}>
              <Solid geometry={g.wire} material={mat.copper} />
              <Solid geometry={g.bobbin} material={mat.black} />
              <Solid geometry={g.clamps} material={mat.casing} />
            </group>
          );
        })}
      </group>

      <group ref={tubes}>
        {TUBES.map((d) => (
          <group key={d.angle} scale={0.001}>
            <Solid geometry={geo.trough} material={mat.dark} position-z={-0.07} />
            <mesh geometry={geo.tube} material={mat.tubeGlow} />
            <Solid geometry={geo.ferrules} material={mat.steel} />
          </group>
        ))}
      </group>

      <group ref={collar} position-z={0.08} scale={0.001}>
        <Solid geometry={geo.collar} material={mat.casing} />
        <Solid geometry={geo.teeth} material={mat.steel} />
        <mesh geometry={geo.dish} material={mat.dish} receiveShadow />
        <mesh geometry={geo.collarLight} material={mat.railGlow} position-z={-0.02} />
      </group>

      <group ref={frame} position-z={0.2} scale={0.001}>
        <Solid geometry={geo.frame} material={mat.frame} />
        <mesh geometry={geo.channel} material={mat.black} position-z={0.094} />
        <mesh geometry={geo.triTube} material={mat.triGlow} position-z={0.112} />
        <Solid geometry={geo.innerRail} material={mat.dark} position-z={-0.02} />
        <mesh geometry={geo.innerTube} material={mat.railGlow} position-z={0.0} />
      </group>

      <group ref={nodes}>
        {NODES.map((a) => (
          <group key={a} position={[Math.cos(a) * NODE_R, Math.sin(a) * NODE_R, 0.37]} scale={0.001}>
            <Solid geometry={geo.cup} material={mat.casing} />
            <mesh geometry={geo.cupLight} material={mat.nodeGlow} position-z={0.02} />
            <Solid geometry={geo.cupScrews} material={mat.brass} />
            <mesh geometry={geo.bulb} material={mat.bulbGlow} position-z={0.0} />
            <mesh geometry={geo.lens} material={mat.glass} renderOrder={2} />
          </group>
        ))}
      </group>

      <group ref={core} position-z={0.24} scale={0.001}>
        <mesh geometry={geo.core} material={mat.core} />
        <mesh geometry={geo.coreShell} material={mat.glass} renderOrder={2} />
        <pointLight ref={light} color="#8cecfa" distance={9} intensity={0} position={[0, 0, 0.95]} />
      </group>
      <mesh geometry={geo.haze} material={mat.haze} position-z={0.5} renderOrder={3} />

      <group ref={arms}>
        {ARMS.map((a) => (
          <group key={a} position={[Math.cos(a) * ARM_R, Math.sin(a) * ARM_R, 0.4]} rotation-z={a + Math.PI} visible={false}>
            <mesh geometry={geo.drum} material={mat.casing} />
            <group>
              {/* forearm, hinged at the elbow */}
              <group position-x={1.1}>
                <mesh geometry={geo.joint} material={mat.steel} />
                <mesh geometry={geo.link} material={mat.casing} position-x={0.5} scale={[0.85, 0.8, 0.8]} />
                <mesh geometry={geo.joint} material={mat.brass} position-x={0.96} scale={[0.7, 0.7, 0.8]} />
                <mesh geometry={geo.finger} material={mat.steel} position={[1.12, 0.07, 0]} rotation-z={0.35} />
                <mesh geometry={geo.finger} material={mat.steel} position={[1.12, -0.07, 0]} rotation-z={-0.35} />
              </group>
              <mesh geometry={geo.link} material={mat.casing} position-x={0.55} />
              <mesh geometry={geo.sleeve} material={mat.steel} position={[0.55, 0.11, 0]} />
            </group>
          </group>
        ))}
      </group>
      </group>
    </group>
  );
}
