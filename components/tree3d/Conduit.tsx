/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js material instances outside React rendering. */
"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import Part from "./Part";
import { barrel, clamp, display, ferrule, hub, neck, onto, Pipe, socket, tube, wing, winding } from "./parts";
import { buildConduitMaterials, CYAN, gas, GOLD, type Gas } from "./materials";
import { conduit, PATH } from "./signal";
import type { Layout } from "./useLayout";

/**
 * The machine at the top of the tree.
 *
 * Root vessel (framed display for the label, plasma burning in a glass cell on
 * each side) → stem → splitter → one bent gas tube per branch, each ending in
 * a socket on that branch's header. On phones the branches are stacked, so
 * there is one straight tube to the first of them.
 */

// The label and the branch headers lie at z = 0; the machine sits behind them.
const VESSEL_Z = -0.6;
const LINE_Z = -0.35;
const TUBE = 0.112;

const Solid = (props: ThreeElements["mesh"]) => <mesh castShadow receiveShadow {...props} />;

/** Free everything a memo built when it is rebuilt or the canvas goes. */
function useOwned<T extends object>(build: () => T, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo -- callers pass the numbers the geometry depends on
  const made = useMemo(build, deps);
  useEffect(
    () => () => {
      const free = (o: object) =>
        Object.values(o).forEach((v) => {
          if (v instanceof THREE.MeshPhysicalMaterial) v.map?.dispose();
          if (v instanceof THREE.BufferGeometry || v instanceof THREE.Material) v.dispose();
          else if (v && typeof v === "object" && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype)) free(v);
        });
      free(made);
    },
    [made],
  );
  return made;
}

const buildShared = () => ({ hub: hub(), neck: neck(), ferrule: ferrule(), clamp: clamp(), socket: socket(), igniter: winding(0.136, 0.26, 7, 0.0135) });

/** Cut in two goes, a task each, so the scroll is never held up. `children` come once the machine stands. */
export default function Conduit({ layout, children }: { layout: Layout; children: ReactNode }) {
  const mat = useOwned(buildConduitMaterials, []);
  const shared = useOwned(buildShared, []);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const next = setTimeout(() => setCut(true));
    return () => clearTimeout(next);
  }, []);
  if (!cut) return null;
  return (
    <>
      <Machine layout={layout} mat={mat} shared={shared} />
      {children}
    </>
  );
}

function Machine({ layout, mat, shared }: { layout: Layout; mat: ReturnType<typeof buildConduitMaterials>; shared: ReturnType<typeof buildShared> }) {
  const { root, hub: split, ports } = layout;
  const forked = ports.length > 1;
  const reach = Math.min(3.05, layout.width / 2 - 0.08); // half the vessel's length
  const wingLength = reach - root.w / 2 + 0.03;

  const vessel = useOwned(() => ({ display: display(root.w, root.h), barrel: barrel(root.w / 2 - 0.02), wing: wing(wingLength) }), [root.w, root.h, wingLength]);

  const neckY = root.y - 0.44;
  const pipes = useOwned(() => {
    const glazed = (curve: Pipe, r: number, segments: number) => ({
      gas: tube(curve, segments, r * 0.86, 26),
      glass: tube(curve, segments, r, 28),
    });
    const stem = new Pipe([[root.x, neckY - 0.1], [root.x, split.y + split.r]], 0, LINE_Z, LINE_Z);
    const arms = ports.map((port, i) => {
      const side = forked ? (i ? 1 : -1) : 0;
      const end: [number, number] = [port.x, port.y + 0.2];
      const curve = forked
        ? new Pipe([[split.x + side * split.r, split.y], [port.x, split.y], end], 0.46, LINE_Z, 0)
        : new Pipe([[split.x, split.y - split.r], end], 0, LINE_Z, 0);
      const length = curve.getLength();
      const at = (distance: number, back = false) => onto(curve, distance / length, back);
      const hue = i ? GOLD : CYAN;
      return {
        side,
        curve,
        hue: i,
        port,
        ...glazed(curve, TUBE, forked ? 80 : 16),
        gasMaterial: gas(hue, PATH.arm[0], PATH.arm[1], length, { color: CYAN.color, hot: CYAN.hot }),
        start: forked ? at(split.r * 0.19 + 0.02) : null,
        igniter: forked ? at(split.r * 0.19 + 0.27) : null,
        clamp: forked ? at(length * 0.43) : null,
        end: forked ? at(length - 0.11, true) : null,
      };
    });
    return {
      stem: { ...glazed(stem, TUBE * 1.12, 4), gasMaterial: gas(CYAN, PATH.stem[0], PATH.stem[1], stem.getLength()) },
      arms,
    };
  }, [forked, root.x, neckY, split.x, split.y, split.r, JSON.stringify(ports)]);

  const plasma = useOwned(() => ({ gas: gas(CYAN, PATH.core, PATH.core, vessel.wing.core) }), [vessel]);

  const rootLights = useRef<THREE.Group>(null);
  const hubLight = useRef<THREE.PointLight>(null);
  const portLights = useRef<THREE.Group>(null);
  const runners = useRef<THREE.Group>(null);
  const spot = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const { lit, pulse } = conduit;
    const breathe = 1 + Math.sin(t * 1.7) * 0.05 + Math.sin(t * 4.3) * 0.02;
    /** Brightness of a lamp at `at` on the route: off, struck, then steady, plus the passing pulse. */
    const power = (at: number, hold: number, kick: number) => {
      const on = THREE.MathUtils.smoothstep(lit, at, at + 0.03);
      const strike = lit < 1 ? on * Math.exp(-Math.max(0, lit - at) * 9) : 0;
      const d = pulse - at;
      const hit = d < 0 ? Math.exp(-d * d * 900) : Math.exp(-d * 9);
      return on * hold * breathe + (strike + hit * on) * kick;
    };

    const tubes: Gas[] = [plasma.gas, pipes.stem.gasMaterial, ...pipes.arms.map((a) => a.gasMaterial)];
    tubes.forEach(({ uniforms: u }) => {
      u.uTime.value = t;
      u.uLit.value = lit * 1.05;
      u.uPulse.value = pulse;
      u.uPower.value = breathe;
    });
    plasma.gas.uniforms.uPower.value = power(PATH.core, 1.15, 0.8);
    plasma.gas.uniforms.uPulse.value = -1; // both cells flash whole, through uPower

    const set = (m: { uniforms: { uPower: { value: number } } }, v: number) => (m.uniforms.uPower.value = 0.02 + v);
    set(mat.rootLamp, power(PATH.core, 0.6, 0.7));
    set(mat.railGlow, power(PATH.hub, 0.5, 0.6));
    set(mat.hubLeft, power(PATH.hub, 0.62, 0.8));
    set(mat.hubRight, power(PATH.hub, 0.62, 0.8));
    set(mat.core, power(PATH.hub, 0.85, 0.7));
    mat.core.uniforms.uTime.value = t;
    set(mat.portLeft, power(0.97, 0.6, 1));
    set(mat.portRight, power(0.97, 0.6, 1));

    rootLights.current?.children.forEach((light, i) => {
      (light as THREE.PointLight).intensity = power(PATH.core, i ? 0.9 : 1.3, 1.6);
    });
    if (hubLight.current) hubLight.current.intensity = power(PATH.hub, 0.7, 1.4);
    portLights.current?.children.forEach((light) => {
      (light as THREE.PointLight).intensity = power(0.97, 0.5, 1.6);
    });
    // the pulse carries its own light past the ferrules and clamps
    runners.current?.children.forEach((child, i) => {
      const light = child as THREE.PointLight;
      const along = (pulse - PATH.arm[0]) / (PATH.arm[1] - PATH.arm[0]);
      const inside = along > 0 && along < 1;
      light.intensity = inside ? 1.5 : 0;
      if (inside) light.position.copy(pipes.arms[i].curve.getPointAt(along, spot)).setZ(spot.z + 0.22);
    });
  });

  const w = vessel.wing;
  return (
    <>
      <mesh material={mat.shade} receiveShadow position={[0, ports[0].y + 3, VESSEL_Z - 0.5]}>
        <planeGeometry args={[layout.width * 1.1, 6]} />
      </mesh>

      {/* ── root vessel ── */}
      <group position={[root.x, root.y, 0]}>
        <Part at={[0, 0.3]} from={[0, 0, 2.4]} turn={[0.5, 0, 0]}>
          <Solid geometry={vessel.display.frame} material={mat.frame} customDepthMaterial={mat.frameShadow} position-z={-0.03} />
          <mesh geometry={vessel.display.glass} material={mat.screen} position-z={-0.035} receiveShadow />
          <mesh geometry={vessel.display.line} material={mat.rootLamp} position-z={-0.012} />
          <Solid geometry={vessel.display.screws} material={mat.steel} position-z={0.05} />
        </Part>
        <Part at={[0.06, 0.36]} from={[0, 1.2, -1.5]} turn={[2.4, 0, 0]} position-z={VESSEL_Z}>
          <Solid geometry={vessel.barrel} material={mat.casing} />
        </Part>
        <Part at={[0.3, 0.5]} from={[0, -1.1, 0]} turn={[0, 5, 0]} position={[0, -0.44, LINE_Z]}>
          <Solid geometry={shared.neck} material={mat.steel} />
        </Part>
        {[1, -1].map((side) => (
          <group key={side} position={[side * (root.w / 2 - 0.03), 0, VESSEL_Z]} scale-x={side}>
            <Part at={[0.12, 0.4]} from={[1.6, 0, 0]} turn={[4, 0, 0]}>
              <Solid geometry={w.flange} material={mat.casing} />
              {w.bobbin && <Solid geometry={w.bobbin} material={mat.black} position-x={w.at.coil} />}
              {w.copper && <Solid geometry={w.copper} material={mat.copper} position-x={w.at.coil} />}
            </Part>
            <Part at={[0.2, 0.5]} from={[2.4, 0, 0]} turn={[-5, 0, 0]}>
              {w.collar && <Solid geometry={w.collar} material={mat.steel} position-x={w.at.collar} />}
              <group position-x={w.at.core} visible={w.core > 0.12}>
                <Solid geometry={w.rods} material={mat.steel} />
                <Solid geometry={w.cones} material={mat.steel} />
                <mesh geometry={w.glass} material={mat.smoke} renderOrder={1} />
                <mesh geometry={w.plasma} material={plasma.gas} renderOrder={2} />
                <mesh geometry={w.glass} material={mat.glass} renderOrder={3} />
              </group>
            </Part>
            <Part at={[0.28, 0.58]} from={[3.2, 0, 0]} turn={[7, 0, 0]} position-x={w.at.cap}>
              <Solid geometry={w.cap} material={mat.casing} />
              <mesh geometry={w.capLight} material={mat.rootLamp} />
            </Part>
          </group>
        ))}
        {/* one under the display, one in front of each plasma cell */}
        <group ref={rootLights}>
          {[0, 1, -1].map((side) => (
            <pointLight key={side} color="#8cecfa" distance={side ? 2.6 : 5} position={side ? [side * (root.w / 2 + w.at.core + w.core / 2), 0.1, 0.25] : [0, -0.75, 0.35]} />
          ))}
        </group>
      </group>

      {/* ── stem ── */}
      <Part at={[0.4, 0.62]} from={[0, -0.9, 0]} origin={[split.x, split.y, LINE_Z]}>
        <mesh geometry={pipes.stem.glass} material={mat.smoke} renderOrder={1} />
        <mesh geometry={pipes.stem.gas} material={pipes.stem.gasMaterial} renderOrder={2} />
        <mesh geometry={pipes.stem.glass} material={mat.glass} renderOrder={3} />
      </Part>

      {/* ── splitter ── */}
      <group position={[split.x, split.y, LINE_Z + split.r * 0.19]} scale={split.r}>
        <Part at={[0.34, 0.64]} from={[0, 0, 4]} turn={[0, 0, -4.5]}>
          <Solid geometry={shared.hub.casing} material={mat.casing} />
          <Solid geometry={shared.hub.screws} material={mat.steel} />
          <mesh geometry={shared.hub.floor} material={mat.floor} receiveShadow />
          <mesh geometry={shared.hub.left} material={mat.hubLeft} position-z={0.03} />
          <mesh geometry={shared.hub.right} material={forked ? mat.hubRight : mat.hubLeft} position-z={0.03} />
          <Solid geometry={shared.hub.bobbin} material={mat.black} />
          <Solid geometry={shared.hub.copper} material={mat.copper} />
          <Solid geometry={shared.hub.clamps} material={mat.steel} />
          <Solid geometry={shared.hub.collar} material={mat.casing} />
          <mesh geometry={shared.hub.collarLight} material={mat.railGlow} position-z={0.0} />
          <mesh geometry={shared.hub.core} material={mat.core} position-z={0.0} />
          <mesh geometry={shared.hub.lens} material={mat.glass} renderOrder={3} />
        </Part>
        {(forked ? [0, Math.PI / 2, -Math.PI / 2] : [0, Math.PI]).map((a) => (
          <Part key={a} at={[0.5, 0.7]} from={[0, 1.6, 0]} turn={[0, 6, 0]} rotation-z={a} position-z={-0.19}>
            <Solid geometry={shared.hub.port} material={mat.steel} />
          </Part>
        ))}
        <pointLight ref={hubLight} color="#8cecfa" distance={4} position={[0, 0, 0.9]} />
      </group>

      {/* ── tubes to the branches ── */}
      {pipes.arms.map((arm) => (
        <group key={arm.hue}>
          <Part at={[0.52, 0.8]} from={[arm.side * 1.9, forked ? 0 : -1.2, 0.6]} origin={[split.x, split.y, LINE_Z]}>
            <mesh geometry={arm.glass} material={mat.smoke} renderOrder={1} />
            <mesh geometry={arm.gas} material={arm.gasMaterial} renderOrder={2} />
            <mesh geometry={arm.glass} material={mat.glass} renderOrder={3} />
          </Part>
          <Part at={[0.6, 0.82]} from={[arm.side * 1.6, forked ? 0 : -1, 0]} origin={[split.x, split.y, LINE_Z]}>
            {arm.start && <Solid geometry={shared.ferrule} material={mat.steel} {...arm.start} />}
            {arm.igniter && <Solid geometry={shared.igniter} material={mat.copper} {...arm.igniter} />}
          </Part>
          {arm.clamp && (
            <Part at={[0.72, 0.92]} from={[0, 0, 1.6]} {...arm.clamp}>
              <Solid geometry={shared.clamp.ring} material={mat.steel} />
              <Solid geometry={shared.clamp.post} material={mat.dark} />
              <Solid geometry={shared.clamp.ears} material={mat.dark} position-z={-0.1} />
              <Solid geometry={shared.clamp.screws} material={mat.brass} position-z={-0.1} />
            </Part>
          )}
          {arm.end && (
            <Part at={[0.76, 0.96]} from={[0, 1, 0]} turn={[0, 5, 0]} {...arm.end}>
              <Solid geometry={shared.ferrule} material={mat.steel} />
            </Part>
          )}
          <group position={[arm.port.x, arm.port.y, 0]}>
            <Part at={[0.66, 0.9]} from={[0, 0.9, 0.6]} turn={[0, 6, 0]}>
              <Solid geometry={shared.socket.base} material={mat.casing} />
              <Solid geometry={shared.socket.bolts} material={mat.steel} />
              <mesh geometry={shared.socket.light} material={arm.hue ? mat.portRight : mat.portLeft} />
            </Part>
            <Part at={[0.62, 0.84]} from={[0, 0, 1.6]}>
              <Solid geometry={shared.socket.rail} material={mat.frame} customDepthMaterial={mat.frameShadow} position-y={-0.03} />
              <Solid geometry={shared.socket.railScrews} material={mat.steel} position-y={-0.03} />
            </Part>
          </group>
        </group>
      ))}
      <group ref={portLights}>
        {pipes.arms.map((arm) => (
          <pointLight key={arm.hue} color={arm.hue ? "#ffc070" : "#8cecfa"} distance={2.4} position={[arm.port.x, arm.port.y + 0.45, 0.4]} />
        ))}
      </group>
      <group ref={runners}>
        {pipes.arms.map((arm) => (
          <pointLight key={arm.hue} color={arm.hue ? "#ffc070" : "#8cecfa"} distance={1.8} intensity={0} />
        ))}
      </group>
    </>
  );
}
