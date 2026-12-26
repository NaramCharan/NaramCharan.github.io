import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Geometry for the conduit. Same shop as the hero reactor (reactor3d/parts):
 * turned metal with crisp chamfers, wound copper, bent glass. 1 unit = 100px.
 *
 * Curves get just enough segments to stay within 0.15 of a screen pixel. More
 * can't be seen, and edge smoothing shades every sliver of a triangle again.
 */

const TAU = Math.PI * 2;
type Profile = [r: number, along: number][];

/**
 * Turned on a lathe about +Y. Walk the profile bottom, outer edge, top; each
 * step keeps a crisp edge. Highlights smear across the tool's grooves on the
 * side of a part (`face` false) and round them on a dial seen from the front.
 */
export function turned(profile: Profile, segments = 42, face = false) {
  const bands = profile.slice(1).map(([r1, y1], i) => {
    const [r0, y0] = profile[i];
    const band = new THREE.LatheGeometry([new THREE.Vector2(r0, y0), new THREE.Vector2(r1, y1)], segments);
    // Explicit tangents, or the shader guesses them per triangle and facets.
    const run = Math.hypot(r1 - r0, y1 - y0) || 1;
    const at = band.attributes.position;
    const tangent = new Float32Array(at.count * 4);
    for (let j = 0; j < at.count; j++) {
      const angle = (Math.floor(j / 2) / segments) * TAU;
      if (face) tangent.set([Math.cos(angle), 0, -Math.sin(angle), 1], j * 4);
      else tangent.set([(Math.sin(angle) * (r1 - r0)) / run, (y1 - y0) / run, (Math.cos(angle) * (r1 - r0)) / run, 1], j * 4);
    }
    return band.setAttribute("tangent", new THREE.BufferAttribute(tangent, 4));
  });
  return mergeGeometries(bands)!;
}
/** Same, with the axis along +X or +Z. */
const turnedX = (profile: Profile, segments?: number) => turned(profile, segments).rotateZ(-Math.PI / 2);
const turnedZ = (profile: Profile, segments?: number) => turned(profile, segments, true).rotateX(Math.PI / 2);

const around = (part: THREE.BufferGeometry, count: number, place: (g: THREE.BufferGeometry, angle: number, i: number) => void, skip?: (i: number) => boolean) => {
  const copies: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    if (skip?.(i)) continue;
    const copy = part.clone();
    place(copy, (i / count) * TAU, i);
    copies.push(copy);
  }
  return mergeGeometries(copies)!;
};

const extrude = (shape: THREE.Shape, depth: number, bevel: number, segments = 3, curveSegments = 20) =>
  new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: segments,
    curveSegments,
  }).translate(0, 0, -depth / 2);

/** Socket-head screw facing +Z. */
export function screw(radius: number) {
  const head = new THREE.Shape().absarc(0, 0, radius, 0, TAU, false) as THREE.Shape;
  const hex = new THREE.Path();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * -TAU;
    const [x, y] = [Math.cos(a) * radius * 0.52, Math.sin(a) * radius * 0.52];
    if (i) hex.lineTo(x, y);
    else hex.moveTo(x, y);
  }
  head.holes.push(hex);
  return extrude(head, 0.03, radius * 0.18, 2, 12);
}

class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(private r: number, private length: number, private turns: number) {
    super();
  }
  getPoint(t: number, out = new THREE.Vector3()) {
    const a = t * this.turns * TAU;
    return out.set(Math.sin(a) * this.r, t * this.length, Math.cos(a) * this.r);
  }
}
/** Copper wire wound about +Y, starting at the origin. */
export const winding = (r: number, length: number, turns: number, wire: number) =>
  new THREE.TubeGeometry(new Helix(r, length, turns), Math.round(turns * (r > 0.2 ? 40 : 28)), wire, r > 0.2 ? 8 : 6);

/** Rectangle with the corners cut off, armour-plate style. */
function plate<T extends THREE.Path>(path: T, w: number, h: number, cut: number) {
  const [x, y] = [w / 2, h / 2];
  [[-x + cut, y], [x - cut, y], [x, y - cut], [x, -y + cut], [x - cut, -y], [-x + cut, -y], [-x, -y + cut], [-x, y - cut]].forEach(([px, py], i) =>
    i ? path.lineTo(px, py) : path.moveTo(px, py),
  );
  path.closePath();
  return path;
}

/** The framed display the root label sits on. The label itself lies at z = 0. */
export function display(w: number, h: number) {
  const rim = 0.075;
  const cut = 0.15;
  const frame = plate(new THREE.Shape(), w, h, cut);
  frame.holes.push(plate(new THREE.Path(), w - rim * 2, h - rim * 2, cut - rim * 0.55));
  const line = plate(new THREE.Path(), w - rim * 2 - 0.036, h - rim * 2 - 0.036, cut - rim * 0.55 - 0.01)
    .getSpacedPoints(260)
    .slice(0, -1)
    .map((p) => new THREE.Vector3(p.x, p.y, 0));
  return {
    frame: extrude(frame, 0.13, 0.026, 4),
    glass: new THREE.ShapeGeometry(plate(new THREE.Shape(), w - rim, h - rim, cut - 0.03)),
    line: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, true, "catmullrom", 0), 260, 0.0085, 6, true),
    screws: mergeGeometries(
      [-1, 1].flatMap((sx) => [-1, 1].map((sy) => screw(0.026).translate(sx * (w / 2 - cut * 0.62), sy * (h / 2 - cut * 0.62), 0))),
    )!,
  };
}

/** The pressure vessel behind the display: finned barrel in the middle, mirrored wings either side. */
export function barrel(half: number) {
  const fins = Math.round((half * 2) / 0.085);
  const pitch = (half * 2) / fins;
  const profile: Profile = [[0.36, -half]];
  for (let i = 0; i < fins; i++) {
    const x = -half + i * pitch;
    profile.push([0.4, x + pitch * 0.18], [0.455, x + pitch * 0.2], [0.465, x + pitch * 0.32], [0.465, x + pitch * 0.68], [0.455, x + pitch * 0.8], [0.4, x + pitch * 0.82]);
  }
  profile.push([0.36, half]);
  return turnedX(profile, 56);
}

/** One wing of the vessel, built outward from x = 0. Short ones (phones) drop the copper. */
export function wing(length: number) {
  const full = length > 1.1;
  const cap = full ? 0.32 : 0.24;
  const flange = full ? 0.17 : 0.09;
  const collar = full ? 0.12 : 0;
  const coil = full ? 0.4 : 0;
  const core = Math.max(0.05, length - cap - flange - collar - coil);
  const at = { flange: 0, coil: flange, collar: flange + coil, core: flange + coil + collar, cap: flange + coil + collar + core };
  const c = cap / 0.32;
  const cone: Profile = [[0.24, 0], [0.24, 0.03], [0.17, 0.05], [0.1, 0.085], [0.075, 0.1], [0.0001, 0.102]];
  return {
    at,
    core,
    flange: turnedX(
      full
        ? [[0.3, 0], [0.475, 0], [0.495, 0.02], [0.495, 0.055], [0.47, 0.06], [0.47, 0.08], [0.495, 0.085], [0.495, 0.13], [0.475, 0.15], [0.42, 0.155], [0.42, 0.17], [0.3, 0.17]]
        : [[0.3, 0], [0.47, 0], [0.49, 0.018], [0.49, 0.06], [0.47, 0.078], [0.3, 0.09]],
      58,
    ),
    bobbin: full ? turnedX([[0.37, 0], [0.37, coil]], 48) : null,
    copper: full ? winding(0.4, coil - 0.04, 9, 0.021).rotateZ(-Math.PI / 2).translate(0.02, 0, 0) : null,
    collar: full ? turnedX([[0.3, 0], [0.45, 0], [0.475, 0.02], [0.475, 0.095], [0.45, 0.115], [0.3, 0.12]], 58) : null,
    glass: new THREE.CylinderGeometry(0.31, 0.31, core, 48, 1, true).rotateZ(Math.PI / 2).translate(core / 2, 0, 0),
    rods: around(new THREE.CylinderGeometry(0.021, 0.021, core, 10).rotateZ(Math.PI / 2).translate(core / 2, 0.375, 0), 5, (g, a) => g.rotateX(a + 0.63)),
    cones: mergeGeometries([turnedX(cone, 40), turnedX(cone, 40).rotateY(Math.PI).translate(core, 0, 0)])!,
    plasma: tube(new THREE.LineCurve3(new THREE.Vector3(0.05, 0, 0), new THREE.Vector3(core - 0.05, 0, 0)), 4, 0.18, 36),
    cap: turnedX(
      (
        [
          [0.3, 0], [0.46, 0], [0.48, 0.02], [0.48, 0.07], [0.465, 0.08], [0.43, 0.082], [0.43, 0.112], [0.465, 0.114], [0.475, 0.122], [0.475, 0.15],
          [0.44, 0.18], [0.35, 0.2], [0.335, 0.215], [0.335, 0.25], [0.31, 0.272], [0.2, 0.28], [0.19, 0.292], [0.18, 0.315], [0.0001, 0.32],
        ] as Profile
      ).map(([r, x]) => [r, x * c]),
      58,
    ),
    capLight: new THREE.TorusGeometry(0.436, 0.0165 * c, 8, 56).rotateY(Math.PI / 2).translate(0.097 * c, 0, 0),
  };
}

/** Threaded neck under the vessel; the stem's glass comes out of it. Hangs down from y = 0. */
export const neck = () =>
  turned([
    [0.0001, -0.27], [0.125, -0.27], [0.135, -0.26], [0.17, -0.26], [0.18, -0.25], [0.18, -0.19], [0.165, -0.18], [0.165, -0.165],
    [0.235, -0.16], [0.25, -0.145], [0.25, -0.09], [0.235, -0.075], [0.21, -0.07], [0.21, 0.04],
  ]);

/** The splitter: a small reactor face, radius 1, facing +Z. */
export function hub() {
  const core = new THREE.Shape();
  [0, 1, 2].forEach((i) => {
    const corner = (k: number) => new THREE.Vector2(0, 0.4).rotateAround(new THREE.Vector2(), (k * TAU) / 3);
    const [v, before, after] = [corner(i), corner(i + 2), corner(i + 1)];
    const [a, b] = [v.clone().lerp(before, 0.08), v.clone().lerp(after, 0.08)];
    if (i) core.lineTo(a.x, a.y);
    else core.moveTo(a.x, a.y);
    core.quadraticCurveTo(v.x, v.y, b.x, b.y);
  });
  core.closePath();
  const half = (from: number) => new THREE.TorusGeometry(0.8, 0.021, 8, 32, Math.PI - 0.12).rotateZ(from + 0.06);
  return {
    casing: turnedZ([
      [0.9, -0.46], [0.97, -0.42], [1, -0.34], [1, -0.02], [0.985, 0.04], [0.95, 0.075], [0.85, 0.075], [0.838, 0.06], [0.83, 0.0], [0.77, 0.0],
      [0.762, 0.06], [0.75, 0.072], [0.71, 0.072], [0.695, 0.055], [0.69, -0.12],
    ], 60),
    floor: turnedZ([[0.7, -0.12], [0.0001, -0.12]], 56),
    // clear of the pipe ports at 3, 6, 9 and 12 o'clock
    screws: around(screw(0.036), 12, (g, a) => g.translate(0.9, 0, 0.075).rotateZ(a), (i) => i % 3 === 0),
    left: half(Math.PI / 2),
    right: half(-Math.PI / 2),
    copper: around(new THREE.CapsuleGeometry(0.0165, 0.17, 2, 8).rotateZ(Math.PI / 2).translate(0.565, 0, -0.03), 96, (g, a) => g.rotateZ(a), (i) => i % 16 < 2),
    bobbin: turnedZ([[0.67, -0.12], [0.67, -0.04], [0.46, -0.04], [0.46, -0.12]], 48),
    clamps: around(new RoundedBoxGeometry(0.25, 0.062, 0.12, 2, 0.014).translate(0.565, 0, -0.04), 6, (g, a) => g.rotateZ(a + (0.5 / 96) * TAU)),
    collar: turnedZ([[0.455, -0.12], [0.455, 0.03], [0.44, 0.05], [0.405, 0.05], [0.392, 0.035], [0.385, -0.03], [0.3, -0.07], [0.0001, -0.08]], 48),
    collarLight: new THREE.TorusGeometry(0.385, 0.009, 6, 44),
    core: extrude(core, 0.07, 0.02).scale(0.86, 0.86, 1),
    lens: new THREE.SphereGeometry(0.52, 48, 16, 0, TAU, 0, Math.PI * 0.28).rotateX(Math.PI / 2).translate(0, 0, -0.33),
    port: turned([
      [0.24, 0.82], [0.31, 0.86], [0.31, 0.98], [0.295, 1.0], [0.265, 1.005], [0.265, 1.04], [0.29, 1.045], [0.3, 1.06], [0.3, 1.16], [0.28, 1.185], [0.2, 1.19],
    ], 36),
  };
}

/** Sleeve that grips the end of a glass tube, along +Y from 0. */
export const ferrule = () =>
  turned([
    [0.1, 0], [0.155, 0], [0.168, 0.012], [0.168, 0.05], [0.158, 0.056], [0.158, 0.068], [0.168, 0.074], [0.168, 0.086], [0.158, 0.092],
    [0.158, 0.104], [0.168, 0.11], [0.168, 0.15], [0.158, 0.163], [0.138, 0.168], [0.134, 0.21], [0.122, 0.22], [0.1, 0.22],
  ], 36);

/** Pipe clamp around a tube running along +Y, with ears to either side and a post behind. */
export function clamp() {
  return {
    post: new RoundedBoxGeometry(0.12, 0.12, 0.5, 4, 0.03).translate(0, 0, -0.3),
    ring: turned([[0.11, -0.055], [0.15, -0.055], [0.162, -0.044], [0.162, 0.044], [0.15, 0.055], [0.11, 0.055]], 36),
    ears: new RoundedBoxGeometry(0.52, 0.1, 0.075, 3, 0.016),
    screws: mergeGeometries([-1, 1].map((side) => screw(0.03).translate(side * 0.208, 0, 0.045)))!,
  };
}

/** Where a tube enters a branch header. Stands on y = 0, the header's top edge. */
export function socket() {
  return {
    base: turned([
      [0.3, -0.03], [0.3, 0.05], [0.285, 0.066], [0.232, 0.07], [0.226, 0.08], [0.226, 0.13], [0.214, 0.14], [0.194, 0.143], [0.194, 0.173],
      [0.214, 0.176], [0.224, 0.186], [0.224, 0.24], [0.205, 0.26], [0.17, 0.264], [0.164, 0.3], [0.15, 0.312], [0.1, 0.312],
    ], 46),
    light: new THREE.TorusGeometry(0.2, 0.0155, 8, 40).rotateX(Math.PI / 2).translate(0, 0.158, 0),
    bolts: around(new THREE.CylinderGeometry(0.021, 0.021, 0.03, 6).translate(0.262, 0.078, 0), 10, (g, a) => g.rotateY(a + 0.314)),
    rail: extrude(
      plate(new THREE.Shape(), 1.16, 0.13, 0.045),
      0.16,
      0.016,
    ),
    railScrews: mergeGeometries([-1, 1].flatMap((side) => [0.36, 0.49].map((x) => screw(0.022).translate(side * x, 0, 0.09))))!,
  };
}

/**
 * Centre line of a bent tube: straight runs joined by round bends, in the
 * plane of the page, easing in depth from the first point to the last.
 */
export class Pipe extends THREE.Curve<THREE.Vector3> {
  private path = new THREE.CurvePath<THREE.Vector2>();
  constructor(points: [number, number][], bend: number, private z0: number, private z1: number) {
    super();
    const v = points.map((p) => new THREE.Vector2(...p));
    let from = v[0];
    for (let i = 1; i < v.length - 1; i++) {
      const [into, away] = [v[i - 1], v[i + 1]].map((p) => p.clone().sub(v[i]).setLength(bend));
      const start = v[i].clone().add(into);
      const end = v[i].clone().add(away);
      this.path.add(new THREE.LineCurve(from, start));
      // control points for a circular quarter bend
      const k = 1 - 0.5522847;
      this.path.add(new THREE.CubicBezierCurve(start, v[i].clone().add(into.clone().multiplyScalar(k)), v[i].clone().add(away.clone().multiplyScalar(k)), end));
      from = end;
    }
    this.path.add(new THREE.LineCurve(from, v[v.length - 1]));
  }
  getPoint(t: number, out = new THREE.Vector3()) {
    const p = this.path.getPointAt(THREE.MathUtils.clamp(t, 0, 1));
    return out.set(p.x, p.y, THREE.MathUtils.lerp(this.z0, this.z1, THREE.MathUtils.smootherstep(t, 0, 1)));
  }
}

/** Glass tube round a curve. `axis` tells the gas shader which way the tube runs. */
export function tube(curve: THREE.Curve<THREE.Vector3>, segments: number, radius: number, sides: number) {
  const geo = new THREE.TubeGeometry(curve, segments, radius, sides);
  const axis = new Float32Array(geo.attributes.position.count * 3);
  geo.tangents.forEach((t, i) => {
    for (let j = 0; j <= sides; j++) t.toArray(axis, (i * (sides + 1) + j) * 3);
  });
  return geo.setAttribute("axis", new THREE.BufferAttribute(axis, 3));
}

/** Position and turn that put a +Y part onto a curve at `t`, its +Z side to the viewer. */
export function onto(curve: THREE.Curve<THREE.Vector3>, t: number, back = false) {
  const tangent = curve.getTangentAt(t);
  if (back) tangent.negate();
  const side = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 0, 1)).normalize();
  const front = new THREE.Vector3().crossVectors(side, tangent);
  return { position: curve.getPointAt(t), quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, tangent, front)) };
}
