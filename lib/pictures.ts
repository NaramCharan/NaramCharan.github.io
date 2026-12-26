import { animate, random, stagger } from "animejs";
import type { Motion } from "./useMotion";

/**
 * How the pictures of the 3D scenes come in on a phone. The live scenes build
 * themselves, so a picture that just stands there looks cheap beside them.
 * Each of these takes the one picture apart, plays, and leaves the picture as
 * the markup had it. No three.js: a phone moves a few copies of the picture,
 * or draws pieces of it on a plain 2D canvas.
 */

/** The picture inside `host`, if this visitor gets one: CSS hides it from everyone who sees the live scene. */
export function pictureIn(host: Element | null | undefined) {
  const img = host?.querySelector("img");
  return img?.getClientRects().length ? img : null;
}

/** Keeps the picture out of sight until it has been downloaded, decoded and prepared, then plays. `done` shows it. */
function whenLoaded<T = void>(m: Motion, img: HTMLImageElement, play: (done: () => void, ready: T) => void, prepare?: () => Promise<T>) {
  let gone = false;
  // At once, both ways: a picture with a CSS transition would fade out, finished, while its pieces fly in.
  const show = (opacity: string) => {
    img.style.transition = "none";
    img.style.opacity = opacity;
    void img.offsetWidth;
    img.style.transition = "";
  };
  const done = () => show("");
  show("0");
  img.loading = "eager";
  m.cleanup(() => {
    gone = true;
    done();
  });
  img
    .decode()
    .then(() => prepare?.() as Promise<T>)
    .then(
      (ready) => !gone && play(done, ready),
      () => done(),
    );
}

/** Copies of the picture, lying exactly on it. */
function copies(img: HTMLImageElement, styles: Partial<CSSStyleDeclaration>[]) {
  const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = img;
  const all = styles.map((style) => {
    const copy = img.cloneNode() as HTMLImageElement;
    Object.assign(copy.style, { opacity: "", transition: "none", position: "absolute", inset: "auto", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }, style);
    return copy;
  });
  img.after(...all);
  return all;
}

/** A piece of the picture and where it comes from: offset in % of the picture, turn in degrees. */
type Piece = { clip: string; x: number; y: number; turn: number };

/** The pieces fly in turning, lock into one another, and the whole lights up. */
export function lockTogether(m: Motion, img: HTMLImageElement, pieces: Piece[], delay = 0) {
  whenLoaded(m, img, (done) => {
    const parts = copies(img, pieces.map(({ clip }) => ({ clipPath: clip })));
    const [flash] = copies(img, [{ filter: "brightness(2.4)", opacity: "0" }]);
    const from = (key: "x" | "y" | "turn", unit: string) => (_: unknown, i?: number) => `${pieces[i!][key]}${unit}`;
    m.entrance(
      (tl) => {
        tl.add(
          parts,
          {
            opacity: { from: 0, to: 1, duration: 350, ease: "linear" },
            x: { from: from("x", "%"), to: "0%" },
            y: { from: from("y", "%"), to: "0%" },
            rotate: { from: from("turn", "deg"), to: "0deg" },
            scale: { from: 1.35, to: 1 },
            duration: 950,
            ease: "inOutQuart",
            delay: stagger(90),
          },
          delay,
        ).add(flash, { opacity: [0, 0.85, 0], duration: 700, ease: "outQuad" }, delay + 950 + (pieces.length - 1) * 90 - 120);
      },
      () => {
        [...parts, flash].forEach((copy) => copy.remove());
        done();
      },
    );
  });
}

/** The machine comes out of the dark unlit, then the light runs through it, down or up. */
export function ignite(m: Motion, img: HTMLImageElement, way: "down" | "up") {
  whenLoaded(m, img, (done) => {
    const hidden = way === "down" ? "inset(0% 0% 100% 0%)" : "inset(100% 0% 0% 0%)";
    const [dark, lit] = copies(img, [{ filter: "brightness(0.28) saturate(0.4)", opacity: "0" }, { clipPath: hidden }]);
    m.entrance(
      (tl) => {
        tl.add(dark, { opacity: [0, 1], scale: [1.12, 1], duration: 850 }, 0)
          .add(lit, { clipPath: [hidden, "inset(0% 0% 0% 0%)"], duration: 1150, ease: "inOutSine" }, 600)
          .add(lit, { filter: ["brightness(1.9)", "brightness(1)"], duration: 1500, ease: "inQuad" }, 600);
      },
      () => {
        dark.remove();
        lit.remove();
        done();
      },
    );
  });
}

const COLUMNS = 44;
const FLIGHT = 0.42; // of the whole, for one block
const { min, max, sin, cos, round, PI } = Math;

/** The picture's own blocks swarm out of the platform and stack up into it, as the live shapes do. */
export function swarm(m: Motion, img: HTMLImageElement) {
  // The browser decodes the file beside the page's own work. Drawing the <img>,
  // or making a bitmap of it, decodes it again on the page's own thread instead:
  // that held a slow phone up for 80 ms in mid-scroll.
  const prepare = async () => {
    // The picture is fitted into its box: this is where it really is.
    const fit = min(img.offsetWidth / img.naturalWidth, img.offsetHeight / img.naturalHeight);
    const w = img.naturalWidth * fit;
    const h = img.naturalHeight * fit;
    const sharp = min(window.devicePixelRatio, 2);
    const W = round(w * sharp);
    const H = round(h * sharp);
    const rows = round((COLUMNS * h) / w);
    const whole = await createImageBitmap(await (await fetch(img.currentSrc)).blob());
    return { w, h, W, H, rows, whole, zoom: whole.width / W };
  };
  const sheet = (width: number, height: number, reads = false) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext("2d", { willReadFrequently: reads });
  };
  whenLoaded(m, img, (done, { w, h, W, H, rows, whole, zoom }) => {
    const stage = sheet(W, H);
    const small = sheet(COLUMNS, rows, true);
    if (!stage || !small) return done();
    small.drawImage(whole, 0, 0, COLUMNS, rows);
    const seen = small.getImageData(0, 0, COLUMNS, rows).data;

    const blocks: { x: number; y: number; w: number; h: number; wait: number; side: number; reach: number }[] = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        if (seen[(row * COLUMNS + column) * 4 + 3] < 10) continue; // nothing there
        const x = round((column * W) / COLUMNS);
        const y = round((row * H) / rows);
        blocks.push({
          x,
          y,
          w: round(((column + 1) * W) / COLUMNS) - x,
          h: round(((row + 1) * H) / rows) - y,
          wait: (1 - FLIGHT) * min(1, max(0, (1 - row / rows) * 0.72 + random(0, 0.28, 3))), // from the platform up
          side: random(0, PI * 2, 3),
          reach: random(0.12, 0.42, 3),
        });
      }
    }

    const { canvas } = stage;
    Object.assign(canvas.style, {
      position: "absolute",
      left: `${img.offsetLeft + (img.offsetWidth - w) / 2}px`,
      top: `${img.offsetTop + (img.offsetHeight - h) / 2}px`,
      width: `${w}px`,
      height: `${h}px`,
      pointerEvents: "none",
    });
    img.after(canvas);
    const draw = (k: number) => {
      stage.clearRect(0, 0, W, H);
      for (const b of blocks) {
        const t = min(1, (k - b.wait) / FLIGHT);
        if (t <= 0) continue;
        const e = 1 - (1 - t) ** 3;
        // out of the platform's middle, in an arc round it, to its place
        const swing = sin(t * PI) * b.reach * W * 0.5;
        const size = 0.3 + 0.7 * e;
        const x = W * 0.5 + (b.x - W * 0.5) * e + cos(b.side + t * 3) * swing;
        const y = H * 0.76 + (b.y - H * 0.76) * e + sin(b.side + t * 3) * swing * 0.6;
        stage.globalAlpha = min(1, t * 4);
        stage.drawImage(whole, b.x * zoom, b.y * zoom, b.w * zoom, b.h * zoom, x, y, b.w * size, b.h * size);
      }
    };
    const state = { k: 0 };
    const flight = animate(state, {
      k: 1,
      duration: 1900,
      ease: "linear",
      onUpdate: () => draw(state.k),
      onComplete: () => {
        done();
        canvas.remove();
      },
    });
    m.cleanup(() => {
      flight.cancel();
      canvas.remove();
    });
  }, prepare);
}
