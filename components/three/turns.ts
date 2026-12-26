/**
 * Getting a stage ready fills the GPU's queue. Two at once hold each other
 * up, and the page with them, so they take turns: the one nearest the screen
 * goes first.
 */
type Stage = { canvas: HTMLCanvasElement; start: () => void };

const waiting = new Set<Stage>();
let busy: Stage | undefined;

const away = ({ canvas }: Stage) => {
  const { top, bottom } = canvas.getBoundingClientRect();
  return Math.max(0, top - window.innerHeight, -bottom);
};

function leave(stage: Stage) {
  waiting.delete(stage);
  if (busy !== stage) return;
  busy = undefined;
  next();
}

function next() {
  if (busy || !waiting.size) return;
  const stage = [...waiting].sort((a, b) => away(a) - away(b))[0];
  waiting.delete(stage);
  busy = stage;
  setTimeout(() => leave(stage), 8000); // one that got stuck must not hold up the others
  stage.start();
}

/** Calls `start` when it is this canvas's turn. Call what it returns when done, or to give up. */
export function takeTurn(canvas: HTMLCanvasElement, start: () => void) {
  const stage = { canvas, start };
  waiting.add(stage);
  next();
  return () => leave(stage);
}
