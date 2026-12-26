import * as THREE from "three";
import type { RootState } from "@react-three/fiber";
import { calm } from "../three/turns";
import type { Show } from "./show";

/** Resolves once the GPU has done all it was given, without holding up the page. */
function idle(gl: THREE.WebGLRenderer) {
  const context = gl.getContext() as WebGL2RenderingContext;
  const sync = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  context.flush();
  return new Promise<void>((resolve) => {
    const poll = () => {
      if (sync && context.getSyncParameter(sync, context.SYNC_STATUS) === context.UNSIGNALED) setTimeout(poll, 4);
      else resolve();
    };
    setTimeout(poll);
  });
}

/**
 * The GPU finishes a compiled shader only when it first draws with it, up to
 * 100ms each on a first visit. All in one frame that froze the page for a
 * second. So before anything is shown, whole frames are drawn with the parts
 * of one shader at a time, waiting for the GPU in between. Needs
 * `frameloop="never"`; resolves to false if `live` turned false on the way.
 * Warm does this for the other stages; this one also has a mirror, and parts
 * to join first.
 */
export async function firstDraws({ gl, scene, advance }: RootState, show: Show, live: () => boolean) {
  await idle(gl);
  // First without the scene: the parts are put in place and joined, and the effects draw.
  scene.visible = false;
  while (!show.built) {
    if (!live()) return false;
    advance(0, false);
    await idle(gl);
  }
  scene.visible = true;

  const kinds = new Map<string, THREE.Object3D[]>();
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
    const { currentProgram } = gl.properties.get(o.material) as { currentProgram?: { id: number } };
    const kind = `${currentProgram?.id} ${o.material.blending} ${Object.keys(o.geometry.attributes)}`;
    kinds.set(kind, [...(kinds.get(kind) ?? []), o]);
  });
  const parts = [...kinds.values()].flat();
  parts.forEach((o) => (o.visible = false));
  for (const kind of kinds.values()) {
    await calm(gl.domElement);
    if (!live()) return false;
    kind.forEach((o) => (o.visible = true));
    // Two frames: the mirror and the shadows take turns.
    for (let i = 0; i < 2; i++) {
      advance(0, false);
      await idle(gl);
    }
    kind.forEach((o) => (o.visible = false));
  }
  parts.forEach((o) => (o.visible = true));
  return live();
}
