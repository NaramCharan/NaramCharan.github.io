"use client";

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { skipDarkLights } from "../three/skipDarkLights";

/**
 * Geometry and materials for the arc reactor. Everything is generated here:
 * no model file, no textures over the network.
 *
 * Units are scene units; the reactor is 4.58 across and faces +Z.
 */

const TAU = Math.PI * 2;
type Profile = [r: number, z: number][];

/* ── geometry helpers ─────────────────────────────────────────────── */

/**
 * A part turned on a lathe. Each step of the profile is its own smooth band,
 * so chamfers and grooves keep crisp edges (one LatheGeometry would smear
 * them). Walk the profile outer edge → face → inner edge.
 */
function turned(profile: Profile, segments = 192) {
  const bands = profile.slice(1).map((end, i) => {
    const start = profile[i];
    return new THREE.LatheGeometry([new THREE.Vector2(...start), new THREE.Vector2(...end)], segments);
  });
  const geo = mergeGeometries(bands)!.rotateX(Math.PI / 2);
  // Grain runs round the part. Without explicit tangents the shader guesses
  // them per triangle and the brushed highlight breaks into facets.
  const at = geo.attributes.position;
  const tangent = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    const r = Math.hypot(at.getX(i), at.getY(i)) || 1;
    tangent.set([-at.getY(i) / r, at.getX(i) / r, 0, 1], i * 4);
  }
  return geo.setAttribute("tangent", new THREE.BufferAttribute(tangent, 4));
}

/** `count` copies of a part around a circle, merged into one draw call. Local +X points outward. */
function around(part: THREE.BufferGeometry, count: number, radius: number, z = 0, skip?: (i: number) => boolean) {
  const copies: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    if (skip?.(i)) continue;
    copies.push(part.clone().translate(radius, 0, z).rotateZ((i / count) * TAU));
  }
  return mergeGeometries(copies)!;
}

/** Equilateral triangle with rounded corners. `up` points it at 12 o'clock, otherwise 6. */
function triangle<T extends THREE.Path>(path: T, radius: number, corner: number, up = false) {
  const tip = up ? Math.PI / 2 : -Math.PI / 2;
  const v = [0, 1, 2].map((i) => new THREE.Vector2(Math.cos(tip + (i * TAU) / 3), Math.sin(tip + (i * TAU) / 3)).multiplyScalar(radius));
  v.forEach((at, i) => {
    const before = at.clone().lerp(v[(i + 2) % 3], corner);
    const after = at.clone().lerp(v[(i + 1) % 3], corner);
    if (i) path.lineTo(before.x, before.y);
    else path.moveTo(before.x, before.y);
    path.quadraticCurveTo(at.x, at.y, after.x, after.y);
  });
  path.closePath();
  return path;
}

const extrude = (shape: THREE.Shape, depth: number, bevel: number, segments = 4) =>
  new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: segments,
    curveSegments: 24,
  }).translate(0, 0, -depth / 2);

function triangleFrame(outer: number, inner: number, depth: number, bevel: number) {
  const shape = triangle(new THREE.Shape(), outer, 0.1);
  shape.holes.push(triangle(new THREE.Path(), inner, 0.08));
  return extrude(shape, depth, bevel);
}

/** Gas tube bent into a triangle. */
function triangleTube(radius: number, thickness: number, corner = 0.09) {
  const points = triangle(new THREE.Path(), radius, corner).getSpacedPoints(180).slice(0, -1);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, p.y, 0)), true);
  return new THREE.TubeGeometry(curve, 360, thickness, 12, true);
}

/** A ring sector centred on local +X, extruded toward the viewer. */
function sector(r0: number, r1: number, half: number, depth: number, bevel: number) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r1, -half, half, false);
  shape.absarc(0, 0, r0, half, -half, true);
  shape.closePath();
  return extrude(shape, depth, bevel, 3);
}

export const COIL_R = 1.4;
const COIL_IN = 1.15;
const COIL_OUT = 1.66;

/**
 * Enamelled copper wire wound over a ring segment. Every turn climbs the inner
 * wall, crosses the top and drops down the outer wall; turns fan out with the
 * radius, so each is a little wider outside than inside, like a real toroid.
 */
function winding(half: number, turns: number) {
  // path of one turn in the (r, z) plane, with rounded shoulders
  const path: [r: number, z: number, nr: number, nz: number][] = [];
  const top = 0.12;
  const bend = 0.085;
  const arc = (cr: number, from: number, to: number) => {
    for (let i = 0; i <= 7; i++) {
      const a = from + ((to - from) * i) / 7;
      path.push([cr + Math.cos(a) * bend, top - bend + Math.sin(a) * bend, Math.cos(a), Math.sin(a)]);
    }
  };
  path.push([COIL_IN, -0.12, -1, 0]);
  arc(COIL_IN + bend, Math.PI, Math.PI / 2);
  arc(COIL_OUT - bend, Math.PI / 2, 0);
  path.push([COIL_OUT, -0.12, 1, 0]);

  const SIDES = 9;
  const pitch = (half * 2) / turns;
  const wires = Array.from({ length: turns }, (_, t) => {
    // hand-wound: each turn sits very slightly off
    const wobble = Math.sin(t * 12.9898 + half * 78.2) * 0.5;
    const mid = -half + pitch * (t + 0.5) + pitch * 0.07 * wobble;
    const position: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    path.forEach(([r, z, nr, nz], i) => {
      const width = r * pitch * 0.5;
      const height = 0.021 + wobble * 0.002;
      for (let s = 0; s <= SIDES; s++) {
        const a = (s / SIDES) * Math.PI; // the top half is all anyone can see
        const across = Math.cos(a);
        const up = Math.sin(a);
        const x = r + nr * up * height;
        const y = across * width;
        position.push(x * Math.cos(mid) - y * Math.sin(mid), x * Math.sin(mid) + y * Math.cos(mid), z + nz * up * height);
        const nx = nr * up;
        normal.push(nx * Math.cos(mid) - across * Math.sin(mid), nx * Math.sin(mid) + across * Math.cos(mid), nz * up);
        uv.push(i / (path.length - 1), s / SIDES);
        if (i && s) {
          const b = i * (SIDES + 1) + s;
          const a0 = b - SIDES - 1;
          index.push(a0 - 1, a0, b - 1, a0, b, b - 1);
        }
      }
    });
    return new THREE.BufferGeometry()
      .setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
      .setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3))
      .setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
      .setIndex(index);
  });
  return mergeGeometries(wires)!;
}

/** A coil: winding, the dark bobbin under it and a clamp on each side. Origin at COIL_R on local +X. */
function coil(half: number, turns: number) {
  const cheek = 0.012;
  const home = (g: THREE.BufferGeometry) => g.translate(-COIL_R, 0, 0);
  return {
    wire: home(winding(half - cheek * 2, turns)),
    bobbin: home(sector(COIL_IN + 0.02, COIL_OUT - 0.02, half - cheek, 0.16, 0.01).translate(0, 0, 0)),
    clamps: home(
      mergeGeometries(
        [-1, 1].map((side) => sector(COIL_IN - 0.035, COIL_OUT + 0.035, cheek, 0.27, 0.007).rotateZ(side * (half - cheek))),
      )!,
    ),
  };
}

/** Socket-head screw, hex recess and all. */
function screw(radius: number) {
  const head = new THREE.Shape().absarc(0, 0, radius, 0, TAU, false) as THREE.Shape;
  const hex = new THREE.Path();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * -TAU;
    const [x, y] = [Math.cos(a) * radius * 0.5, Math.sin(a) * radius * 0.5];
    if (i) hex.lineTo(x, y);
    else hex.moveTo(x, y);
  }
  head.holes.push(hex);
  return extrude(head, 0.04, radius * 0.16, 3);
}

/** How to make each part. */
const PARTS = {
  // Outer casing: chamfered rim, engraved face, a groove for the light line, inner lip.
  bezel: () => turned([
    [2.2, -0.18], [2.27, -0.14], [2.29, -0.08], [2.29, 0.05], [2.25, 0.11], [2.235, 0.115],
    [2.225, 0.1], [2.215, 0.1], [2.205, 0.115], [2.085, 0.115], [2.075, 0.1], [2.065, 0.05],
    [2.015, 0.05], [2.005, 0.1], [1.995, 0.11], [1.965, 0.11], [1.94, 0.085], [1.94, -0.18],
  ], 256),
  bezelFace: () => turned([[2.205, 0.117], [2.085, 0.117]], 256),
  bezelLight: () => new THREE.TorusGeometry(2.04, 0.014, 10, 256),
  screws: () => around(screw(0.036), 12, 2.145, 0.125),

  // Rotating vane ring
  vaneRing: () => turned([[1.925, -0.06], [1.925, 0.0], [1.915, 0.012], [1.825, 0.012], [1.815, 0.0], [1.815, -0.06]]),
  vanes: () => around(new RoundedBoxGeometry(0.075, 0.034, 0.07, 2, 0.008), 72, 1.87, 0.03, (i) => i % 6 === 0),
  vaneLights: () => around(new RoundedBoxGeometry(0.07, 0.022, 0.05, 2, 0.01), 12, 1.87, 0.03),

  // Coil well: stepped wall, brushed floor, inner track
  wall: () => turned([[1.82, 0.04], [1.81, 0.07], [1.775, 0.07], [1.755, 0.045], [1.755, -0.03], [1.735, -0.04], [1.72, -0.04], [1.72, -0.2]]),
  floor: () => turned([[1.74, -0.2], [0.5, -0.2]]),
  track: () => turned([
    [1.1, -0.2], [1.1, 0.02], [1.085, 0.04], [1.045, 0.04], [1.035, 0.03], [1.035, 0.0], [1.005, 0.0],
    [1.005, 0.03], [0.995, 0.04], [0.955, 0.04], [0.94, 0.02], [0.94, -0.06], [0.82, -0.06], [0.81, -0.08], [0.81, -0.2],
  ]),
  trackLight: () => new THREE.TorusGeometry(1.02, 0.013, 10, 200),
  pins: () => around(new THREE.CylinderGeometry(0.016, 0.02, 0.07, 12).rotateX(Math.PI / 2), 36, 0.88, -0.03),

  coil: () => coil(0.192, 15),
  wideCoil: () => coil(0.3, 23),

  tube: () => new THREE.CapsuleGeometry(0.024, 0.4, 8, 20).rotateZ(Math.PI / 2),
  trough: () => new RoundedBoxGeometry(0.6, 0.12, 0.08, 3, 0.02),
  ferrules: () => mergeGeometries(
    [-1, 1].map((side) => new THREE.CylinderGeometry(0.037, 0.037, 0.075, 24).rotateZ(Math.PI / 2).translate(side * 0.235, 0, 0)),
  )!,

  // Gear collar and the polished dish the core sits in
  collar: () => turned([
    [0.66, -0.1], [0.66, 0.0], [0.645, 0.02], [0.6, 0.02], [0.59, 0.035], [0.55, 0.035], [0.535, 0.02], [0.535, -0.02],
  ]),
  teeth: () => around(new RoundedBoxGeometry(0.085, 0.07, 0.09, 2, 0.012), 24, 0.685, -0.045),
  dish: () => turned([[0.535, -0.02], [0.5, -0.07], [0.42, -0.12], [0.3, -0.15], [0.0001, -0.16]]),
  collarLight: () => new THREE.TorusGeometry(0.515, 0.011, 10, 120),

  // Triangle: machined frame, a dark channel, and the gas tube lying in it
  frame: () => triangleFrame(1.3, 0.96, 0.15, 0.028),
  channel: () => triangleFrame(1.205, 1.055, 0.02, 0.006),
  triTube: () => triangleTube(1.13, 0.027),
  innerRail: () => triangleFrame(0.86, 0.8, 0.05, 0.01),
  innerTube: () => triangleTube(0.75, 0.009, 0.07),

  // Corner nodes
  cup: () => turned([
    [0.215, -0.1], [0.215, 0.03], [0.2, 0.05], [0.172, 0.05], [0.16, 0.035], [0.16, 0.01], [0.13, 0.0], [0.12, -0.02], [0.095, -0.04], [0.0001, -0.04],
  ], 64),
  cupLight: () => new THREE.TorusGeometry(0.145, 0.0125, 12, 72),
  cupScrews: () => around(screw(0.013), 6, 0.187, 0.055),
  bulb: () => new THREE.SphereGeometry(0.052, 32, 24),
  lens: () => new THREE.SphereGeometry(0.125, 40, 20, 0, TAU, 0, Math.PI * 0.36).rotateX(Math.PI / 2).translate(0, 0, -0.05),

  core: () => extrude(triangle(new THREE.Shape(), CORE_R, 0.07, true), 0.1, 0.022),
  coreShell: () => extrude(triangle(new THREE.Shape(), 0.5, 0.08, true), 0.15, 0.03),

  plasma: () => new THREE.RingGeometry(1.1, 1.73, 200, 1),
  haze: () => new THREE.PlaneGeometry(5.6, 5.6),

  // Assembly arms
  drum: () => new THREE.CylinderGeometry(0.2, 0.22, 0.34, 40).rotateX(Math.PI / 2),
  joint: () => turned([[0.11, -0.15], [0.11, 0.13], [0.095, 0.15], [0.078, 0.15], [0.07, 0.135], [0.052, 0.135], [0.044, 0.155], [0.0001, 0.162]], 48),
  link: () => new RoundedBoxGeometry(1.0, 0.15, 0.17, 4, 0.04),
  sleeve: () => new THREE.CylinderGeometry(0.052, 0.052, 0.95, 24).rotateZ(Math.PI / 2),
  finger: () => new RoundedBoxGeometry(0.26, 0.05, 0.1, 3, 0.018),
};

type Geometry = { [K in keyof typeof PARTS]: ReturnType<(typeof PARTS)[K]> };
// Kept once made: Contact shows the same machine in a second canvas.
const made: Partial<Record<keyof Geometry, unknown>> = {};
const names = Object.keys(PARTS) as (keyof Geometry)[];
const make = (name: keyof Geometry) => (made[name] ??= PARTS[name]());

export function buildGeometry() {
  names.forEach(make);
  return made as Geometry;
}

/** Makes the parts a few at a time, so the page can answer in between. Call before `buildGeometry`. */
export async function prepareGeometry() {
  let start = performance.now();
  for (const name of names) {
    make(name);
    if (performance.now() - start < 6) continue;
    await new Promise((resolve) => setTimeout(resolve));
    start = performance.now();
  }
}

/* ── materials ────────────────────────────────────────────────────── */

const CORE_R = 0.4;

/** Graduations and the maker's mark, engraved round the casing. Drawn once, on a canvas. */
function engraving() {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 4096, 64);
  ctx.fillStyle = "#fff";
  const marks = 180;
  for (let i = 0; i < marks; i++) {
    const long = i % 15 === 0;
    ctx.fillRect((i / marks) * 4096, 0, long ? 5 : 3, long ? 26 : 14);
  }
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-mono-face") || "monospace";
  ctx.font = `600 27px ${mono}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.letterSpacing = "8px";
  // The strip starts at 6 o'clock and runs anticlockwise.
  ["NARAM CHARAN", "MARK XLII", "ARC REACTOR", "NC-MK42-001"].forEach((text, i) => {
    ctx.save();
    ctx.translate(4096 * ((i + 0.5) / 4), 45);
    if (i === 1 || i === 2) ctx.rotate(Math.PI); // upper half: feet toward the centre
    ctx.scale(0.57, 1); // the strip is stretched this much when wrapped
    ctx.fillText(text, 0, 0);
    ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/**
 * A glass tube with gas burning in it: white where you look through the most
 * gas, the colour at the edges. Output is HDR; `uPower` 0 leaves cold glass.
 */
export type Glow = THREE.ShaderMaterial & { uniforms: { uPower: { value: number } } };
function glow(color: string, hot = "#d8fbff") {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPower: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uHot: { value: new THREE.Color(hot) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; uniform vec3 uColor; uniform vec3 uHot;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float depth = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        float centre = smoothstep(0.5, 1.0, depth);
        vec3 gas = mix(uColor * 1.3, uHot * 2.5, centre * centre) * uPower;
        vec3 glass = uColor * 0.05 + pow(1.0 - depth, 3.0) * uColor * 0.25;
        gl_FragColor = vec4(gas + glass, 1.0);
      }`,
  }) as unknown as Glow;
}

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 2.9) * 0.15; }`;

const FLAT_VERTEX = /* glsl */ `
  varying vec2 vP;
  void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export function buildMaterials() {
  const metal = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ metalness: 1, ...o });
  const engraved = engraving();

  return skipDarkLights({
    casing: metal({ color: "#5b6b78", roughness: 0.34, anisotropy: 0.7, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    steel: metal({ color: "#a9b9c4", roughness: 0.26, anisotropy: 0.65 }),
    floor: metal({ color: "#26313a", roughness: 0.46, anisotropy: 0.85 }),
    dish: metal({ color: "#2c3a44", roughness: 0.4, anisotropy: 0.8 }),
    dark: metal({ color: "#1a232b", roughness: 0.46 }),
    black: new THREE.MeshStandardMaterial({ color: "#05080c", metalness: 0.3, roughness: 0.75 }),
    frame: metal({ color: "#8fa3b0", roughness: 0.24, clearcoat: 0.5, clearcoatRoughness: 0.2 }),
    copper: metal({ color: "#d4763a", roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.16 }),
    brass: metal({ color: "#ffb347", roughness: 0.3, emissive: "#7a4300", emissiveIntensity: 0.35 }),
    engraved: new THREE.MeshStandardMaterial({
      color: "#cfe9f2",
      emissive: "#4fd8ee",
      emissiveIntensity: 0.12,
      metalness: 0.4,
      roughness: 0.5,
      alphaMap: engraved,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: "#9feaf7",
      metalness: 0,
      roughness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    }),

    // Light sources. Separate materials so ignition can travel outward.
    triGlow: glow("#22d3ee"),
    railGlow: glow("#22d3ee", "#8ff0ff"),
    nodeGlow: glow("#22d3ee"),
    bulbGlow: glow("#58e2f6"),
    tubeGlow: glow("#22d3ee"),
    vaneGlow: glow("#22d3ee", "#8ff0ff"),
    rimGlow: glow("#22d3ee", "#8ff0ff"),

    /** The core: layered glass with energy moving through it. */
    core: new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vP; varying vec3 vN; varying vec3 vV;
        void main() {
          vP = position.xy;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uPower; uniform float uTime;
        varying vec2 vP; varying vec3 vN; varying vec3 vV;
        ${NOISE}
        void main() {
          float r = ${(CORE_R / 2).toFixed(3)};
          // 0 at the edges, 1 at the heart of the triangle
          float d = min(r + vP.y, min(r - (0.8660254 * vP.x + 0.5 * vP.y), r - (-0.8660254 * vP.x + 0.5 * vP.y))) / r;
          d = clamp(d, 0.0, 1.0);
          float flow = fbm(vP * 9.0 + vec2(uTime * 0.25, -uTime * 0.4));
          float filament = pow(1.0 - abs(2.0 * fbm(vP * 6.0 + flow * 1.6 - uTime * 0.18) - 1.0), 7.0);
          float heart = smoothstep(0.25, 1.0, d);
          float edge = smoothstep(0.1, 0.02, d);
          float layers = 1.0 - 0.45 * (smoothstep(0.035, 0.0, abs(d - 0.32)) + smoothstep(0.035, 0.0, abs(d - 0.6)));
          vec3 cyan = vec3(0.02, 0.5, 0.74);
          vec3 white = vec3(0.8, 0.98, 1.0);
          vec3 col = mix(cyan * (0.75 + 0.5 * flow), white * 3.4, heart * heart) * layers;
          col += white * edge * 1.5 + mix(cyan, white, 0.35) * filament * 1.1;
          float rim = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 2.0);
          gl_FragColor = vec4(col * uPower + cyan * (0.06 + rim * 0.5), 1.0);
        }`,
    }),

    /** Light pooled on the well floor, so it leaks out between the coils. */
    plasma: new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: FLAT_VERTEX,
      fragmentShader: /* glsl */ `
        uniform float uPower; uniform float uTime; varying vec2 vP;
        ${NOISE}
        void main() {
          float r = length(vP);
          float a = atan(vP.y, vP.x);
          float pool = exp(-(r - 1.1) * 5.5) + 0.35 * exp(-(1.73 - r) * 9.0);
          float swirl = 0.5 + 0.9 * fbm(vec2(cos(a), sin(a)) * 3.0 * r + uTime * 0.12);
          float brushed = 0.72 + 0.28 * noise(vec2(a * 2.0, r * 190.0));
          gl_FragColor = vec4(vec3(0.015, 0.36, 0.52) * pool * swirl * brushed * uPower, 1.0);
        }`,
    }),

    /** Glow hanging in the air in front of the reactor. */
    haze: new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: FLAT_VERTEX,
      fragmentShader: /* glsl */ `
        uniform float uPower; varying vec2 vP;
        void main() {
          float r = length(vP) / 2.8;
          float fall = pow(clamp(1.0 - r, 0.0, 1.0), 3.0);
          gl_FragColor = vec4(vec3(0.02, 0.34, 0.46) * fall * uPower, 1.0);
        }`,
    }),
  });
}
