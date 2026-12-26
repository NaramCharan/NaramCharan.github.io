/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js material instances outside React rendering. */
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import Reactor3D from "../reactor3d/Reactor3D";
import { skipDarkLights } from "../three/skipDarkLights";
import { buildCradle } from "./cradle";
import { backlight, neon, prism } from "./glow";
import { glowAt, type Show } from "./show";
import { weld } from "./weld";

type Power = { value: number };

function* weldAll(groups: THREE.Object3D[]) {
  for (const group of groups) yield* weld(group);
}

/** Every light in the reactor, with its distance from the core. */
function lightsIn(reactor: THREE.Object3D) {
  const found = new Map<THREE.ShaderMaterial, number>();
  reactor.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.ShaderMaterial) || !o.material.uniforms.uPower) return;
    const offCentre = Math.hypot(o.parent!.position.x, o.parent!.position.y); // tubes and corner nodes
    o.geometry.computeBoundingBox();
    const reach = offCentre > 0.5 ? offCentre : Math.min(2.1, o.geometry.boundingBox!.max.x);
    found.set(o.material, Math.max(found.get(o.material) ?? 0, reach));
  });
  return [...found].map(([m, reach]) => ({ power: m.uniforms.uPower as Power, reach }));
}

/**
 * The hero's reactor on its back in a cradle, face up. The hero's own scroll
 * choreography is pinned at its last frame (built and lit); this component
 * undoes the pose that frame has and takes over the brightness, so ignition
 * and pulses can run outward from the core here too.
 */
export default function Machine({ show, cradle }: { show: Show; cradle: RefObject<THREE.Group | null> }) {
  const built = useRef(1);
  const bed = useRef<THREE.Group>(null);
  const lights = useRef<{ power: Power; reach: number }[]>([]);
  const lamp = useRef<THREE.PointLight>(null);
  const welded = useRef<THREE.Mesh[]>([]);
  const welding = useRef<Generator<THREE.Mesh>>(undefined);

  const geo = useMemo(() => buildCradle(), []);
  const mat = useMemo(() => {
    const metal = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ metalness: 1, ...o });
    return skipDarkLights({
      body: metal({ color: "#34424d", roughness: 0.36, anisotropy: 0.75, clearcoat: 0.25, clearcoatRoughness: 0.3 }),
      fins: metal({ color: "#3a4853", roughness: 0.36 }),
      brass: metal({ color: "#ffb347", roughness: 0.28, emissive: "#7a4300", emissiveIntensity: 0.3 }),
      emitter: neon(0.85),
      underglow: neon(0.7),
      backlight: backlight(),
      core: prism(0.4, 0.072),
      clamps: metal({ color: "#3c4a55", roughness: 0.32, clearcoat: 0.3 }),
    });
  }, []);
  useEffect(
    () => () => [...Object.values(geo), ...Object.values(mat)].forEach((x) => x.dispose()),
    [geo, mat],
  );
  useEffect(
    () => () => {
      welded.current.forEach((mesh) => mesh.removeFromParent().geometry.dispose());
      lights.current = welded.current = [];
      show.built = false;
    },
    [show],
  );

  useLayoutEffect(() => {
    bed.current?.traverse((o) => {
      if (!(o instanceof THREE.PointLight)) return;
      lamp.current = o;
      (o.parent!.children[0] as THREE.Mesh).material = mat.core; // the core lies beside its lamp
    });
  }, [mat]);

  // Runs after Reactor3D's own update: children subscribe first.
  useFrame(({ scene }) => {
    const root = bed.current?.children[0];
    if (!bed.current || !root) return;
    if (!lights.current.length) {
      // now that the parts are in place
      lights.current = lightsIn(bed.current);
      welding.current = weldAll([...root.children]);
    }
    // A few parts a frame, before anything is shown (see firstDraws).
    for (const start = performance.now(); !show.built && performance.now() - start < 6; ) {
      const next = welding.current!.next();
      if (next.done) show.built = true;
      else welded.current.push(next.value);
    }
    root.position.set(0, 0, 0);
    root.scale.setScalar(1);
    root.rotation.set(0, 0, Math.sin(show.t * 0.16) * 0.07); // a slow turn, so highlights travel over the metal
    lights.current.forEach(({ power, reach }) => (power.value *= 1.1 * glowAt(show, reach)));
    if (lamp.current) lamp.current.intensity *= 1.1 * glowAt(show, 0);
    mat.emitter.uniforms.uPower.value = glowAt(show, 2.5);
    mat.core.uniforms.uPower.value = glowAt(show, 0) * (1 + Math.sin(show.t * 1.7) * 0.05);
    mat.core.uniforms.uTime.value = show.t;
    mat.backlight.uniforms.uPower.value = glowAt(show, 2.65);
    mat.backlight.uniforms.uTime.value = show.t;
    mat.underglow.uniforms.uPower.value = glowAt(show, 2.8);
    scene.environmentRotation.y = Math.sin(show.t * 0.13) * 0.16; // the studio light drifts across the rings
    // The studio comes up with the machine: before that it is a silhouette.
    scene.environmentIntensity = 0.16 + 0.84 * Math.min(1, Math.max(0, show.spread) / 1.2);
  });

  return (
    <>
      <group ref={bed} rotation-x={-Math.PI / 2}>
        <Reactor3D progress={built} />
      </group>
      <group ref={cradle}>
        <mesh geometry={geo.body} material={mat.body} castShadow receiveShadow />
        <mesh geometry={geo.fins} material={mat.fins} />
        <mesh geometry={geo.clamps} material={mat.clamps} castShadow receiveShadow />
        <mesh geometry={geo.bolts} material={mat.brass} />
        <mesh geometry={geo.backlight} material={mat.backlight} />
        <mesh geometry={geo.emitter} material={mat.emitter} />
        <mesh geometry={geo.underglow} material={mat.underglow} />
      </group>
    </>
  );
}
