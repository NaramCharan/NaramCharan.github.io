import { scrolling } from "./scrolling";

/**
 * Getting a stage ready fills the GPU's queue. Two at once hold each other
 * up, and the page with them, so they take turns, the one nearest the screen
 * first. All of it waits for a pause in the scroll, where a held-up frame
 * can't be felt: until then the flat version of the section stands. One that
 * isn't on screen yet also stops halfway for one that is.
 */
type Stage = { canvas: HTMLCanvasElement; start: () => void };

const waiting = new Set<Stage>();
const running = new Set<Stage>();
let later: ReturnType<typeof setTimeout>;

export const gettingReady = () => running.size > 0;

const away = ({ canvas }: Pick<Stage, "canvas">) => {
  const { top, bottom } = canvas.getBoundingClientRect();
  return Math.max(0, top - window.innerHeight, -bottom);
};
const onScreen = (stage: Stage) => !away(stage);

function leave(stage: Stage) {
  waiting.delete(stage);
  if (running.delete(stage)) next();
}

function next() {
  clearTimeout(later);
  if (!waiting.size) return;
  const stage = [...waiting].sort((a, b) => away(a) - away(b))[0];
  if (!scrolling() && (onScreen(stage) ? ![...running].some(onScreen) : !running.size)) {
    waiting.delete(stage);
    running.add(stage);
    setTimeout(() => leave(stage), 8000); // one that got stuck must not hold up the others
    stage.start();
  }
  if (waiting.size) later = setTimeout(next, 100); // the page may have moved by then
}

/** Between two steps of getting ready: a stage waits here for the scroll to rest and, out of sight, for the one in view. */
export async function calm(canvas: HTMLCanvasElement) {
  const inView = () => [...waiting, ...running].some((stage) => stage.canvas !== canvas && onScreen(stage));
  while (scrolling() || (away({ canvas }) && inView())) await new Promise((resolve) => setTimeout(resolve, 60));
}

/** Calls `start` when it is this canvas's turn. Call what it returns when done, or to give up. */
export function takeTurn(canvas: HTMLCanvasElement, start: () => void) {
  const stage = { canvas, start };
  waiting.add(stage);
  next();
  return () => leave(stage);
}
