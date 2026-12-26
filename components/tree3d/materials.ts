import * as THREE from "three";
import { buildMaterials, type Glow } from "../reactor3d/parts";
import { skipDarkLights } from "../three/skipDarkLights";

/**
 * Metals, copper and lamp glows come from the hero reactor, so the two
 * machines are visibly made by the same hands. Only the glass tubes and the
 * gas moving in them are new here.
 */

export const CYAN = { color: "#22d3ee", hot: "#d8fbff" };
export const GOLD = { color: "#ffab30", hot: "#fff1d6" };
export type Hue = typeof CYAN;

export type Gas = THREE.ShaderMaterial & {
  uniforms: Record<"uTime" | "uLit" | "uPulse" | "uPower", { value: number }>;
};

/** Adds light without touching alpha: the page behind the canvas shows through. */
const ADD_LIGHT = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

/**
 * Gas discharge in a tube, drawn as light added over whatever is behind it. Two
 * arcs wander along the middle, the colour fills the rest. `from`..`to`
 * is this tube's stretch of PATH, so ignition and the pulse run through all
 * tubes as one; `length` is in scene units and keeps the grain even.
 */
export function gas({ color, hot }: Hue, from: number, to: number, length: number, start: Hue = { color, hot }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLit: { value: 1 },
      uPulse: { value: -1 },
      uPower: { value: 1 },
      uRange: { value: new THREE.Vector2(from, to) },
      uLength: { value: length },
      uColor: { value: new THREE.Color(color) },
      uHot: { value: new THREE.Color(hot) },
      uColor0: { value: new THREE.Color(start.color) },
      uHot0: { value: new THREE.Color(start.hot) },
    },
    ...ADD_LIGHT,
    vertexShader: /* glsl */ `
      attribute vec3 axis;
      varying vec3 vN; varying vec3 vV; varying vec3 vA; varying vec2 vS;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        vA = normalize(mat3(modelViewMatrix) * axis);
        vS = uv;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLit, uPulse, uPower, uLength; uniform vec2 uRange;
      uniform vec3 uColor, uHot, uColor0, uHot0;
      varying vec3 vN; varying vec3 vV; varying vec3 vA; varying vec2 vS;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        float along = vS.x * uLength;
        float at = mix(uRange.x, uRange.y, vS.x);
        vec3 N = normalize(vN), V = normalize(vV);
        float depth = clamp(dot(N, V), 0.0, 1.0);              // how much gas you look through
        float across = dot(N, normalize(cross(V, normalize(vA)))); // -1..1 from wall to wall

        // two arcs braid along the middle of the tube
        float a1 = across - (noise(vec2(along * 3.1 - uTime * 1.1, 3.0)) - 0.5) * 0.62;
        float a2 = across - (noise(vec2(along * 4.7 - uTime * 1.9, 9.0)) - 0.5) * 0.9;
        float grain = 0.75 + 0.5 * noise(vec2(along * 7.0 - uTime * 2.6, across * 1.5));
        float filament = exp(-a1 * a1 * 90.0) + 0.45 * exp(-a2 * a2 * 220.0);
        float body = depth * depth * grain;

        // ignition: a bright front with lit gas behind it
        float ahead = at - uLit;
        float lit = smoothstep(0.012, -0.03, ahead);
        float front = lit * exp(min(0.0, ahead) * 26.0) * step(uLit, 0.999);

        // the pulse: round nose, long tail
        float d = at - uPulse;
        float pulse = (d > 0.0 ? exp(-d * d * 5200.0) : exp(d * 15.0)) * lit;
        float surge = pulse + front;

        // white of the root turns into the branch's colour along the first stretch
        float tint = smoothstep(0.0, 0.16, vS.x);
        vec3 color = mix(uColor0, uColor, tint);
        vec3 hot = mix(uHot0, uHot, tint);
        vec3 light = color * body * (0.20 + surge * 2.2)
                   + color * smoothstep(0.6, 1.0, depth) * (0.24 + 0.2 * grain)
                   + mix(color, hot, 0.7) * filament * (1.9 + surge * 1.4)
                   + hot * smoothstep(0.62, 1.0, depth) * surge * 2.4;
        light *= smoothstep(0.0, 0.09, along) * smoothstep(0.0, 0.09, uLength - along);
        gl_FragColor = vec4(light * lit * uPower, 0.0);
      }`,
  }) as unknown as Gas;
}

/** Fine horizontal grain for flat faces, which would otherwise mirror one flat colour. */
function grain() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < size; y++) {
    const first = next();
    let v = first;
    for (let x = 0; x < size; x++) {
      if (next() < 0.02) v = v * 0.4 + next() * 0.6; // strokes run long, then start again
      const seam = Math.max(0, (x - size + 48) / 48); // and meet themselves where the texture repeats
      const c = 150 + (v + (first - v) * seam) * 105;
      data.set([c, c, c, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(0.8, 1.6); // extruded faces carry scene units as UVs
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function buildConduitMaterials() {
  const { casing, steel, floor, dark, black, frame, copper, brass, core, railGlow, engraved, ...unused } = buildMaterials();
  engraved.alphaMap?.dispose();
  [engraved, ...Object.values(unused)].forEach((m) => m.dispose());

  frame.setValues({ map: grain(), color: "#a3b7c4", roughness: 0.3 });
  frame.roughnessMap = frame.map;

  const lamp = ({ color, hot }: Hue) => {
    const m = railGlow.clone() as Glow;
    (m.uniforms as unknown as Record<string, { value: THREE.Color }>).uColor.value.set(color);
    (m.uniforms as unknown as Record<string, { value: THREE.Color }>).uHot.value.set(hot);
    return m;
  };
  return skipDarkLights({
    casing, steel, floor, dark, black, frame, copper, brass, core: core as unknown as Glow & { uniforms: { uTime: { value: number } } }, railGlow,
    /** three.js gives the shadow pass a part's `map`, which is a shader of its own: named here, Warm finds it. */
    frameShadow: new THREE.MeshDepthMaterial({ map: frame.map }),
    rootLamp: lamp(CYAN),
    hubLeft: lamp(CYAN),
    hubRight: lamp(GOLD),
    portLeft: lamp(CYAN),
    portRight: lamp(GOLD),
    /** Smoked display glass behind the root label. */
    screen: new THREE.MeshPhysicalMaterial({ color: "#03070c", metalness: 0, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.5 }),
    /** Catches the machine's shadow on the panel behind it. */
    shade: new THREE.ShadowMaterial({ color: "#000308", opacity: 0.45, depthWrite: false }),
    /** Glass seen from inside: a little smoke, so the gas has something dark behind it. */
    smoke: new THREE.MeshBasicMaterial({ color: "#03090f", transparent: true, opacity: 0.62, side: THREE.BackSide, depthWrite: false }),
    /** The outer wall of a tube. Black, so all it gives back is reflections. */
    glass: new THREE.MeshPhysicalMaterial({ color: "#000", metalness: 0, roughness: 0.06, ior: 1.6, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5, ...ADD_LIGHT }),
  });
}
