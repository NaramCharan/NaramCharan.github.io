import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * The cradle the reactor lies in. Same construction as reactor3d/parts.tsx:
 * one lathe band per profile step, so chamfers stay crisp. Here +Y is up.
 */
function turned(profile: [r: number, y: number][], segments = 256) {
  const geo = mergeGeometries(
    profile.slice(1).map((end, i) =>
      new THREE.LatheGeometry([new THREE.Vector2(...end), new THREE.Vector2(...profile[i])], segments),
    ),
  )!;
  const at = geo.attributes.position;
  const tangent = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    const r = Math.hypot(at.getX(i), at.getZ(i)) || 1;
    tangent.set([-at.getZ(i) / r, 0, at.getX(i) / r, 1], i * 4);
  }
  return geo.setAttribute("tangent", new THREE.BufferAttribute(tangent, 4));
}

function around(part: THREE.BufferGeometry, count: number, turn = 0) {
  return mergeGeometries(
    Array.from({ length: count }, (_, i) => part.clone().rotateY(((i + turn) / count) * Math.PI * 2)),
  )!;
}

/** Everything here is measured from the reactor's mid plane. */
export const FLOOR = -0.4;
export const EMITTER = { r: 2.53, y: -0.06 };

function build() {
  const { r, y } = EMITTER;
  return {
    // inner lip, trough for the emitter, skirt with a deep groove round it, foot
    body: turned([
      [2.3, -0.2], [2.3, -0.03], [2.315, -0.015], [2.36, -0.015], [2.375, -0.03], [2.375, -0.055], [2.41, -0.055],
      [2.425, -0.07], [2.425, -0.1], [2.44, -0.115], [2.6, -0.115], [2.615, -0.1], [2.615, -0.06], [2.63, -0.045],
      [2.69, -0.045], [2.71, -0.06], [2.71, -0.085], [2.745, -0.1], [2.75, -0.115], [2.75, -0.14], [2.735, -0.155],
      [2.64, -0.155], [2.64, -0.275], [2.735, -0.275], [2.76, -0.29], [2.79, -0.305], [2.79, -0.345], [2.76, -0.365],
      [2.6, -0.365],
    ]),
    emitter: new THREE.TorusGeometry(r, 0.016, 10, 256).rotateX(Math.PI / 2).translate(0, y, 0),
    underglow: new THREE.TorusGeometry(2.6, 0.014, 8, 200).rotateX(Math.PI / 2).translate(0, -0.375, 0),
    // light behind a row of cooling fins, in the skirt's groove
    backlight: new THREE.CylinderGeometry(2.645, 2.645, 0.11, 256, 1, true).translate(0, -0.215, 0),
    fins: around(new THREE.BoxGeometry(0.08, 0.13, 0.024).translate(2.69, -0.215, 0), 252),
    clamps: around(
      mergeGeometries([
        new RoundedBoxGeometry(0.26, 0.034, 0.13, 2, 0.012).translate(2.335, 0.1, 0),
        new RoundedBoxGeometry(0.05, 0.2, 0.13, 2, 0.014).translate(2.445, 0.015, 0),
        new RoundedBoxGeometry(0.1, 0.05, 0.19, 2, 0.014).translate(2.4, -0.035, 0),
      ])!,
      8,
      0.5,
    ),
    bolts: around(
      mergeGeometries(
        [-0.034, 0.034].map((z) => new THREE.CylinderGeometry(0.02, 0.02, 0.026, 20).translate(2.41, 0.124, z)),
      )!,
      8,
      0.5,
    ),
  };
}

let made: ReturnType<typeof build> | undefined;
/** Kept once made, so HoloCanvas can have it ready before React needs it. */
export const buildCradle = () => (made ??= build());
