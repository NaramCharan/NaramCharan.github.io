import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { skipDarkLights } from "../three/skipDarkLights";

/**
 * Shared workshop for the skill emblems: the same metals, chamfers and gas
 * light as the hero's arc reactor, generated in code. Each emblem fits in a
 * sphere of about 1.2 units around the origin and faces +Z.
 *
 * Curves get just enough segments to stay within 0.2 of a pixel. More can't be
 * seen, and edge smoothing shades every sliver of a triangle again.
 */

export const TAU = Math.PI * 2;

/* ── motion ───────────────────────────────────────────────────────── */

export const lerp = THREE.MathUtils.lerp;
export const win = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
export const easeOut = (k: number) => 1 - Math.pow(1 - k, 4);
/** Overshoots a touch, then seats: how a part locks home. */
export const lock = (k: number) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
/** Light striking: dark, a flash, then steady at 1. */
export const strike = (t: number, at: number) => {
  const k = win(t, at, at + 0.16);
  return k * (1 + 1.1 * Math.pow(1 - win(t, at + 0.16, at + 0.9), 2));
};

/* ── geometry ─────────────────────────────────────────────────────── */

/**
 * Lay the brushing along `along` on every face. Anisotropic metal needs real
 * tangents, or the highlight breaks into facets.
 */
export function grain(geo: THREE.BufferGeometry, along: THREE.Vector3) {
  const normal = geo.attributes.normal;
  const tangent = new Float32Array(normal.count * 4);
  const n = new THREE.Vector3();
  const t = new THREE.Vector3();
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i);
    t.copy(along).addScaledVector(n, -n.dot(along));
    if (t.lengthSq() < 1e-4) t.set(0, 0, 1).addScaledVector(n, -n.z);
    t.normalize();
    tangent.set([t.x, t.y, t.z, 1], i * 4);
  }
  geo.setAttribute("tangent", new THREE.BufferAttribute(tangent, 4));
  geo.deleteAttribute("uv");
  return geo;
}
const X = new THREE.Vector3(1, 0, 0);

/**
 * Smooth normals across shallow edges and keep steep ones crisp. Each face
 * direction counts once: three's own helper counts triangles, which leaves a
 * stripe on every facet of a rounded corner.
 */
function soften(geo: THREE.BufferGeometry, crease = Math.cos(0.6)) {
  const at = geo.attributes.position;
  const faces: THREE.Vector3[] = [];
  const touching = new Map<number, THREE.Vector3[]>();
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const whole = (v: number) => Math.round(v * 1e4) + 32768; // parts stay within ±3 units: 16 bits each
  const key = (i: number) => (whole(at.getX(i)) * 65536 + whole(at.getY(i))) * 65536 + whole(at.getZ(i));
  for (let i = 0; i < at.count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, i + k));
    const n = b.sub(a).cross(c.sub(a)).normalize().clone();
    faces.push(n);
    for (let k = 0; k < 3; k++) {
      const id = key(i + k);
      const seen = touching.get(id) ?? [];
      if (!seen.some((m) => m.dot(n) > 0.9999)) seen.push(n);
      touching.set(id, seen);
    }
  }
  const normal = geo.attributes.normal;
  for (let i = 0; i < at.count; i++) {
    const own = faces[Math.floor(i / 3)];
    a.set(0, 0, 0);
    touching.get(key(i))!.forEach((n) => n.dot(own) > crease && a.add(n));
    normal.setXYZ(i, ...a.normalize().toArray());
  }
  return geo;
}

/** Merge parts that share a material into one draw call. */
export const weld = (...parts: THREE.BufferGeometry[]) =>
  mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;

/**
 * Turned on a lathe round Y. Every profile step is its own band, so chamfers
 * stay crisp. Walk it from the bottom centre, out, up, and back in.
 */
export function turned(profile: [r: number, y: number][], segments = 72) {
  const bands = profile.slice(1).map((end, i) =>
    new THREE.LatheGeometry([new THREE.Vector2(...profile[i]), new THREE.Vector2(...end)], segments),
  );
  const geo = mergeGeometries(bands)!;
  const at = geo.attributes.position;
  const tangent = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    const r = Math.hypot(at.getX(i), at.getZ(i)) || 1;
    tangent.set([at.getZ(i) / r, 0, -at.getX(i) / r, 1], i * 4);
  }
  geo.setAttribute("tangent", new THREE.BufferAttribute(tangent, 4));
  geo.deleteAttribute("uv");
  return geo;
}

/** The same, facing the viewer. */
export const turnedFace = (profile: [r: number, z: number][], segments = 48) =>
  turned(profile, segments).rotateX(Math.PI / 2);

/** Cut from plate and chamfered. Centred in z, smooth round curves, crisp at the chamfer. */
export function cut(shape: THREE.Shape, depth: number, chamfer: number, curveSegments = 6) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth - chamfer * 2,
    bevelEnabled: true,
    bevelThickness: chamfer,
    bevelSize: chamfer,
    bevelOffset: -chamfer,
    bevelSegments: 1,
    curveSegments,
  }).translate(0, 0, -depth / 2 + chamfer);
  return grain(soften(geo), X);
}

export function roundedRect<T extends THREE.Path>(path: T, w: number, h: number, r: number) {
  const x = w / 2;
  const y = h / 2;
  path.moveTo(-x + r, -y);
  path.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  path.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

export function plate(w: number, h: number, depth: number, radius: number, chamfer: number) {
  return cut(roundedRect(new THREE.Shape(), w, h, radius), depth, chamfer);
}

/** A plate with a window in it. */
export function bezel(w: number, h: number, rim: number, depth: number, radius: number, chamfer: number) {
  const shape = roundedRect(new THREE.Shape(), w, h, radius);
  shape.holes.push(roundedRect(new THREE.Path(), w - rim * 2, h - rim * 2, Math.max(0.01, radius - rim * 0.6)));
  return cut(shape, depth, chamfer);
}

export const block = (w: number, h: number, d: number, r: number) =>
  grain(new RoundedBoxGeometry(w, h, d, 2, r), X);

/** Socket-head screw facing the viewer. */
export function screw(radius: number, depth = 0.04) {
  const head = new THREE.Shape().absarc(0, 0, radius, 0, TAU, false) as THREE.Shape;
  const hex = new THREE.Path();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * -TAU;
    const [x, y] = [Math.cos(a) * radius * 0.5, Math.sin(a) * radius * 0.5];
    if (i) hex.lineTo(x, y);
    else hex.moveTo(x, y);
  }
  head.holes.push(hex);
  return cut(head, depth, radius * 0.16, 10);
}

/** A gas tube bent into a rounded rectangle. */
export function rail(w: number, h: number, r: number, thickness: number) {
  const points = roundedRect(new THREE.Path(), w, h, r).getSpacedPoints(120).slice(0, -1);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, p.y, 0)), true);
  return new THREE.TubeGeometry(curve, 160, thickness, 6, true);
}

/** Straight rod from a to b; its uv.y runs 0..1 along the way. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, sides = 16) {
  const dir = b.clone().sub(a);
  return new THREE.CylinderGeometry(radius, radius, dir.length(), sides, 1, true)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()))
    .translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
}

/* ── materials ────────────────────────────────────────────────────── */

export type Glow = THREE.ShaderMaterial & {
  uniforms: { uPower: { value: number }; uHead: { value: number } };
};

/**
 * Gas burning in a glass tube, as in the reactor: white where you look
 * through the most gas, the colour at the edges. HDR, so it blooms.
 * `uHead` (0..1 along uv.y) is a pulse running through it; -1 is no pulse.
 */
export function glow(color: string, hot = "#d8fbff") {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPower: { value: 0 },
      uHead: { value: -1 },
      uColor: { value: new THREE.Color(color) },
      uHot: { value: new THREE.Color(hot) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vAlong;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        vAlong = uv.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; uniform float uHead; uniform vec3 uColor; uniform vec3 uHot;
      varying vec3 vN; varying vec3 vV; varying float vAlong;
      void main() {
        float depth = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        float centre = smoothstep(0.5, 1.0, depth);
        float pulse = uHead < 0.0 ? 0.0 : exp(-pow((vAlong - uHead) * 5.0, 2.0));
        float power = uPower * (1.0 + pulse * 2.2);
        // weak gas burns in its own colour; only a strong current whitens the core
        vec3 gas = mix(uColor * 1.3, uHot * 2.5, centre * centre * clamp(power * 1.3 - 0.15, 0.0, 1.0)) * power;
        vec3 glass = uColor * 0.05 + pow(1.0 - depth, 3.0) * uColor * 0.25;
        gl_FragColor = vec4(gas + glass, 1.0);
      }`,
  }) as unknown as Glow;
}

/** Light spilling on a surface or hanging in the air: adds colour, never alpha. */
export function spill(fragment: string, uniforms: Record<string, THREE.IUniform> = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 }, ...uniforms },
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; varying vec3 vP;
      ${fragment}
      void main() { gl_FragColor = vec4(light() * uPower, 0.0); }`,
  }) as THREE.ShaderMaterial & { uniforms: { uPower: { value: number } } };
}

export const CYAN = "#22d3ee";
export const GOLD = "#ffa52e";

export function buildMetals() {
  const metal = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ metalness: 1, ...o });
  return skipDarkLights({
    casing: metal({ color: "#5b6b78", roughness: 0.34, anisotropy: 0.7, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    steel: metal({ color: "#a9b9c4", roughness: 0.26, anisotropy: 0.6 }),
    frame: metal({ color: "#8094a2", roughness: 0.25, anisotropy: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
    polished: metal({ color: "#c3d2dc", roughness: 0.17, clearcoat: 0.6, clearcoatRoughness: 0.12 }),
    dark: metal({ color: "#222d37", roughness: 0.42, anisotropy: 0.4 }),
    black: new THREE.MeshStandardMaterial({ color: "#070b10", metalness: 0.4, roughness: 0.6 }),
    copper: metal({ color: "#d4763a", roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.16 }),
    gold: metal({ color: "#ffb347", roughness: 0.26, emissive: "#7a4300", emissiveIntensity: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: "#9feaf7",
      metalness: 0,
      roughness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    }),
  });
}
export type Metals = ReturnType<typeof buildMetals>;

/** Free every geometry and material held in `parts`. */
export function scrap(parts: object) {
  Object.values(parts).forEach((v) => {
    if (v instanceof THREE.BufferGeometry || v instanceof THREE.Material) v.dispose();
    else if (v && typeof v === "object") scrap(v);
  });
}
