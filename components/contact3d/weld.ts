import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Joins the parts of a finished group that share a material into one mesh.
 * The picture is the same, but the renderer pays per mesh, and the reactor
 * has 80 of them, drawn again for the mirror and the shadows. The group may
 * still move as a whole. Gives one mesh at a time, for the caller to pause in
 * between and to dispose of later.
 */
export function* weld(group: THREE.Object3D) {
  const batches = new Map<string, THREE.Mesh[]>();
  group.updateWorldMatrix(true, true);
  group.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, ...Object.keys(o.geometry.attributes).sort()].join();
    batches.set(key, [...(batches.get(key) ?? []), o]);
  });
  const home = group.matrixWorld.clone().invert();
  const inside = new Map([...batches.values()].flat().map((part) => [part, home.clone().multiply(part.matrixWorld)]));
  for (const parts of batches.values()) {
    if (parts.length < 2) continue;
    const geometry = mergeGeometries(
      parts.map((part) => {
        const g: THREE.BufferGeometry = part.geometry.clone().applyMatrix4(inside.get(part)!);
        return g.index ? g : g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      }),
    )!;
    const whole = new THREE.Mesh(geometry, parts[0].material);
    const { castShadow, receiveShadow, renderOrder } = parts[0];
    Object.assign(whole, { castShadow, receiveShadow, renderOrder });
    // Beside the group, because the reactor counts the group's children; the shared matrix keeps them together.
    whole.matrixAutoUpdate = false;
    whole.matrix = group.matrix;
    group.parent!.add(whole);
    parts.forEach((part) => (part.visible = false));
    yield whole;
  }
}
