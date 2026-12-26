import * as THREE from "three";
import { NOISE } from "./noise";

/** A lit line, hot in the middle and cyan at the edges, like the reactor's gas tubes. */
export function neon(strength: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 }, uStrength: { value: strength } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; uniform float uStrength; varying vec3 vN; varying vec3 vV;
      void main() {
        float d = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        vec3 gas = mix(vec3(0.02, 0.62, 0.84), vec3(0.6, 1.4, 1.6), smoothstep(0.5, 1.0, d));
        gl_FragColor = vec4(gas * uPower * uStrength + vec3(0.002, 0.02, 0.026), 1.0);
      }`,
  });
}

/** Light behind the cooling fins: strongest along the top, with a charge running round it. */
export function backlight() {
  return new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vQ;
      void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; uniform float uTime; varying vec2 vQ;
      void main() {
        float down = 1.0 - vQ.y;
        float charge = pow(0.5 + 0.5 * cos((vQ.x * 3.0 - uTime * 0.09) * 6.2831853), 6.0);
        float level = (0.1 + 0.9 * exp(-down * 4.5)) * (0.4 + 1.1 * charge);
        gl_FragColor = vec4(mix(vec3(0.0, 0.34, 0.5), vec3(0.1, 0.8, 1.0), level * 0.7) * level * uPower * 1.15, 1.0);
      }`,
  });
}

/**
 * The core, for a camera down at its own level. The hero's version is lit for
 * a view from straight above; from here its side wall would be a white slab.
 * This one is a prism: light pools at the top edge and thins out below, bent
 * into streaks by the glass.
 */
export function prism(radius: number, halfHeight: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vO; varying vec3 vN; varying vec3 vV;
      void main() {
        vP = position; vO = normal;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; uniform float uTime;
      varying vec3 vP; varying vec3 vO; varying vec3 vN; varying vec3 vV;
      ${NOISE}
      void main() {
        float r = ${(radius / 2).toFixed(3)};
        float d = min(r + vP.y, min(r - (0.8660254 * vP.x + 0.5 * vP.y), r + 0.8660254 * vP.x - 0.5 * vP.y)) / r;
        d = clamp(d, 0.0, 1.0);
        float top = smoothstep(0.35, 0.8, vO.z);
        float h = clamp(vP.z / ${(halfHeight * 2).toFixed(3)} + 0.5, 0.0, 1.0);
        float along = dot(vP.xy, normalize(vec2(-vO.y, vO.x) + 1e-4));
        vec3 deep = vec3(0.0, 0.2, 0.32);
        vec3 cyan = vec3(0.03, 0.62, 0.85);
        vec3 white = vec3(0.75, 1.0, 1.05);

        float streak = noise(vec2(along * 34.0, uTime * 0.35)) * 0.6 + noise(vec2(along * 90.0 + h * 3.0, 4.0 - uTime * 0.2)) * 0.4;
        float middle = exp(-along * along * 14.0);
        vec3 wall = mix(deep, cyan, h * (0.35 + 0.9 * streak)) + white * (pow(h, 7.0) * 1.1 + middle * streak * h * 0.75);

        float flow = fbm(vP.xy * 8.0 + vec2(uTime * 0.2, -uTime * 0.3));
        float steps = smoothstep(0.05, 0.0, abs(d - 0.3)) + smoothstep(0.05, 0.0, abs(d - 0.62));
        vec3 face = mix(cyan * (0.35 + 0.5 * flow), white * 2.6, smoothstep(0.3, 1.0, d)) + white * (0.5 * steps + 0.9 * smoothstep(0.1, 0.0, d));

        float rim = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 3.0);
        gl_FragColor = vec4(mix(wall, face, top) * uPower + cyan * (0.03 + rim * 0.12), 1.0);
      }`,
  });
}
