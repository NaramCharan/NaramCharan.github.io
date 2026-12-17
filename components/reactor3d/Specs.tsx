/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js objects outside React rendering. */
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { createTimeline } from "animejs";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { glow, screw } from "./parts";

/**
 * The opening shot: E.D.I.T.H., the glasses Tony Stark leaves to Peter Parker.
 * Modelled on how they look on screen: soft-square blue lenses in chunky black
 * rims, a thin straight bar floating above, wire arms with teardrop tips and
 * gold nose pads. The display is drawn for this site, not taken from the film.
 *
 *   load    · they rise and unfold above the name, and the lenses switch on
 *   rest    · through the lenses you can see what isn't there without them: a
 *             blueprint of the reactor, hanging in the space behind
 *   scroll  · they turn round, the arms come past you, and you fly through a
 *             lens, which is to say you put them on
 *   after   · the blueprint fills the view and the real parts lock onto it
 *
 * Built in code; no model file.
 */

const CX = 0.9; // lens centre, from the bridge
const BEND = 0.05; // how far the front wraps round the face
const WIDTH = 3.5; // across both hinges
const ARM = 2.5;
const RIM = 0.1;
const HINGE = { x: 1.735, y: 0.25, z: -0.2 };

const win = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = THREE.MathUtils.lerp;

/** Where the lenses are this frame, so the blueprint knows what they cover. */
export type LensView = {
  uInverse: { value: THREE.Matrix4 };
  uMask: { value: THREE.Texture };
  /** 1 when the lenses face you, 0 side-on, where there is no glass to look through. */
  uFacing: { value: number };
  uOpen: { value: number };
};

/* ── geometry ─────────────────────────────────────────────────────── */

/** Right lens outline: a soft square, a touch narrower at the bottom. */
const OUTLINE = new THREE.CatmullRomCurve3(
  [
    [-0.5, 0.515], [0.02, 0.55], [0.5, 0.54], [0.622, 0.485], [0.665, 0.36], [0.658, 0.02], [0.606, -0.34],
    [0.555, -0.47], [0.43, -0.54], [0.04, -0.565], [-0.33, -0.545], [-0.46, -0.49], [-0.535, -0.37],
    [-0.61, 0.0], [-0.645, 0.33], [-0.612, 0.46],
  ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
  true,
  "centripetal",
).getSpacedPoints(176).slice(0, -1);

/** Outline pushed outward (or in, when negative). */
const offset = (by: number) =>
  OUTLINE.map((p, i) => {
    const a = OUTLINE[(i + OUTLINE.length - 1) % OUTLINE.length];
    const b = OUTLINE[(i + 1) % OUTLINE.length];
    const n = new THREE.Vector2(b.y - a.y, a.x - b.x).normalize();
    const out = Math.sign(n.x * p.x + n.y * p.y) || 1;
    return new THREE.Vector2(p.x + n.x * out * by, p.y + n.y * out * by);
  });

/** Wrap a flat part round the face, turning its normals with it. */
function wrap(geo: THREE.BufferGeometry) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setZ(i, p.getZ(i) - BEND * x * x);
    const a = Math.atan(-2 * BEND * x);
    const [nx, nz] = [n.getX(i), n.getZ(i)];
    n.setX(i, nx * Math.cos(a) - nz * Math.sin(a));
    n.setZ(i, nx * Math.sin(a) + nz * Math.cos(a));
  }
  return geo;
}

const SIDES = [-1, 1] as const;
const mirror = (points: THREE.Vector2[], side: number) =>
  side > 0 ? points : points.map((p) => new THREE.Vector2(-p.x, p.y)).reverse();

/**
 * A soft-cornered bar swept through a list of cross-sections (a centre and two
 * half-axes each). Extruded shapes shade in wedges; this stays smooth.
 */
function sweep(sections: { at: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3 }[], loop: boolean) {
  const AROUND = 28;
  const soft = (n: number) => Math.sign(n) * Math.abs(n) ** 0.62;
  const position: number[] = [];
  const index: number[] = [];
  const point = new THREE.Vector3();
  sections.forEach(({ at, u, v }) => {
    for (let k = 0; k < AROUND; k++) {
      const a = (k / AROUND) * Math.PI * 2;
      point.copy(at).addScaledVector(u, soft(Math.cos(a))).addScaledVector(v, soft(Math.sin(a)));
      position.push(point.x, point.y, point.z);
    }
  });
  const rows = sections.length;
  for (let i = 0; i < (loop ? rows : rows - 1); i++) {
    for (let k = 0; k < AROUND; k++) {
      const [a, b] = [i * AROUND + k, i * AROUND + ((k + 1) % AROUND)];
      const [c, d] = [((i + 1) % rows) * AROUND + k, ((i + 1) % rows) * AROUND + ((k + 1) % AROUND)];
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(position, 3)).setIndex(index);
  geo.computeVertexNormals();
  // The path may run either way round; make sure the skin faces out.
  const mid = Math.floor(rows / 2);
  point.fromArray(position, mid * AROUND * 3).sub(sections[mid].at);
  if (point.dot(new THREE.Vector3().fromBufferAttribute(geo.attributes.normal, mid * AROUND)) < 0) {
    geo.setIndex(index.reverse());
    geo.computeVertexNormals();
  }
  return geo;
}

function rim(side: number) {
  const inner = mirror(offset(-0.016), side);
  const outer = mirror(offset(RIM), side);
  return wrap(
    sweep(
      inner.map((a, i) => ({
        at: new THREE.Vector3(side * CX + (a.x + outer[i].x) / 2, (a.y + outer[i].y) / 2, 0),
        u: new THREE.Vector3((outer[i].x - a.x) / 2, (outer[i].y - a.y) / 2, 0),
        v: new THREE.Vector3(0, 0, 0.075),
      })),
      true,
    ),
  );
}

/** The edge of the glass, which lights when the display is on. */
function edgeLight(side: number) {
  const line = offset(-0.02).map((p) => new THREE.Vector3(side * (CX + p.x), p.y, 0.02 - BEND * (CX + p.x) ** 2));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, true), 240, 0.0055, 8, true);
}

/** Gently domed lens, deep blue at the top fading to clear sky. UVs are flat-on, for the readout. */
function lens(side: number) {
  const RINGS = 14;
  const edge = mirror(OUTLINE.map((p) => new THREE.Vector2(p.x, p.y)), side);
  const n = edge.length;
  const position: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const top = new THREE.Color("#2a4bb8");
  const low = new THREE.Color("#62b4e6");
  const c = new THREE.Color();
  for (let r = 0; r <= RINGS; r++) {
    const k = r / RINGS;
    edge.forEach((p, i) => {
      position.push(side * CX + p.x * k, p.y * k, 0.055 * (1 - k * k));
      uv.push((p.x * k) / 1.5 + 0.5, (p.y * k) / 1.5 + 0.5);
      c.lerpColors(low, top, THREE.MathUtils.smoothstep(p.y * k, -0.45, 0.5));
      color.push(c.r, c.g, c.b);
      if (!r) return;
      const j = (i + 1) % n;
      const [a, b, d, e] = [(r - 1) * n + i, (r - 1) * n + j, r * n + i, r * n + j];
      index.push(a, d, b, b, d, e);
    });
  }
  const geo = new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
    .setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
    .setAttribute("color", new THREE.Float32BufferAttribute(color, 3))
    .setIndex(index);
  geo.computeVertexNormals();
  return wrap(geo);
}

const tube = (points: [number, number, number][], radius: number) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 40, radius, 16);

/** Wire arm: slightly flattened at the hinge, then a long curve to a teardrop tip. */
function arm() {
  const STEPS = 96;
  const path = (t: number) => new THREE.Vector3(0, -0.44 * Math.max(0, (t - 0.6) / 0.4) ** 1.9, -t * ARM);
  return sweep(
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const t = i / STEPS;
      const along = path(Math.min(1, t + 0.005)).sub(path(Math.max(0, t - 0.005))).normalize();
      const end = Math.sqrt(Math.max(0.0004, 1 - win(t, 0.97, 1) ** 2));
      const drop = smooth(win(t, 0.84, 0.95));
      const tall = (lerp(0.036, 0.02, smooth(win(t, 0.1, 0.34))) + 0.026 * drop) * end;
      return {
        at: path(t),
        u: new THREE.Vector3((0.017 + 0.004 * drop) * end, 0, 0),
        v: new THREE.Vector3(0, -along.z, along.y).multiplyScalar(tall),
      };
    }),
    false,
  );
}

function buildSpecs() {
  const both = (make: (side: number) => THREE.BufferGeometry) => mergeGeometries(SIDES.map(make))!;
  return {
    rims: both(rim),
    edge: both(edgeLight),
    lens: { [-1]: lens(-1), [1]: lens(1) } as Record<number, THREE.BufferGeometry>,
    wire: mergeGeometries([
      // The bar: straight, just clear of the rims, its ends sinking into them.
      tube([[-0.98, 0.62, -0.03], [-0.9, 0.672, -0.02], [-0.78, 0.692, 0], [-0.4, 0.7, 0.03], [0, 0.702, 0.04], [0.4, 0.7, 0.03], [0.78, 0.692, 0], [0.9, 0.672, -0.02], [0.98, 0.62, -0.03]], 0.024),
      // The bridge between the lenses
      tube([[-0.22, 0.25, -0.01], [-0.12, 0.3, 0.02], [0, 0.315, 0.032], [0.12, 0.3, 0.02], [0.22, 0.25, -0.01]], 0.027),
      ...SIDES.flatMap((s) => [
        // End piece: out of the rim, round the corner, into the hinge
        tube([[s * 1.6, HINGE.y, -0.13], [s * 1.69, HINGE.y, -0.12], [s * 1.73, HINGE.y, -0.15], [s * HINGE.x, HINGE.y, HINGE.z]], 0.027),
        // Nose pad arms
        tube([[s * 0.235, 0.06, -0.06], [s * 0.2, 0.05, -0.13], [s * 0.175, -0.04, -0.15], [s * 0.19, -0.12, -0.14]], 0.011),
      ]),
    ])!,
    nose: both((s) => new THREE.SphereGeometry(1, 28, 20).scale(0.042, 0.1, 0.02).rotateZ(s * 0.22).rotateY(s * 0.75).translate(s * 0.18, -0.15, -0.14)),
    barrels: both((s) => mergeGeometries([-0.045, 0, 0.045].map((y) => new THREE.CylinderGeometry(0.031, 0.031, 0.04, 28).translate(s * HINGE.x, HINGE.y + y, HINGE.z)))!),
    screws: both((s) => screw(0.021).rotateX(-Math.PI / 2).translate(s * HINGE.x, HINGE.y + 0.07, HINGE.z)),
    arm: arm(),
    armLight: new RoundedBoxGeometry(0.006, 0.009, 0.26, 2, 0.002),
  };
}

/* ── drawings ─────────────────────────────────────────────────────── */

function sheet(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, font: (px: number) => string) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-mono-face") || "monospace";
  ctx.strokeStyle = ctx.fillStyle = "#fff";
  ctx.lineCap = "round";
  draw(ctx, (px) => `600 ${px}px ${mono}`);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

function line(ctx: CanvasRenderingContext2D, points: [number, number][], close = false) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  if (close) ctx.closePath();
  ctx.stroke();
}

/** What each lens shows: the glasses have found something, and it's behind them. */
const readout = (side: number) =>
  sheet(1024, 1024, (ctx, font) => {
    const arc = (r: number, from: number, to: number, w: number) => {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(512, 512, r, from * Math.PI, to * Math.PI);
      ctx.stroke();
    };
    const radial = (r0: number, r1: number, n: number, w: number, skip: (i: number) => boolean) => {
      ctx.lineWidth = w;
      for (let i = 0; i < n; i++) {
        if (skip(i)) continue;
        const a = (i / n) * Math.PI * 2;
        line(ctx, [[512 + Math.cos(a) * r0, 512 + Math.sin(a) * r0], [512 + Math.cos(a) * r1, 512 + Math.sin(a) * r1]]);
      }
    };
    ctx.textAlign = "center";
    ctx.translate(0, side < 0 ? -96 : -56); // clear of the blueprint showing through below
    if (side < 0) {
      // Panel with clipped corners, name on top, what it sees below.
      ctx.lineWidth = 3;
      line(ctx, [[232, 372], [262, 342], [400, 342]]);
      line(ctx, [[624, 342], [762, 342], [792, 372], [792, 640], [762, 670], [262, 670], [232, 640], [232, 372]]);
      ctx.font = font(34);
      ctx.fillText("E.D.I.T.H.", 512, 354);
      ctx.font = font(26);
      ctx.fillText("TARGET", 512, 462);
      ctx.font = font(62);
      ctx.fillText("ARC REACTOR", 512, 532);
      ctx.lineWidth = 9;
      ctx.lineCap = "butt";
      for (let i = 0; i < 24; i++) {
        ctx.globalAlpha = i < 17 ? 1 : 0.28;
        line(ctx, [[328 + i * 16, 586], [328 + i * 16, 608]]);
      }
      ctx.globalAlpha = 1;
      return;
    }
    radial(212, 226, 60, 3, (i) => i % 15 < 3 || i % 15 > 12);
    arc(196, 0.06, 0.44, 5);
    arc(196, 0.56, 0.94, 5);
    arc(196, 1.06, 1.44, 5);
    arc(196, 1.56, 1.94, 5);
    arc(150, 0, 2, 2);
    arc(118, 1.1, 1.62, 12);
    arc(118, 0.1, 0.36, 12);
    ctx.lineWidth = 3;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(ctx, [[512 + dx * 30, 512 + dy * 30], [512 + dx * 84, 512 + dy * 84]]);
    ctx.beginPath();
    ctx.arc(512, 512, 7, 0, 7);
    ctx.fill();
  });

/** Both lens shapes, for "can you see this point through the glass?" Covers 4 x 2 units. */
const lensMask = () =>
  sheet(1024, 512, (ctx) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = "#fff";
    for (const side of SIDES) {
      ctx.beginPath();
      OUTLINE.forEach((p) => ctx.lineTo(((side * (CX + p.x)) / 4 + 0.5) * 1024, (0.5 - p.y / 2) * 512));
      ctx.fill();
    }
  });

export function createLensView(): LensView {
  const mask = lensMask();
  // Sampled at computed positions, where the GPU would pick the wrong mip.
  mask.generateMipmaps = false;
  mask.minFilter = THREE.LinearFilter;
  return { uInverse: { value: new THREE.Matrix4() }, uMask: { value: mask }, uFacing: { value: 1 }, uOpen: { value: 0 } };
}

const PLAN = 5.6; // world size of the blueprint

/** The reactor as a drawing, at the 3D model's own dimensions. */
const plan = () =>
  sheet(2048, 2048, (ctx, font) => {
    const U = 2048 / PLAN;
    const at = (deg: number, r: number): [number, number] => {
      const a = (deg * Math.PI) / 180;
      return [1024 + Math.cos(a) * r * U, 1024 - Math.sin(a) * r * U];
    };
    const circle = (x: number, y: number, r: number) => {
      ctx.beginPath();
      ctx.arc(x, y, r * U, 0, 7);
      ctx.stroke();
    };
    for (const [r, w] of [[2.29, 4], [2.085, 2.5], [1.94, 2.5], [1.76, 3], [1.1, 3], [0.94, 2.5], [0.66, 2.5], [0.535, 2.5]]) {
      ctx.lineWidth = w;
      circle(1024, 1024, r);
    }
    ctx.lineWidth = 2;
    for (let i = 0; i < 72; i++) line(ctx, [at(i * 5, 1.84), at(i * 5, 1.9)]);
    [116, 64, 172, 210, 248, 292, 330, 10].forEach((mid, i) => {
      const half = i < 2 ? 17.2 : 11;
      const edge = (r: number, from: number, to: number) => Array.from({ length: 13 }, (_, k) => at(from + ((to - from) * k) / 12, r));
      ctx.lineWidth = 2.5;
      line(ctx, [...edge(1.66, mid - half, mid + half), ...edge(1.15, mid + half, mid - half)], true);
      ctx.lineWidth = 1;
      for (let k = 1; k < 8; k++) line(ctx, [at(mid - half + (k * half) / 4, 1.15), at(mid - half + (k * half) / 4, 1.66)]);
    });
    ctx.lineWidth = 3;
    [90, 190, 230, 310, 350].forEach((a) => line(ctx, [at(a, 1.16), at(a, 1.64)]));
    for (const [r, tip, w] of [[1.3, -90, 4], [0.96, -90, 2], [0.4, 90, 2]]) {
      ctx.lineWidth = w;
      line(ctx, [at(tip, r), at(tip + 120, r), at(tip + 240, r)], true);
    }
    [30, 150, 270].forEach((a) => circle(...at(a, 1.24), 0.215));
    ctx.lineWidth = 1;
    ctx.setLineDash([22, 10, 4, 10]);
    line(ctx, [[40, 1024], [2008, 1024]]);
    line(ctx, [[1024, 40], [1024, 2008]]);
    ctx.setLineDash([]);
    ctx.font = font(28);
    for (const [label, deg, r, side] of [["CASING", 48, 2.29, 1], ["COILS ×8", 128, 1.66, -1], ["CORE", -48, 0.5, 1], ["GAS TUBES ×5", -130, 1.64, -1]] as const) {
      const [ex, ey] = at(deg, 2.45);
      line(ctx, [at(deg, r), [ex, ey], [ex + side * 36, ey]]);
      ctx.textAlign = side > 0 ? "left" : "right";
      ctx.fillText(label, ex + side * 46, ey + 10);
    }
  });

/* ── the blueprint ────────────────────────────────────────────────── */

/**
 * Drawn in the space where the reactor will be, but only where a lens is in
 * front of it: each fragment looks back at the camera and asks whether that
 * line passes through the glass. Once you are wearing them it is everywhere.
 */
export function Blueprint({ progress, view }: { progress: React.RefObject<number>; view: LensView }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { ...view, uPlan: { value: plan() }, uPower: { value: 0 }, uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying vec3 vWorld;
          void main() {
            vUv = uv;
            vec4 w = modelMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uPlan; uniform sampler2D uMask; uniform mat4 uInverse;
          uniform float uOpen; uniform float uFacing; uniform float uPower; uniform float uTime;
          varying vec2 vUv; varying vec3 vWorld;
          void main() {
            vec3 eye = (uInverse * vec4(cameraPosition, 1.0)).xyz;
            vec3 here = (uInverse * vec4(vWorld, 1.0)).xyz;
            float t = eye.z / (eye.z - here.z);
            vec2 hit = mix(eye, here, t).xy;
            float seen = t > 0.0 && t < 1.0 && abs(hit.x) < 2.0 && abs(hit.y) < 1.0
              ? texture2D(uMask, vec2(hit.x / 4.0 + 0.5, hit.y / 2.0 + 0.5)).r : 0.0;
            float ink = texture2D(uPlan, vUv).r;
            float r = length(vUv - 0.5) * 2.0;
            float sweep = smoothstep(0.1, 0.0, abs(r - fract(uTime * 0.16) * 1.3));
            vec3 col = vec3(0.07, 0.58, 0.95) * ink * (0.75 + sweep * 2.2);
            gl_FragColor = vec4(col * max(seen * uFacing, uOpen) * uPower, 1.0);
          }`,
      }),
    [view],
  );
  useEffect(
    () => () => {
      material.uniforms.uPlan.value.dispose();
      material.dispose();
    },
    [material],
  );
  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uPower.value = smooth(win(clock.elapsedTime, 1.4, 2.4)) * (1 - win(progress.current ?? 0, 0.46, 0.64));
  });
  return (
    <mesh material={material} position-z={0.5}>
      <planeGeometry args={[PLAN, PLAN]} />
    </mesh>
  );
}

/* ── the specs ────────────────────────────────────────────────────── */

const readoutMaterial = (texture: THREE.Texture) =>
  new THREE.ShaderMaterial({
    uniforms: { uMap: { value: texture }, uBoot: { value: 0 }, uPower: { value: 1 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uBoot; uniform float uPower; varying vec2 vUv;
      void main() {
        float front = mix(0.95, 0.05, uBoot);
        float on = step(front, vUv.y);
        float scan = smoothstep(0.035, 0.0, abs(vUv.y - front)) * step(0.001, uBoot) * step(uBoot, 0.999);
        float ink = texture2D(uMap, vUv).r * on;
        gl_FragColor = vec4(vec3(0.2, 0.68, 1.0) * (ink * 1.5 + scan * 1.6) * uPower, 1.0);
      }`,
  });

export default function Specs({ progress, view }: { progress: React.RefObject<number>; view: LensView }) {
  const geo = useMemo(() => buildSpecs(), []);
  const mat = useMemo(() => {
    const metal = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ metalness: 1, ...o });
    return {
      // Black acetate: no metal in it, all of its shape comes from the gloss.
      rim: new THREE.MeshPhysicalMaterial({ color: "#12161c", metalness: 0, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.7 }),
      wire: metal({ color: "#c9d3da", roughness: 0.22 }),
      gold: metal({ color: "#f0b45a", roughness: 0.38, emissive: "#8a4d08", emissiveIntensity: 0.3 }),
      tint: new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.06, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, emissive: "#12307c", emissiveIntensity: 0.25 }),
      // Reflections on their own layer, so clear glass can still mirror the studio lights.
      coat: new THREE.MeshPhysicalMaterial({ color: "#7f9fe0", metalness: 1, roughness: 0.2, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      light: glow("#3b9dff", "#a9dcff"),
      readout: { [-1]: readoutMaterial(readout(-1)), [1]: readoutMaterial(readout(1)) } as Record<number, THREE.ShaderMaterial>,
    };
  }, []);
  useEffect(
    () => () => {
      const free = (o: object) =>
        Object.values(o).forEach((v) => (v instanceof THREE.BufferGeometry || v instanceof THREE.Material ? v.dispose() : free(v)));
      SIDES.forEach((s) => mat.readout[s].uniforms.uMap.value.dispose());
      free(geo);
      free(mat);
    },
    [geo, mat],
  );

  const specs = useRef<THREE.Group>(null);
  const arms = useRef<(THREE.Group | null)[]>([]);

  // Load sequence: rise, unfold one arm then the other, switch on.
  const entry = useRef({ rise: 0, left: 0, right: 0, boot: 0 });
  useEffect(() => {
    const tl = createTimeline()
      .add(entry.current, { rise: [0, 1], duration: 1500, ease: "outExpo" }, 0)
      .add(entry.current, { left: [0, 1], duration: 900, ease: "outBack(1.15)" }, 350)
      .add(entry.current, { right: [0, 1], duration: 900, ease: "outBack(1.15)" }, 520)
      .add(entry.current, { boot: [0, 1], duration: 1000, ease: "inOutQuad" }, 1250);
    return () => {
      tl.cancel();
    };
  }, []);

  const scratch = useMemo(() => ({ lens: new THREE.Vector3(), worn: new THREE.Vector3(), euler: new THREE.Euler() }), []);

  useFrame(({ clock, camera, size }) => {
    const g = specs.current;
    if (!g) return;
    const p = progress.current ?? 0;
    const t = clock.elapsedTime;
    const e = entry.current;

    // Sized and placed by the screen, so the name below always has room.
    const restZ = 2.2;
    const high = 2 * (camera.position.z - restZ) * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2));
    const scale = Math.min(0.57 * high, (0.84 * high * size.width) / size.height) / WIDTH;

    const turn = smooth(win(p, 0.03, 0.2));
    const through = win(p, 0.14, 0.34) ** 2;
    const still = 1 - turn;

    scratch.euler.set(
      (0.1 + Math.sin(t * 0.37) * 0.04) * still + (1 - e.rise) * 1.1,
      lerp(-0.32 + Math.sin(t * 0.5) * 0.16, Math.PI, turn),
      Math.sin(turn * Math.PI) * 0.2 + Math.sin(t * 0.43) * 0.015 * still,
    );
    g.rotation.copy(scratch.euler);
    g.scale.setScalar(scale * lerp(0.6, 1, e.rise));

    // Put one lens on the camera's axis, then bring it past the camera.
    scratch.lens.set(CX, 0, -BEND * CX * CX).multiplyScalar(scale).applyEuler(scratch.euler);
    const z = lerp(restZ, 3.6, turn) + through * (camera.position.z + 0.5 - 3.6);
    scratch.worn.set(-scratch.lens.x, lerp(0.35, 0, through) - scratch.lens.y, z - scratch.lens.z);
    g.position.set(0, high * 0.225 - (1 - e.rise) * 0.9 + Math.sin(t * 0.6) * 0.02 * still, restZ);
    g.position.lerp(scratch.worn, turn);

    SIDES.forEach((side, i) => {
      const a = arms.current[i];
      if (a) a.rotation.y = side * lerp(1.52, -0.05, side < 0 ? e.left : e.right);
    });

    const near = win(camera.position.z - g.position.z, 0.15, 1.6);
    // From the wearer's side the glass is clear; the mirror coat faces the world.
    mat.tint.opacity = lerp(0.32, 0.16, turn) * near;
    mat.coat.opacity = lerp(0.4, 0.06, turn) * near;
    mat.light.uniforms.uPower.value = 0.5 * e.boot;
    SIDES.forEach((side) => {
      const u = mat.readout[side].uniforms;
      u.uBoot.value = e.boot;
      // Off before they turn: from behind, the text would be mirrored.
      u.uPower.value = (0.92 + Math.sin(t * 2.3 + side) * 0.08) * (1 - win(p, 0.04, 0.11));
    });

    g.visible = p < 0.36;
    g.updateMatrixWorld();
    view.uInverse.value.copy(g.matrixWorld).invert();
    view.uFacing.value = smooth(win(Math.abs(Math.cos(scratch.euler.y)), 0.2, 0.5));
    view.uOpen.value = smooth(win(p, 0.31, 0.35));
  });

  return (
    <group ref={specs}>
      <mesh geometry={geo.rims} material={mat.rim} />
      <mesh geometry={geo.wire} material={mat.wire} />
      <mesh geometry={geo.barrels} material={mat.wire} />
      <mesh geometry={geo.screws} material={mat.gold} />
      <mesh geometry={geo.nose} material={mat.gold} />
      <mesh geometry={geo.edge} material={mat.light} />
      {SIDES.map((side, i) => (
        <group key={side}>
          <mesh geometry={geo.lens[side]} material={mat.tint} renderOrder={4} />
          <mesh geometry={geo.lens[side]} material={mat.coat} renderOrder={5} />
          <mesh geometry={geo.lens[side]} material={mat.readout[side]} position-z={-0.012} renderOrder={6} />
          <group
            ref={(el) => {
              arms.current[i] = el;
            }}
            // Folded, one arm lies over the other.
            position={[side * HINGE.x, HINGE.y, HINGE.z - (side < 0 ? 0.05 : 0)]}
          >
            <mesh geometry={geo.arm} material={mat.wire} />
            <mesh geometry={geo.armLight} material={mat.light} position={[side * 0.017, 0, -0.3]} />
          </group>
        </group>
      ))}
    </group>
  );
}
