import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BLOCKS, type Shape } from "@/lib/holo";

/**
 * The swarm: one draw call of small chamfered metal blocks. Every shape lives
 * in a texture, and the vertex shader flies each block between two of them,
 * so a rebuild costs the CPU nothing.
 */

const ACROSS = 128;
/** Radius of the glass floor the shapes stand on. */
export const FLOOR = 2.62;

/** Two texels per block and shape: where it is, and how big. */
function pack(shapes: Shape[], part: "place" | "size") {
  const rows = Math.ceil(BLOCKS / ACROSS);
  const data = new Float32Array(ACROSS * rows * 4 * shapes.length);
  shapes.forEach((s, i) => data.set(s[part], i * ACROSS * rows * 4));
  const texture = new THREE.DataArrayTexture(data, ACROSS, rows, shapes.length);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.FloatType;
  texture.needsUpdate = true;
  return texture;
}

/**
 * A chamfered cube. `position` holds the corner's sign and `inset` the axes
 * the chamfer pulls it in on, so the bevel keeps its width however far a
 * block is stretched.
 */
function chamferedCube() {
  const position: number[] = [];
  const inset: number[] = [];
  const normal: number[] = [];
  type Vertex = { sign: number[]; face: number };
  const at = ({ sign, face }: Vertex) => sign.map((s, axis) => (axis === face ? s : s * 0.7));
  const tri = (a: Vertex, b: Vertex, c: Vertex, n: number[]) => {
    const [p, q, r] = [a, b, c].map((v) => new THREE.Vector3(...at(v)));
    const out = new THREE.Vector3(...n);
    const flipped = q.clone().sub(p).cross(r.clone().sub(p)).dot(out) < 0;
    out.normalize();
    for (const v of flipped ? [a, c, b] : [a, b, c]) {
      position.push(...v.sign);
      inset.push(...[0, 1, 2].map((axis) => (axis === v.face ? 0 : 1)));
      normal.push(out.x, out.y, out.z);
    }
  };
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex, n: number[]) => {
    tri(a, b, c, n);
    tri(a, c, d, n);
  };
  const S = [-1, 1];
  const corner = (axes: Record<number, number>) => [0, 1, 2].map((axis) => axes[axis]);
  for (let face = 0; face < 3; face++) {
    const [u, v] = [(face + 1) % 3, (face + 2) % 3];
    for (const s of S) {
      const n = [0, 0, 0];
      n[face] = s;
      const [a, b, c, d] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => ({ sign: corner({ [face]: s, [u]: p, [v]: q }), face }));
      quad(a, b, c, d, n);
    }
    // the edges running along `face`, between the u and v sides
    for (const su of S)
      for (const sv of S) {
        const n = [0, 0, 0];
        n[u] = su;
        n[v] = sv;
        const end = (s: number, side: number) => ({ sign: corner({ [face]: s, [u]: su, [v]: sv }), face: side });
        quad(end(-1, u), end(1, u), end(1, v), end(-1, v), n);
      }
  }
  for (const x of S) for (const y of S) for (const z of S) {
    const sign = [x, y, z];
    tri({ sign, face: 0 }, { sign, face: 1 }, { sign, face: 2 }, sign);
  }
  return swarmOf(
    mergeVertices(
      new THREE.BufferGeometry()
        .setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
        .setAttribute("inset", new THREE.Float32BufferAttribute(inset, 3))
        .setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)),
    ),
  );
}

/** No chamfers: enough for reflections and shadows. */
function plainCube() {
  const box = new THREE.BoxGeometry(2, 2, 2).deleteAttribute("uv");
  return swarmOf(box.setAttribute("inset", new THREE.Float32BufferAttribute(new Float32Array(box.attributes.position.count * 3), 3)));
}

function swarmOf(block: THREE.BufferGeometry) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = block.index;
  for (const [name, attribute] of Object.entries(block.attributes)) geometry.setAttribute(name, attribute);
  geometry.instanceCount = BLOCKS;
  return geometry;
}

const FLIGHT = /* glsl */ `
  attribute vec3 inset;
  uniform highp sampler2DArray uPlace;
  uniform highp sampler2DArray uSize;
  uniform float uShape;   // 1.0 = shape 1 at rest, 1.5 = halfway to shape 2
  uniform float uTime;
  uniform float uLift;    // how much gold blocks bob
  varying float vTone;
  varying float vGold;
  varying float vAir;
  varying vec3 vSeat;     // where on the block, -1..1
  varying vec3 vHome;     // the block's own centre, before the stage turns
  varying float vId;
  varying vec3 vPoint;    // this point, before the stage turns

  vec3 hash3(float n) { return fract(sin(vec3(n, n + 17.3, n + 41.7) * vec3(12.9898, 78.233, 39.425)) * 43758.5453); }
  mat3 spin(vec3 a, float r) {
    float s = sin(r), c = cos(r), o = 1.0 - c;
    return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c);
  }

  mat3 blockTurn;
  vec3 blockAt;
  void fly() {
    int id = gl_InstanceID;
    ivec2 cell = ivec2(id % ${ACROSS}, id / ${ACROSS});
    int from = clamp(int(floor(uShape)), 0, LAST_SHAPE - 1);
    float t = clamp(uShape - float(from), 0.0, 1.0);
    vec4 p0 = texelFetch(uPlace, ivec3(cell, from), 0), p1 = texelFetch(uPlace, ivec3(cell, from + 1), 0);
    vec4 s0 = texelFetch(uSize, ivec3(cell, from), 0), s1 = texelFetch(uSize, ivec3(cell, from + 1), 0);
    vec3 h = hash3(float(id));

    // A wave crosses the shape from left to right; each block has its own delay.
    float wait = mix(h.x, clamp(p1.x / 5.6 + 0.5, 0.0, 1.0), 0.62);
    float k = clamp(t * 1.75 - wait * 0.75, 0.0, 1.0);
    float e = k * k * k * (k * (k * 6.0 - 15.0) + 10.0);
    float air = sin(3.14159265 * e);

    float g0 = step(1.5, p0.w), g1 = step(1.5, p1.w);
    vGold = mix(g0, g1, e);
    vTone = mix(p0.w - 2.0 * g0, p1.w - 2.0 * g1, e);
    vAir = air;
    vId = float(id);

    vec3 at = mix(p0.xyz, p1.xyz, e);
    float swirl = air * (0.9 + h.y * 0.7);
    at.xz = mat2(cos(swirl), sin(swirl), -sin(swirl), cos(swirl)) * at.xz;
    at += air * ((h - 0.5) * vec3(1.1, 1.5, 1.3) + vec3(0.0, 0.55, 0.0));
    at.y += vGold * uLift * (1.0 - air) * sin(uTime * 0.9 + h.x * 6.283) * 0.022 * smoothstep(0.6, 2.0, at.y);
    vHome = at;

    // Mid-flight every block is the same small cube.
    vec3 cube = vec3(0.036 + h.z * 0.012);
    vec3 size = mix(mix(s0.xyz, cube, smoothstep(0.0, 0.35, k)), s1.xyz, smoothstep(0.6, 1.0, k));
    size *= step(0.0002, size.x);

    vec3 axis = normalize(h - 0.5 + vec3(0.001));
    blockTurn = spin(axis, air * 7.0 * (h.y - 0.3)) * spin(vec3(0.0, 1.0, 0.0), mix(s0.w, s1.w, e));
    float smallest = min(size.x, min(size.y, size.z));
    float bevel = min(0.0065, smallest * 0.2);
    vSeat = position;
    blockAt = at + blockTurn * (position * (size * 0.5 - inset * bevel));
  }`;

const COLOUR = /* glsl */ `
  uniform vec4 uWave;       // direction of the light sweep, and how wide it is
  uniform float uWaveAt;
  uniform float uWavePower;
  uniform float uWaveGold;  // 1 = the sweep only touches gold blocks
  uniform float uRelief;    // 1 = light the front of each block, 0 = its top
  uniform float uPicked;
  uniform float uGlow;
  varying float vTone;
  varying float vGold;
  varying float vAir;
  varying vec3 vSeat;
  varying vec3 vHome;
  varying float vId;
  varying vec3 vPoint;
  uniform vec3 uEye;        // the camera, seen from the turning stage`;

const PAINT = /* glsl */ `
  #if MIRROR == 1
    // A reflection only exists where the eye meets it through the floor.
    vec3 ray = vPoint - uEye;
    if (length(uEye.xz - ray.xz * uEye.y / ray.y) > ${FLOOR.toFixed(2)}) discard;
  #endif
  float tip = mix(vSeat.y, vSeat.z, uRelief) * 0.5 + 0.5;
  float tone = clamp(vTone, 0.0, 1.0);
  tone = mix(tone, tone * tone * (3.0 - 2.0 * tone), uRelief);
  vec3 steel = mix(vec3(0.020, 0.040, 0.058), vec3(0.030, 0.235, 0.32), smoothstep(0.05, 0.6, tone));
  steel = mix(steel, vec3(0.70, 0.93, 0.98), smoothstep(0.52, 1.0, tone));
  vec3 gold = mix(vec3(0.58, 0.24, 0.03), vec3(1.0, 0.64, 0.24), tone);
  // Blocks stand close together, so little light reaches their feet.
  diffuseColor.rgb = mix(steel, gold, vGold) * mix(0.16, 1.0, smoothstep(0.0, 0.85, tip));`;

const LIGHT = /* glsl */ `
  float sweep = (dot(vHome, uWave.xyz) - uWaveAt) / uWave.w;
  float lit = exp(-sweep * sweep) * uWavePower * mix(1.0, vGold, uWaveGold);
  vec3 light = mix(vec3(0.04, 0.60, 0.78), vec3(1.0, 0.50, 0.1), vGold);
  float inner = 0.02 + 0.42 * tone * tone * tone + vGold * 0.10;
  totalEmissiveRadiance = light * (inner * tip * tip + vAir * 0.32) * uGlow;
  totalEmissiveRadiance += mix(light, vec3(1.0), 0.3 * (1.0 - vGold)) * lit * (0.35 + tip) * 1.5;
  if (abs(vId - uPicked) < 0.5) totalEmissiveRadiance = vec3(1.6, 2.1, 2.3);`;

export type Swarm = ReturnType<typeof buildSwarm>;

/** `fine`: chamfered blocks. On a phone a chamfer is half a pixel wide, and costs most of the triangles. */
export function buildSwarm(shapes: Shape[], fine: boolean) {
  const uniforms = {
    uPlace: { value: pack(shapes, "place") },
    uSize: { value: pack(shapes, "size") },
    uShape: { value: 0 },
    uTime: { value: 0 },
    uLift: { value: 0 },
    uWave: { value: new THREE.Vector4(0, -1, 0, 0.2) },
    uWaveAt: { value: 0 },
    uWavePower: { value: 0 },
    uWaveGold: { value: 0 },
    uRelief: { value: 0 },
    uPicked: { value: -1 },
    uGlow: { value: 1 },
    uEye: { value: new THREE.Vector3(0, 2, 20) },
  };
  const flight = FLIGHT.replace("LAST_SHAPE", String(shapes.length - 1));

  /**
   * `mirror` draws the reflection in the floor: the same blocks upside down,
   * lit as if they were the right way up, fading with depth.
   */
  const metal = (mirror: boolean) => {
    const material = new THREE.MeshStandardMaterial({ metalness: 0.86, roughness: 0.3, side: mirror ? THREE.BackSide : THREE.FrontSide });
    material.defines = { ...material.defines, MIRROR: mirror ? 1 : 0 };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${flight}`)
        .replace("#include <beginnormal_vertex>", "fly();\nvec3 objectNormal = blockTurn * normal * (MIRROR == 1 ? -1.0 : 1.0);")
        .replace("#include <begin_vertex>", "vec3 transformed = blockAt * vec3(1.0, MIRROR == 1 ? -1.0 : 1.0, 1.0);\nvPoint = transformed;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${COLOUR}`)
        .replace("#include <color_fragment>", PAINT)
        .replace("#include <emissivemap_fragment>", LIGHT)
        .replace("#include <opaque_fragment>", "outgoingLight *= mix(vec3(1.0), vec3(1.12, 0.9, 0.62), vGold); // cyan light turns gold green\noutgoingLight *= MIRROR == 1 ? 0.5 * exp(-max(vHome.y, 0.0) * 1.0) : 1.0;\n#include <opaque_fragment>");
    };
    return material;
  };

  const shadow = new THREE.MeshDepthMaterial();
  shadow.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${flight}`)
      .replace("#include <begin_vertex>", "fly();\nvec3 transformed = blockAt;");
  };

  const plain = plainCube();
  const mesh = new THREE.Mesh(fine ? chamferedCube() : plain, metal(false));
  mesh.receiveShadow = true;
  const reflection = new THREE.Mesh(plain, metal(true));
  // The plain blocks throw the shadows too, the right way up: nobody can see a chamfer in one.
  reflection.castShadow = true;
  reflection.customDepthMaterial = shadow;
  reflection.material.shadowSide = THREE.BackSide;
  mesh.frustumCulled = reflection.frustumCulled = false;

  return {
    mesh,
    reflection,
    uniforms,
    dispose() {
      for (const m of [mesh, reflection]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      shadow.dispose();
      uniforms.uPlace.value.dispose();
      uniforms.uSize.value.dispose();
    },
  };
}
