import type { WebGLRenderer } from "three";

/**
 * Safari, and with it every browser on an iPhone, answers any question about
 * the GPU by stopping the page until the GPU has caught up. Asking whether it
 * was done, to not hold up the page, held it up for 60 to 100ms each time.
 */
const ASKING_BLOCKS = typeof window !== "undefined" && "GestureEvent" in window;

/** Resolves once the GPU has done all it was given, without holding up the page. */
export function idle(gl: WebGLRenderer) {
  const context = gl.getContext() as WebGL2RenderingContext;
  if (ASKING_BLOCKS) {
    context.flush();
    return new Promise<void>((resolve) => setTimeout(resolve, 50)); // three frames: time to catch up, unasked
  }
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
