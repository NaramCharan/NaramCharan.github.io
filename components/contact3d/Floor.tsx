/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js objects outside React rendering. */
"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { FLOOR } from "./cradle";
import { NOISE } from "./noise";
import { glowAt, type Show } from "./show";

/**
 * Polished black floor. It mirrors the machine at low resolution and blurs
 * the image with distance from the metal, then fades to pure black, which the
 * page shows as its own background.
 */
export default function Floor({ show, air }: { show: Show; air: RefObject<THREE.Group | null> }) {
  const floor = useRef<THREE.Mesh>(null);
  const { target, mirror, material } = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1024, 512, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    const material = new THREE.ShaderMaterial({
      uniforms: {
        tMirror: { value: target.texture },
        uMatrix: { value: new THREE.Matrix4() },
        uTime: { value: 0 },
        uGlow: { value: 0 },
        uShow: { value: 0 },
        uWave: { value: new THREE.Vector2(-9, 0) }, // radius, strength
      },
      vertexShader: /* glsl */ `
        uniform mat4 uMatrix; varying vec4 vMirror; varying vec2 vP; varying vec3 vView;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vMirror = uMatrix * world; vP = world.xz; vView = cameraPosition - world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMirror; uniform float uTime, uGlow, uShow; uniform vec2 uWave;
        varying vec4 vMirror; varying vec2 vP; varying vec3 vView;
        ${NOISE}
        void main() {
          float r = length(vP);
          float away = max(0.0, r - 2.72);
          vec2 uv = vMirror.xy / vMirror.w;
          // Rough floors smear a reflection down toward the viewer. The jitter hides the taps.
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
          vec3 mirrored = vec3(0.0);
          float total = 0.0;
          float spread = 0.008 + away * 0.05;
          for (int i = -4; i <= 4; i++) {
            float o = (float(i) + jitter) / 4.5;
            float w = exp(-o * o * 2.2);
            vec2 at = uv + vec2(0.0, o * spread);
            mirrored += textureLod(tMirror, at, 0.6 + away * 1.4).rgb * w;
            total += w;
          }
          mirrored /= total;
          float graze = pow(1.0 - clamp(normalize(vView).y, 0.0, 1.0), 3.0);
          float fade = smoothstep(4.9, 2.7, length(vP * vec2(0.86, 1.0)));
          float front = 1.0 - smoothstep(2.3, 3.4, vP.y); // the credits are printed there: keep it dark
          vec3 col = min(mirrored, vec3(3.0)) * (0.2 + 0.7 * graze) * fade * (0.35 + 0.65 * front);

          vec3 cyan = vec3(0.012, 0.33, 0.45);
          // light spilling from under the skirt
          col += cyan * uGlow * (0.5 * exp(-away * (9.0 + 9.0 * (1.0 - front))) + 0.05 * exp(-away * 2.4) * front) * step(2.4, r);
          // projection marks: a ring of graduations around the machine
          float a = atan(vP.y, vP.x) / 6.2831853;
          float px = fwidth(r);
          float ring = smoothstep(px * 1.2, 0.0, abs(r - 3.12) - 0.004);
          float tick = abs(fract(a * 120.0) - 0.5) / fwidth(a * 120.0);
          float ticks = smoothstep(1.4, 0.4, tick) * step(3.16, r) * step(r, 3.23);
          col += cyan * (ring * 0.5 + ticks * 0.35) * uShow * fade * front * front;
          col += cyan * 1.6 * uWave.y * bell((r - uWave.x) / 0.14) * fade * (0.08 + 0.92 * front);
          gl_FragColor = vec4(col + (hash(gl_FragCoord.xy) - 0.5) * 0.0016 * fade, 1.0);
        }`,
    });
    return { target, material, mirror: new THREE.PerspectiveCamera() };
  }, []);
  useEffect(
    () => () => {
      target.dispose();
      material.dispose();
    },
    [target, material],
  );

  useFrame(({ gl, scene, camera, size }) => {
    if (!floor.current || !air.current) return;
    const u = material.uniforms;
    u.uTime.value = show.t;
    u.uGlow.value = glowAt(show, 2.8);
    u.uShow.value = Math.min(1, Math.max(0, show.spread - 1.2));
    // Ignition and pulses run on over the floor as a ring of light.
    const age = show.pulse < 3 ? show.pulse - 0.36 : show.spread - 1.1;
    if (age > 0 && age < 2) u.uWave.value.set(2.7 + age * 2.6, 0.5 * Math.exp(-age * 2.4) * Math.min(1, age * 8));
    else u.uWave.value.y = 0;

    const width = Math.min(1024, Math.round(size.width * 0.75));
    const height = Math.round((width * size.height) / size.width);
    if (target.width !== width || target.height !== height) target.setSize(width, height);

    // The camera, reflected in the floor.
    const flip = (v: THREE.Vector3) => v.setY(2 * FLOOR - v.y);
    camera.updateMatrixWorld();
    camera.getWorldPosition(mirror.position);
    const ahead = camera.getWorldDirection(new THREE.Vector3()).add(mirror.position);
    flip(mirror.position);
    mirror.up.set(0, -1, 0);
    mirror.lookAt(flip(ahead));
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    u.uMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirror.projectionMatrix)
      .multiply(mirror.matrixWorldInverse);

    floor.current.visible = air.current.visible = false;
    const shadows = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false; // last frame's will do
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, mirror);
    gl.setRenderTarget(null);
    gl.shadowMap.autoUpdate = shadows;
    floor.current.visible = air.current.visible = true;
  });

  return (
    <mesh ref={floor} material={material} position-y={FLOOR} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[14, 12]} />
    </mesh>
  );
}
