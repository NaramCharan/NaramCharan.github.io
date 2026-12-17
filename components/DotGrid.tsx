"use client";

import { useEffect, useRef } from "react";
import { animate, createTimer } from "animejs";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";

/**
 * A field of HUD dots that rings like water: a wave leaves the centre every
 * few seconds and, when `interactive`, from wherever the visitor presses.
 *
 * anime.js drives each wave's radius and strength; the dots are painted on
 * one canvas, so a thousand of them cost about as much as one element. It
 * paints only while a wave is travelling, and sends none off screen.
 *
 * Fills its parent, and listens on it, so content above stays clickable.
 */
type Wave = { x: number; y: number; r: number; power: number };

const BAND = 95; // width of a wave's crest, px
const GLOW = 130; // reach of the light under the pointer, px

export default function DotGrid({
  gap = 34,
  every = 5200,
  emit = 0,
  interactive = false,
}: {
  gap?: number;
  /** ms between waves */
  every?: number;
  /** Where idle waves start, as a fraction of the field's height from the centre. */
  emit?: number;
  interactive?: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;

    let w = 0;
    let h = 0;
    const waves = new Map<Wave, { cancel: () => unknown }>();
    const pointer = { x: -9999, y: -9999 };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const x0 = (w % gap) / 2;
      const y0 = (h % gap) / 2;
      for (let y = y0; y <= h; y += gap) {
        for (let x = x0; x <= w; x += gap) {
          let k = 0;
          let dx = 0;
          let dy = 0;
          for (const wave of waves.keys()) {
            const vx = x - wave.x;
            const vy = y - wave.y;
            const d = Math.hypot(vx, vy) || 1;
            const off = Math.abs(d - wave.r) / BAND;
            if (off >= 1) continue;
            const s = (1 - off) ** 2 * wave.power;
            k = Math.max(k, s);
            dx += (vx / d) * s * 7; // the crest pushes dots outward
            dy += (vy / d) * s * 7;
          }
          const near = Math.hypot(x - pointer.x, y - pointer.y) / GLOW;
          if (near < 1) k = Math.max(k, (1 - near) * 0.55);
          const size = 1.3 + k * 2.6;
          ctx.globalAlpha = 0.15 + k * 0.75;
          ctx.fillStyle = k > 0.25 ? "#7de7f5" : "#22d3ee";
          ctx.fillRect(x + dx - size / 2, y + dy - size / 2, size, size);
        }
      }
    };

    const resize = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    });
    resize.observe(canvas);
    if (reduced) return () => resize.disconnect();

    const painter = createTimer({ autoplay: false, onUpdate: draw });
    const send = (x: number, y: number, from: number, reach: number) => {
      const wave: Wave = { x, y, r: from, power: 1 };
      const run = animate(wave, {
        r: from + reach,
        power: { to: 0, ease: "inQuad" },
        duration: 900 + reach * 2.4,
        ease: "outSine",
        onComplete: () => {
          waves.delete(wave);
          if (waves.size) return;
          painter.pause();
          draw();
        },
      });
      waves.set(wave, run);
      painter.play();
    };

    const idle = () => {
      // The hero hides this field once the reactor takes over.
      if (getComputedStyle(canvas).visibility === "hidden") return;
      send(w / 2, h / 2, h * emit, Math.max(w, h) * 0.6);
    };
    const pulse = createTimer({ autoplay: false, duration: every, loop: true, onLoop: idle });
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return void pulse.pause();
      idle();
      pulse.play();
    });
    io.observe(canvas);

    const listeners = new AbortController();
    if (interactive) {
      const at = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top] as const;
      };
      const options = { signal: listeners.signal };
      host.addEventListener("pointerdown", (e) => send(...at(e), 0, 620), options);
      host.addEventListener(
        "pointermove",
        (e) => {
          if (e.pointerType !== "mouse") return;
          [pointer.x, pointer.y] = at(e);
          if (!waves.size) draw();
        },
        options,
      );
      host.addEventListener(
        "pointerleave",
        () => {
          pointer.x = pointer.y = -9999;
          if (!waves.size) draw();
        },
        options,
      );
    }

    return () => {
      listeners.abort();
      io.disconnect();
      resize.disconnect();
      pulse.cancel();
      painter.cancel();
      waves.forEach((run) => run.cancel());
      waves.clear();
    };
  }, [gap, every, emit, interactive, reduced]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
