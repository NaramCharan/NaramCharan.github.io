/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js material instances outside React rendering. */
"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EMITTER } from "./cradle";
import { NOISE } from "./noise";
import { glowAt, pulseHeight, type Panel, type Show } from "./show";

/** Height the light leaves the core at. */
const LENS = 0.3;

const light = (material: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) =>
  new THREE.ShaderMaterial({
    ...material,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    blending: THREE.AdditiveBlending,
  });

/**
 * The volume between the cradle's emitter ring and the terminal. A circle at
 * the bottom that closes to a line at the top, so whatever travels up it
 * lands exactly on the panel's lower edge, at any width.
 */
const LOFT = /* glsl */ `
  uniform vec2 uPanel; // half width, height
  vec3 loft(float angle, float v, float fill) {
    return vec3(
      cos(angle) * mix(${EMITTER.r.toFixed(3)}, uPanel.x, v) * fill,
      mix(${EMITTER.y.toFixed(3)}, uPanel.y, v),
      sin(angle) * mix(${EMITTER.r.toFixed(3)}, 0.03, v) * fill
    );
  }`;

export default function Beam({ show, panel }: { show: Show; panel: Panel }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const { cone, curtain, dust, motes, shared } = useMemo(() => {
    const shared = {
      uTime: { value: 0 },
      uRise: { value: 0 },
      uCore: { value: 0 },
      uRing: { value: 0 },
      uPulse: { value: -1 },
      uScan: { value: -1 },
      uPanel: { value: new THREE.Vector2(3, 0.9) },
      uDpr: { value: 1 },
    };

    // Light from the core, seen side on: a hot column that opens out to the panel.
    const cone = light({
      uniforms: shared,
      vertexShader: /* glsl */ `
        uniform vec2 uPanel; varying vec2 vQ;
        void main() {
          vQ = vec2(position.x * 2.0, position.y + 0.5);
          vec3 p = vec3(vQ.x * uPanel.x * 1.04, mix(${LENS.toFixed(2)}, uPanel.y, vQ.y), 0.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uRise, uCore, uPulse; uniform vec2 uPanel; varying vec2 vQ;
        ${NOISE}
        void main() {
          float v = clamp(vQ.y, 0.0, 1.0); // multisampling can step just outside, and pow() of that is NaN
          float x = vQ.x * uPanel.x * 1.04;
          float half_ = mix(0.36, uPanel.x, pow(v, 0.85));
          float u = x / half_;
          float inside = smoothstep(1.0, 0.94, abs(u));
          float across = (exp(-u * u * 3.2) + 0.2) * inside;
          // rays fan out from the core, so they are constant along u
          float rays = 0.5 + 0.75 * noise(vec2(u * 7.0 + 3.1, uTime * 0.22)) * noise(vec2(u * 23.0, 9.0 - uTime * 0.16)) * 2.0;
          float mist = 0.6 + 0.8 * fbm(vec2(x * 1.4, v * 1.9 - uTime * 0.22));
          float thin = pow(0.36 / half_, 0.55);
          float rise = smoothstep(uRise * 1.25, uRise * 1.25 - 0.25, v);
          float body = across * rays * mist * thin * smoothstep(0.0, 0.12, v) * 0.5;
          float land = exp(-(1.0 - v) * 9.0) * (exp(-u * u * 2.5) + 0.25) * 0.2 * rays * inside;
          float pulse = bell((v - uPulse) / 0.13) * (exp(-u * u * 1.6) + 0.15) * 0.8 * inside;
          vec3 cyan = vec3(0.02, 0.42, 0.56);
          vec3 hot = vec3(0.35, 0.95, 1.1);
          vec3 col = mix(cyan, hot, exp(-v * 5.0) * exp(-u * u * 3.0)) * body + cyan * land + mix(cyan, hot, 0.4) * pulse;
          gl_FragColor = vec4(col * rise * uCore + (hash(gl_FragCoord.xy) - 0.5) * 0.003 * body, 1.0);
        }`,
    });

    // The sheet of light around it, and the rings that climb it.
    const curtain = light({
      uniforms: shared,
      vertexShader: /* glsl */ `
        ${LOFT}
        varying vec2 vQ; varying vec3 vN; varying vec3 vV;
        void main() {
          vQ = uv;
          float a = uv.x * 6.2831853;
          vec3 p = loft(a, uv.y, 1.0);
          vec3 du = loft(a + 0.01, uv.y, 1.0) - p;
          vec3 dv = loft(a, uv.y + 0.01, 1.0) - p;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalMatrix * normalize(cross(dv, du)); vV = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uRise, uRing, uScan, uPulse; varying vec2 vQ; varying vec3 vN; varying vec3 vV;
        ${NOISE}
        void main() {
          float v = clamp(vQ.y, 0.0, 1.0);
          float edge = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 3.0);
          float streak = 0.55 + 0.9 * noise(vec2(vQ.x * 260.0, uTime * 0.5)) * noise(vec2(vQ.x * 60.0, 4.0 - uTime * 0.3));
          float rise = smoothstep(uRise * 1.2, uRise * 1.2 - 0.2, v);
          float sheet = (0.10 * edge * (1.0 - 0.5 * v) + 0.12 * exp(-v * 16.0)) * streak;
          float w = max(fwidth(v), 0.0035);
          float ring = bell((v - uScan) / w) * 0.3 + step(v, uScan) * exp(-(uScan - v) * 26.0) * 0.045;
          ring *= smoothstep(0.0, 0.1, uScan) * step(0.0, uScan);
          float pulse = bell((v - uPulse) / 0.05) * 0.35;
          gl_FragColor = vec4(vec3(0.02, 0.5, 0.66) * (sheet + ring + pulse) * rise * uRing, 1.0);
        }`,
    });

    const COUNT = 260;
    const seeds = new Float32Array(COUNT * 4).map((_, i) => {
      const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; // fixed scatter, same every visit
      return s - Math.floor(s);
    });
    const motes = new THREE.BufferGeometry()
      .setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3))
      .setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
    const dust = light({
      uniforms: shared,
      vertexShader: /* glsl */ `
        ${LOFT}
        ${NOISE}
        uniform float uTime, uRise, uDpr, uPulse; attribute vec4 seed; varying float vA;
        void main() {
          float v = fract(seed.x + uTime * mix(0.02, 0.055, seed.y));
          float a = seed.z * 6.2831853 + uTime * 0.05 * (seed.w - 0.5);
          float fill = sqrt(seed.w) * 0.96;
          vec3 p = loft(a, v, fill);
          p.xz += 0.05 * vec2(sin(uTime * 0.6 + seed.x * 40.0), cos(uTime * 0.5 + seed.y * 40.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float near = pow(seed.y, 6.0);
          gl_PointSize = mix(1.6, 4.2, near) * uDpr;
          float lit = bell(p.x / (0.5 + v * uPanel.x * 0.7)) + 0.18;
          float wake = 1.0 + 3.0 * bell((v - uPulse) / 0.12);
          vA = smoothstep(0.0, 0.15, v) * smoothstep(1.0, 0.85, v) * lit * wake
             * (0.6 + 0.4 * sin(uTime * (0.8 + seed.z) + seed.x * 50.0)) * mix(0.75, 0.3, near)
             * smoothstep(uRise, uRise - 0.2, v);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(0.22, 0.75, 0.88) * vA * smoothstep(1.0, 0.1, d), 1.0);
        }`,
    });
    return { cone, curtain, dust, motes, shared };
  }, []);
  useEffect(
    () => () => [cone, curtain, dust, motes].forEach((x) => x.dispose()),
    [cone, curtain, dust, motes],
  );

  useFrame(() => {
    shared.uTime.value = show.t;
    shared.uRise.value = show.beam;
    shared.uCore.value = Math.min(1.6, glowAt(show, 0));
    shared.uRing.value = Math.min(1.8, glowAt(show, EMITTER.r));
    shared.uPulse.value = show.pulse < 2 ? pulseHeight(show) : -1;
    shared.uScan.value = show.scan;
    shared.uPanel.value.set(panel.half, panel.bottom);
    shared.uDpr.value = dpr;
  });

  return (
    <>
      <mesh material={cone} frustumCulled={false} renderOrder={4}>
        <planeGeometry />
      </mesh>
      <mesh material={curtain} frustumCulled={false} renderOrder={5}>
        <planeGeometry args={[1, 1, 160, 24]} />
      </mesh>
      <points geometry={motes} material={dust} frustumCulled={false} renderOrder={6} />
    </>
  );
}
