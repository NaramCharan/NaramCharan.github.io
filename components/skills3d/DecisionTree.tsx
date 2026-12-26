/* eslint-disable react-hooks/immutability -- R3F useFrame updates owned Three.js objects outside React. */
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CYAN, glow, GOLD, grain, lerp, lock, rod, scrap, screw, strike, TAU, turnedFace, weld, win, type Metals } from "./kit";
import { LIT, type Slot } from "./slot";

/**
 * Machine Learning: one tree of a gradient-boosted model. Polished node
 * housings joined by glass gas tubes; a decision runs from the root down one
 * path and ends in a gold leaf.
 */

type Node = { at: THREE.Vector3; r: number; parent: number };
const node = (x: number, y: number, z: number, r: number, parent: number): Node => ({ at: new THREE.Vector3(x, y, z), r, parent });
const NODES = [
  node(0, 0.78, 0, 0.35, -1),
  node(-0.55, 0.02, 0.1, 0.275, 0),
  node(0.55, 0.02, -0.1, 0.275, 0),
  node(-0.86, -0.78, 0, 0.215, 1),
  node(-0.29, -0.78, 0, 0.215, 1),
  node(0.29, -0.78, 0, 0.215, 2),
  node(0.86, -0.78, 0, 0.215, 2),
];
/** The path this sample takes. */
const PATH = [0, 2, 5];
const LEAF = 5;

function build() {
  const housing = turnedFace([
    [0.0001, -0.42], [0.8, -0.42], [0.92, -0.34], [1, -0.24], [1, 0.12], [0.93, 0.22], [0.78, 0.22],
    [0.72, 0.16], [0.72, 0.08], [0.6, 0.04], [0.55, -0.04], [0.44, -0.12], [0.0001, -0.12],
  ]);
  const branches = NODES.slice(1).map((n) => {
    const from = NODES[n.parent];
    const dir = n.at.clone().sub(from.at).normalize();
    const a = from.at.clone().addScaledVector(dir, from.r * 0.86);
    const b = n.at.clone().addScaledVector(dir, -n.r * 0.86);
    const sleeve = (at: THREE.Vector3, way: number) =>
      grain(rod(at, at.clone().addScaledVector(dir, 0.085 * way), 0.07, 24).toNonIndexed(), dir);
    const cap = (at: THREE.Vector3, way: number) => {
      const lip = at.clone().addScaledVector(dir, 0.085 * way);
      return grain(rod(lip, lip.clone().addScaledVector(dir, 0.022 * way), 0.058, 24).toNonIndexed(), dir);
    };
    return {
      tube: rod(a, b, 0.038),
      glass: rod(a, b, 0.055),
      ferrules: weld(sleeve(a, 1), sleeve(b, -1), cap(a, 1), cap(b, -1)),
    };
  });
  const bolt = screw(0.055, 0.06);
  return {
    housing,
    ring: new THREE.TorusGeometry(0.66, 0.05, 8, 44),
    bulb: new THREE.SphereGeometry(0.27, 20, 14),
    lens: new THREE.SphereGeometry(0.62, 32, 10, 0, TAU, 0, Math.PI * 0.34).rotateX(Math.PI / 2).translate(0, 0, -0.24),
    screws: weld(
      ...Array.from({ length: 6 }, (_, i) => bolt.clone().translate(0.855, 0, 0.23).rotateZ(((i + 0.5) / 6) * TAU)),
    ),
    branches,
  };
}

export default function DecisionTree({ slot, metals }: { slot: Slot; metals: Metals }) {
  const geo = useMemo(() => build(), []);
  const mat = useMemo(
    () => ({
      nodes: NODES.map((_, i) => (i === LEAF ? glow(GOLD, "#ffe08a") : glow(CYAN))),
      tubes: NODES.slice(1).map(() => glow(CYAN)),
    }),
    [],
  );
  useEffect(() => () => scrap({ geo, mat }), [geo, mat]);
  const nodes = useRef<THREE.Group>(null);
  const branches = useRef<THREE.Group>(null);

  useFrame(() => {
    const { age, time, hover } = slot;
    const bright = 1 + hover * 0.35;
    // One decision: root 0, first split 1, leaf 2, then a rest.
    const beat = (time * 0.62) % 3.6;

    nodes.current?.children.forEach((g, i) => {
      const n = NODES[i];
      const level = n.r > 0.3 ? 0 : n.r > 0.25 ? 1 : 2;
      const k = lock(win(age, 0.08 + level * 0.18 + i * 0.03, 0.55 + level * 0.18 + i * 0.03));
      g.position.set(lerp(n.at.x * 1.2, n.at.x, k), lerp(n.at.y + (level ? -0.2 : 0.25), n.at.y, k), lerp(n.at.z + 0.9, n.at.z, k));
      g.rotation.z = lerp(level % 2 ? -2.4 : 2.4, 0, k);
      g.scale.setScalar(Math.max(0.001, n.r * lerp(0.3, 1, win(k, 0, 0.6))));
      const step = PATH.indexOf(i);
      const hit = step < 0 ? 0 : Math.exp(-((beat - step) ** 2) * 7);
      const held = i === LEAF ? 0.85 : step < 0 ? 0.16 : 0.55;
      mat.nodes[i].uniforms.uPower.value = strike(age, LIT + level * 0.16) * bright * (held + hit * 0.8);
    });
    branches.current?.children.forEach((g, i) => {
      const step = PATH.indexOf(i + 1);
      const k = win(age, 0.8 + i * 0.03, 1.05 + i * 0.03);
      g.visible = k > 0;
      const tube = mat.tubes[i].uniforms;
      tube.uPower.value = strike(age, LIT + 0.1 + step * 0.1) * bright * (step < 0 ? 0.13 : 0.5);
      // uv.y runs from parent to child, so the pulse falls down the tube.
      tube.uHead.value = step < 0 ? -1 : win(beat, step - 1, step) * 1.6 - 0.3;
    });
    slot.cyan.at.set(0.25, 0.45, 0.6);
    slot.cyan.power = strike(age, LIT) * bright * 1.1;
    slot.gold.at.set(NODES[LEAF].at.x, NODES[LEAF].at.y, 0.3);
    slot.gold.power = mat.nodes[LEAF].uniforms.uPower.value * 0.5;
  });

  return (
    <group rotation={[0.1, -0.2, 0]}>
      <group ref={nodes}>
        {NODES.map((n, i) => (
          <group key={i}>
            <mesh geometry={geo.housing} material={n.r > 0.3 ? metals.casing : metals.steel} castShadow receiveShadow />
            <mesh geometry={geo.screws} material={i === LEAF ? metals.gold : metals.polished} />
            <mesh geometry={geo.ring} material={mat.nodes[i]} position-z={0.05} />
            <mesh geometry={geo.bulb} material={mat.nodes[i]} />
            <mesh geometry={geo.lens} material={metals.glass} renderOrder={2} />
          </group>
        ))}
      </group>
      <group ref={branches}>
        {geo.branches.map((b, i) => (
          <group key={i}>
            <mesh geometry={b.tube} material={mat.tubes[i]} />
            <mesh geometry={b.glass} material={metals.glass} renderOrder={2} />
            <mesh geometry={b.ferrules} material={metals.polished} castShadow receiveShadow />
          </group>
        ))}
      </group>
    </group>
  );
}
