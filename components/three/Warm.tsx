/* eslint-disable react-hooks/immutability -- compiles by swapping state on the renderer and meshes, outside React rendering. */
"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { Effect, KawaseBlurPass, Pass, ToneMappingEffect, type EffectComposer } from "postprocessing";
import * as THREE from "three";
import { calm, takeTurn } from "./turns";

/** Parts of three's PMREMGenerator that have no public way to compile early. */
type Prefilter = THREE.PMREMGenerator & {
  _setSize?: (size: number) => void;
  _allocateTargets?: () => THREE.WebGLRenderTarget;
  _compileMaterial?: (material: THREE.Material) => void;
  _ggxMaterial?: THREE.Material;
};

const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

/** Every material inside the post-processing passes, and whether it draws to the screen. */
function passMaterials(composer: EffectComposer) {
  const found = new Map<THREE.Material, boolean>();
  const seen = new Set<unknown>();
  const look = (value: unknown, screen: boolean, depth: number) => {
    if (!value || typeof value !== "object" || seen.has(value) || depth > 5) return;
    seen.add(value);
    // Only run for adaptive exposure and blur without mipmaps, which no stage here uses.
    if (value instanceof ToneMappingEffect || value instanceof KawaseBlurPass) return;
    if (value instanceof THREE.Material) found.set(value, screen);
    else if (value instanceof THREE.Mesh) look(value.material, screen, depth);
    else if (Array.isArray(value)) value.forEach((v) => look(v, false, depth + 1));
    else if (value instanceof Pass || value instanceof Effect) for (const v of Object.values(value)) look(v, screen && v instanceof THREE.Mesh, depth + 1);
  };
  composer.passes.forEach((pass) => look(pass, pass.renderToScreen, 0));
  return found;
}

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
 * Reads what three.js needs to know of each shader. Left to the first draw, in
 * the middle of a frame, it waits for everything the GPU was given so far.
 */
async function introduce(gl: THREE.WebGLRenderer, live: () => boolean) {
  let since = -Infinity;
  for (const program of [...(gl.info.programs ?? [])]) {
    if (performance.now() - since > 8) {
      await idle(gl);
      await calm(gl.domElement);
      if (!live()) return;
      since = performance.now();
    }
    (program as unknown as { getUniforms: () => void }).getUniforms();
  }
}

/**
 * The GPU finishes a compiled shader only when it first draws with it, up to
 * 100ms each on a first visit. All in one frame that froze the page for over a
 * second, so the parts are drawn one kind at a time, unseen, waiting for the
 * GPU in between. Parts that start hidden or off screen are drawn too.
 */
async function firstDraws(gl: THREE.WebGLRenderer, scene: THREE.Scene, render: () => void, live: () => boolean) {
  const kinds = new Map<string, THREE.Object3D[]>();
  const undo: (() => void)[] = [];
  scene.traverse((o) => {
    if (!o.visible) {
      o.visible = true;
      undo.push(() => (o.visible = false));
    }
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
    const { layers, frustumCulled } = o;
    const { mask } = layers;
    undo.push(() => {
      layers.mask = mask;
      o.frustumCulled = frustumCulled;
    });
    o.frustumCulled = false;
    layers.mask = 0; // hides this part alone; `visible` would take its children along
    const kind = `${[o.material].flat().map((m) => m.uuid)}${Object.keys(o.geometry.attributes)}${o.castShadow}`;
    kinds.set(kind, [...(kinds.get(kind) ?? []), o]);
  });
  // First the empty stage, for the passes themselves.
  for (const kind of [[], ...kinds.values()]) {
    kind.forEach((o) => o.layers.enableAll());
    render();
    kind.forEach((o) => o.layers.disableAll());
    await idle(gl);
    await calm(gl.domElement);
    if (!live()) break;
  }
  undo.forEach((u) => u());
}

/**
 * Compiles every shader of a canvas in the background before its first frame.
 * three.js otherwise compiles each one the moment it is first drawn and stops
 * the whole page to wait for it: on a first visit that froze the page for up
 * to two seconds a section. Then draws each kind of part once, unseen. Keep `frameloop="never"` until `onWarm`.
 *
 * Put it last in the canvas. The `<Environment>` goes inside, because it
 * draws as soon as it mounts.
 */
export default function Warm({
  composer,
  onWarm,
  draw = true,
  children,
}: {
  composer?: RefObject<EffectComposer | null>;
  /** Off for a stage that sees to its own first draws. */
  draw?: boolean;
  /** The next stage's turn comes when this is done. */
  onWarm: () => unknown;
  children?: ReactNode;
}) {
  const { gl, scene, camera, size, viewport } = useThree();
  const [studio, setStudio] = useState(false);
  const done = useRef(onWarm);
  useEffect(() => void (done.current = onWarm));

  const [turn, setTurn] = useState(false);
  const leave = useRef(() => {});
  useEffect(() => {
    leave.current = takeTurn(gl.domElement, () => setTurn(true));
    return () => leave.current();
  }, [gl]);

  // The composer follows the canvas's size but not its sharpness, so a lower dpr would save nothing.
  useEffect(() => {
    if (!composer?.current) return;
    composer.current.inputBuffer.resolveDepthBuffer = false; // nothing reads it
    composer.current.setSize(size.width, size.height);
  }, [composer, size, viewport.dpr]);

  useEffect(() => {
    if (!turn) return;
    let live = true;
    const junk: { dispose: () => void }[] = [];
    const ready = () =>
      new Promise<void>((resolve) => {
        const poll = () => {
          if (!live) return;
          const programs = (gl.info.programs ?? []) as unknown as { isReady?: () => boolean }[];
          if (programs.every((p) => p.isReady?.() ?? true)) resolve();
          else setTimeout(poll, 12);
        };
        poll();
      });
    // Whether a shader draws into a float target or onto the screen is part of its identity.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const plane = new THREE.PlaneGeometry();
    const bare = plane.clone().deleteAttribute("normal"); // like the triangle the passes draw
    junk.push(target, plane, bare);
    /** `lit`: with the scene's lights, whose number is part of a shader's identity too. */
    const compile = (object: THREE.Object3D, into: THREE.WebGLRenderTarget | null, lit = false) => {
      gl.setRenderTarget(into);
      gl.compile(object, camera, lit ? scene : null);
      gl.setRenderTarget(null);
    };

    // The error check waits for each shader; in development it is worth it.
    gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";

    if (!studio) {
      // What the environment needs: its light panels, and the filter that blurs it for reflections.
      const panel = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
      junk.push(panel);
      compile(new THREE.Mesh(plane, panel), target);
      const filter: Prefilter = new THREE.PMREMGenerator(gl);
      gl.setRenderTarget(target);
      filter.compileCubemapShader();
      gl.setRenderTarget(null);
      junk.push(filter);
      ready()
        .then(() => introduce(gl, () => live))
        .then(() => live && setStudio(true));
    } else {
      const image = (scene.environment?.image ?? []) as { width?: number }[];
      const filter: Prefilter = new THREE.PMREMGenerator(gl);
      if (image[0]?.width && filter._setSize && filter._allocateTargets && filter._compileMaterial) {
        filter._setSize(image[0].width);
        junk.push(filter._allocateTargets());
        gl.setRenderTarget(target);
        if (filter._ggxMaterial) filter._compileMaterial(filter._ggxMaterial);
        gl.setRenderTarget(null);
      }
      junk.push(filter);
      ready()
        .then(() => {
          compile(scene, composer ? target : null, true);
          const shapes = new Set<string>();
          scene.traverse((o) => {
            if (!(o instanceof THREE.Mesh) || !o.castShadow || Array.isArray(o.material)) return;
            const material = o.material as THREE.Material;
            const side = material.shadowSide ?? SHADOW_SIDE[material.side];
            const shape = `${side}${o.customDepthMaterial?.uuid}${o instanceof THREE.InstancedMesh}`;
            if (shapes.has(shape)) return;
            shapes.add(shape);
            const depth = o.customDepthMaterial ?? new THREE.MeshDepthMaterial();
            depth.side = side;
            if (!o.customDepthMaterial) junk.push(depth);
            o.material = depth;
            compile(o, target, true);
            o.material = material;
          });
          if (composer?.current)
            passMaterials(composer.current).forEach((screen, material) => compile(new THREE.Mesh(bare, material), screen ? null : target));
          return ready();
        })
        .then(() => introduce(gl, () => live))
        .then(() => (live && draw ? firstDraws(gl, scene, () => (composer?.current ? composer.current.render(0) : gl.render(scene, camera)), () => live) : undefined))
        .then(() => live && done.current())
        .then(() => live && leave.current());
    }
    return () => {
      live = false;
      junk.forEach((j) => j.dispose());
    };
  }, [gl, scene, camera, composer, draw, turn, studio]);

  return studio ? children : null;
}
