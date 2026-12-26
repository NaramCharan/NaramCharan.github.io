/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js objects outside React. */
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { block, CYAN, glow, GOLD, lerp, lock, scrap, screw, spill, strike, TAU, turned, weld, win, type Metals } from "./kit";
import { LIT, type Slot } from "./slot";

/**
 * Data Intelligence: a database as a stack of turned drums, light burning in
 * the gaps and a ring of data lights round each. The middle drum slides out
 * to be read, then home again.
 */

const R = 0.92;
const HEIGHT = 0.46;
const PITCH = 0.61;
const DRUMS = [-PITCH, 0, PITCH];
const LEDS = 28;

const around = (part: THREE.BufferGeometry, count: number, place: (g: THREE.BufferGeometry, i: number) => THREE.BufferGeometry) =>
  weld(...Array.from({ length: count }, (_, i) => place(part.clone(), i).rotateY((i / count) * TAU)));

function build() {
  const h = HEIGHT / 2;
  return {
    drum: turned([
      [0.0001, -h], [R - 0.07, -h], [R - 0.02, -h + 0.045], [R, -h + 0.05], [R, -0.075], [R - 0.012, -0.065], [R - 0.04, -0.06],
      [R - 0.04, 0.06], [R - 0.012, 0.065], [R, 0.075], [R, h - 0.05], [R - 0.045, h],
      [R - 0.17, h], [R - 0.185, h - 0.03], [R - 0.225, h - 0.03], [R - 0.24, h], [0.44, h], [0.42, h - 0.025], [0.0001, h - 0.035],
    ], 160),
    channel: new THREE.TorusGeometry(R - 0.205, 0.017, 10, 128).rotateX(Math.PI / 2).translate(0, h - 0.012, 0),
    hub: turned([[0.34, h - 0.03], [0.34, h + 0.02], [0.315, h + 0.045], [0.24, h + 0.045], [0.225, h + 0.025], [0.12, h + 0.025], [0.11, h + 0.05], [0.0001, h + 0.055]], 72),
    hubRing: new THREE.TorusGeometry(0.232, 0.016, 10, 72).rotateX(Math.PI / 2).translate(0, h + 0.043, 0),
    screws: around(screw(0.026).rotateX(-Math.PI / 2), 8, (g) => g.translate(0.565, h + 0.004, 0)),
    // small lights set into the groove round the drum
    leds: around(new THREE.CapsuleGeometry(0.02, 0.045, 4, 10).rotateX(Math.PI / 2).deleteAttribute("uv"), LEDS, (g) => g.translate(R - 0.032, 0, 0)),
    fins: around(block(0.03, 0.09, 0.02, 0.006), LEDS, (g) => g.translate(R - 0.034, 0, 0).rotateY(TAU / LEDS / 2)),
    // what burns between the drums
    light: new THREE.CylinderGeometry(R - 0.2, R - 0.2, PITCH - HEIGHT + 0.02, 96, 1, true),
    pool: new THREE.RingGeometry(0.4, R - 0.03, 96, 1).rotateX(-Math.PI / 2),
    posts: around(new THREE.CylinderGeometry(0.035, 0.035, PITCH * 2, 16).toNonIndexed(), 3, (g) => g.translate(0.8, 0, 0)),
  };
}

export default function Database({ slot, metals }: { slot: Slot; metals: Metals }) {
  const geo = useMemo(() => build(), []);
  const mat = useMemo(
    () => ({
      leds: DRUMS.map(() => glow(CYAN)),
      channel: glow(CYAN, "#8ff0ff"),
      gap: glow(CYAN, "#8ff0ff"),
      hub: glow(GOLD, "#ffe08a"),
      pool: spill(/* glsl */ `
        vec3 light() {
          float r = length(vP.xz);
          return vec3(0.02, 0.62, 0.86) * (exp(-abs(r - ${(R - 0.2).toFixed(2)}) * 9.0));
        }`),
    }),
    [],
  );
  useEffect(() => () => scrap({ geo, mat }), [geo, mat]);
  const drums = useRef<THREE.Group>(null);
  const lights = useRef<THREE.Group>(null);

  useFrame(() => {
    const { age, time, hover } = slot;
    const bright = 1 + hover * 0.35;
    // The middle drum slides out, holds, slides back: a slow read.
    const cycle = (time * 0.11) % 1;
    const out = THREE.MathUtils.smootherstep(cycle, 0.08, 0.26) * (1 - THREE.MathUtils.smootherstep(cycle, 0.62, 0.82));
    const slide = lerp(0.07, 0.2, out);

    drums.current?.children.forEach((g, i) => {
      const k = lock(win(age, 0.08 + i * 0.17, 0.62 + i * 0.17));
      g.position.y = lerp(DRUMS[i] + (i === 0 ? -0.35 : 0.5), DRUMS[i], k);
      g.position.x = i === 1 ? slide * k : 0;
      g.position.z = i === 1 ? slide * 0.75 * k : 0;
      g.rotation.y = lerp(i % 2 ? -2.6 : 2.6, 0, k) + time * (i === 1 ? 0.12 : -0.05);
      g.scale.setScalar(Math.max(0.001, lerp(0.4, 1, win(k, 0, 0.6))));
      const reading = i === 1 ? out * 0.5 : 0;
      mat.leds[i].uniforms.uPower.value = strike(age, LIT + 0.12 + i * 0.1) * bright * (0.7 + reading);
    });
    if (lights.current) lights.current.visible = age > LIT - 0.05;
    const on = strike(age, LIT) * bright;
    mat.gap.uniforms.uPower.value = on * (0.9 + Math.sin(time * 1.7) * 0.05);
    mat.pool.uniforms.uPower.value = on * 0.9;
    mat.channel.uniforms.uPower.value = strike(age, LIT + 0.3) * bright * 0.5;
    mat.hub.uniforms.uPower.value = strike(age, LIT + 0.4) * bright * 0.8;
    slot.cyan.at.set(0, 0, 1.5);
    slot.cyan.power = on * 0.7;
  });

  return (
    <group rotation={[0.5, 0, 0]} scale={0.94}>
      <group ref={drums}>
        {DRUMS.map((_, i) => (
          <group key={i}>
            <mesh geometry={geo.drum} material={i === 1 ? metals.steel : metals.casing} castShadow receiveShadow />
            <mesh geometry={geo.fins} material={metals.dark} />
            <mesh geometry={geo.leds} material={mat.leds[i]} />
            {i === 2 && (
              <>
                <mesh geometry={geo.channel} material={mat.channel} />
                <mesh geometry={geo.hub} material={metals.polished} castShadow receiveShadow />
                <mesh geometry={geo.hubRing} material={mat.hub} />
                <mesh geometry={geo.screws} material={metals.polished} />
              </>
            )}
          </group>
        ))}
      </group>
      <group ref={lights}>
        {[-1, 1].map((side) => (
          <group key={side} position-y={(side * PITCH) / 2}>
            <mesh geometry={geo.light} material={mat.gap} />
            <mesh geometry={geo.pool} material={mat.pool} position-y={-(PITCH - HEIGHT) / 2 + 0.004} />
          </group>
        ))}
      </group>
    </group>
  );
}
