"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { FLOOR as RADIUS } from "./swarm";

/** The projector the shapes stand on: a turned metal ring with a light line in it, round a dark floor. */

function build() {
  // Each step of the profile is its own band, so the machined edges stay crisp.
  const profile = [
    [RADIUS + 0.2, -0.16], [RADIUS + 0.22, -0.13], [RADIUS + 0.22, -0.03], [RADIUS + 0.19, 0], [RADIUS + 0.1, 0],
    [RADIUS + 0.09, -0.025], [RADIUS + 0.05, -0.025], [RADIUS + 0.04, 0], [RADIUS, 0], [RADIUS - 0.03, -0.03],
  ];
  const bands = profile.slice(1).map(([r, y], i) =>
    new THREE.LatheGeometry([new THREE.Vector2(...(profile[i] as [number, number])), new THREE.Vector2(r, y)], 200),
  );
  const metal = new THREE.MeshStandardMaterial({ color: "#5b6b78", metalness: 1, roughness: 0.34, side: THREE.DoubleSide });
  const line = new THREE.MeshBasicMaterial({ color: new THREE.Color("#22d3ee").multiplyScalar(1.7) });

  // Black glass: it only darkens the reflections under it and carries the scale.
  const floor = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vFloor;
      void main() { vFloor = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vFloor;
      void main() {
        float r = length(vFloor);
        float mark = atan(vFloor.y, vFloor.x) / 6.2831853 * 120.0;
        float px = max(fwidth(r), 0.004);
        float along = min(fwidth(vFloor.x) + fwidth(vFloor.y), 0.05) * 120.0 / (6.2831853 * r);
        float tick = smoothstep(along + 0.07, 0.07, abs(fract(mark + 0.5) - 0.5));
        tick *= step(2.44, r) * step(r, mod(floor(mark + 0.5), 10.0) < 0.5 ? 2.57 : 2.5);
        float ring = smoothstep(px * 1.5, 0.0, abs(r - 2.4)) + 0.5 * smoothstep(px * 1.5, 0.0, abs(r - 1.7));
        float spill = exp(-(${RADIUS.toFixed(2)} - r) * 7.0);
        gl_FragColor = vec4(vec3(0.004, 0.008, 0.014) + vec3(0.03, 0.42, 0.54) * (tick * 0.5 + ring * 0.2 + spill * 0.16), 0.45);
      }`,
  });
  return { bands, metal, line, floor, tube: new THREE.TorusGeometry(RADIUS + 0.07, 0.012, 8, 200), disc: new THREE.CircleGeometry(RADIUS - 0.02, 128) };
}

export default function Platform() {
  const p = useMemo(() => build(), []);
  useEffect(
    () => () => {
      [...p.bands, p.metal, p.line, p.floor, p.tube, p.disc].forEach((x) => x.dispose());
    },
    [p],
  );
  return (
    <group>
      {p.bands.map((g, i) => (
        <mesh key={i} geometry={g} material={p.metal} receiveShadow />
      ))}
      <mesh geometry={p.tube} material={p.line} rotation-x={Math.PI / 2} position-y={-0.012} />
      <mesh geometry={p.disc} material={p.floor} rotation-x={-Math.PI / 2} position-y={-0.004} />
    </group>
  );
}
