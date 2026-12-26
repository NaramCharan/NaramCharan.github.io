/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js objects outside React. */
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bezel, CYAN, cut, glow, GOLD, lerp, lock, plate, rail, roundedRect, scrap, screw, spill, strike, turnedFace, weld, win, type Metals } from "./kit";
import { LIT, type Slot } from "./slot";

/**
 * Engineering Core: a terminal prompt as a halo-lit sign. A thick chamfered
 * chevron stands off a machined base plate with cyan light behind it, next to
 * a gold underscore that blinks like a cursor.
 */

const W = 2.1;
const H = 1.66;
const FLOOR = 0.04;
const CHEVRON = { x: -0.29, y: -0.07, w: 0.42, h: 0.38, half: 0.115 };
const CURSOR = { x: 0.47, y: -0.4, w: 0.62, h: 0.17 };

/** `>` as one mitred bar. */
function chevron() {
  const { w, h, half } = CHEVRON;
  const len = Math.hypot(w, h);
  const [nx, ny] = [(h / len) * half, (w / len) * half];
  const reach = half / (h / len); // where the mitre meets the axis
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + nx, h + ny);
  s.lineTo(w / 2 + reach, 0);
  s.lineTo(-w / 2 + nx, -h - ny);
  s.lineTo(-w / 2 - nx, -h + ny);
  s.lineTo(w / 2 - reach, 0);
  s.lineTo(-w / 2 - nx, h - ny);
  s.closePath();
  return s;
}

function build() {
  const bolt = screw(0.034);
  return {
    base: plate(W, H, 0.2, 0.2, 0.03),
    frame: bezel(W, H, 0.13, 0.12, 0.2, 0.026).translate(0, 0, 0.12),
    screen: plate(W - 0.2, H - 0.2, 0.04, 0.12, 0.004).translate(0, 0, FLOOR + 0.06),
    bar: plate(W - 0.3, 0.17, 0.05, 0.04, 0.012).translate(0, H / 2 - 0.235, FLOOR + 0.1),
    studs: weld(
      ...[0, 1, 2].map((i) =>
        turnedFace([[0.046, 0], [0.046, 0.016], [0.036, 0.026], [0.0001, 0.026]], 32).translate(-W / 2 + 0.27 + i * 0.13, H / 2 - 0.235, FLOOR + 0.12),
      ),
    ),
    rail: rail(W - 0.29, H - 0.29, 0.1, 0.012),
    bolts: weld(
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => bolt.clone().translate(x * (W / 2 - 0.085), y * (H / 2 - 0.085), 0.185)),
    ),
    chevron: cut(chevron(), 0.2, 0.034),
    cursor: cut(roundedRect(new THREE.Shape(), CURSOR.w, CURSOR.h, 0.03), 0.1, 0.02),
    cradle: bezel(CURSOR.w + 0.1, CURSOR.h + 0.1, 0.045, 0.13, 0.05, 0.014),
    halo: new THREE.PlaneGeometry(W - 0.28, H - 0.28),
  };
}

/** Distance to the prompt's two strokes, so light can fall off them on the screen. */
const HALO = /* glsl */ `
  uniform float uCursor;
  float line(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
  }
  vec3 light() {
    vec2 tip = vec2(${(CHEVRON.x + CHEVRON.w / 2).toFixed(3)}, ${CHEVRON.y.toFixed(3)});
    vec2 arm = vec2(${CHEVRON.w.toFixed(3)}, ${CHEVRON.h.toFixed(3)});
    float d = min(line(vP.xy, tip, tip + vec2(-arm.x, arm.y)), line(vP.xy, tip, tip - arm));
    vec2 q = abs(vP.xy - vec2(${CURSOR.x.toFixed(3)}, ${CURSOR.y.toFixed(3)})) - vec2(${(CURSOR.w / 2).toFixed(3)}, ${(CURSOR.h / 2).toFixed(3)});
    float c = length(max(q, 0.0));
    return vec3(0.02, 0.6, 0.82) * exp(-max(d - 0.1, 0.0) * 11.0) * 1.2
      + vec3(1.0, 0.42, 0.06) * exp(-c * 13.0) * 0.5 * uCursor;
  }`;

export default function Terminal({ slot, metals }: { slot: Slot; metals: Metals }) {
  const geo = useMemo(() => build(), []);
  const mat = useMemo(
    () => ({
      rail: glow(CYAN, "#8ff0ff"),
      cursor: glow(GOLD, "#ffd865"),
      halo: spill(HALO, { uCursor: { value: 0 } }),
    }),
    [],
  );
  useEffect(() => () => scrap({ geo, mat }), [geo, mat]);
  const plateRef = useRef<THREE.Group>(null);
  const prompt = useRef<THREE.Mesh>(null);
  const cursor = useRef<THREE.Group>(null);

  useFrame(() => {
    const { age, time, hover } = slot;
    const bright = 1 + hover * 0.35;
    const base = lock(win(age, 0.08, 0.62));
    if (plateRef.current) {
      plateRef.current.position.z = lerp(-1.4, 0, base);
      plateRef.current.rotation.x = lerp(-0.9, 0, base);
      plateRef.current.scale.setScalar(Math.max(0.001, lerp(0.5, 1, win(base, 0, 0.6))));
    }
    const a = lock(win(age, 0.4, 0.95));
    if (prompt.current) {
      prompt.current.position.set(lerp(-1.1, CHEVRON.x, a), CHEVRON.y, lerp(1.3, 0.27, a));
      prompt.current.rotation.y = lerp(-1.3, 0, a);
      prompt.current.scale.setScalar(Math.max(0.001, win(a, 0, 0.5)));
    }
    const b = lock(win(age, 0.58, 1.1));
    if (cursor.current) {
      cursor.current.position.set(lerp(1.2, CURSOR.x, b), CURSOR.y, lerp(1.3, 0.16, b));
      cursor.current.rotation.y = lerp(1.3, 0, b);
      cursor.current.scale.setScalar(Math.max(0.001, win(b, 0, 0.5)));
    }

    const on = strike(age, LIT) * bright;
    // A cursor's blink with soft edges; it dims, never goes out.
    const blink = 0.36 + 0.64 * THREE.MathUtils.smoothstep(Math.sin(time * 3.1), -0.35, 0.35);
    const caret = strike(age, LIT + 0.2) * bright * blink;
    mat.rail.uniforms.uPower.value = strike(age, LIT + 0.1) * bright * 0.45;
    mat.cursor.uniforms.uPower.value = caret * 0.62;
    mat.halo.uniforms.uPower.value = on;
    mat.halo.uniforms.uCursor.value = strike(age, LIT + 0.2) * blink;
    slot.cyan.at.set(CHEVRON.x - 0.1, 0.1, 0.75);
    slot.cyan.power = on * 0.45;
    slot.gold.at.set(CURSOR.x, CURSOR.y + 0.05, 0.6);
    slot.gold.power = caret * 0.22;
  });

  return (
    <group rotation={[0.24, -0.46, 0.02]}>
      <group ref={plateRef}>
        <mesh geometry={geo.base} material={metals.casing} castShadow receiveShadow />
        <mesh geometry={geo.frame} material={metals.casing} castShadow receiveShadow />
        <mesh geometry={geo.screen} material={metals.dark} receiveShadow />
        <mesh geometry={geo.bar} material={metals.casing} castShadow receiveShadow />
        <mesh geometry={geo.studs} material={metals.steel} castShadow />
        <mesh geometry={geo.bolts} material={metals.polished} />
        <mesh geometry={geo.rail} material={mat.rail} position-z={0.115} />
        <mesh geometry={geo.halo} material={mat.halo} position-z={FLOOR + 0.084} />
      </group>
      <mesh ref={prompt} geometry={geo.chevron} material={metals.steel} castShadow receiveShadow />
      <group ref={cursor}>
        <mesh geometry={geo.cradle} material={metals.steel} castShadow receiveShadow />
        <mesh geometry={geo.cursor} material={mat.cursor} position-z={0.03} />
      </group>
    </group>
  );
}
