"use client";

import { useEffect, useRef } from "react";
import { animate, createTimer } from "animejs";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";

/**
 * A field of HUD dots that rings like water: a wave leaves the centre every
 * few seconds and, when `interactive`, from wherever the visitor presses.
 *
 * anime.js drives each wave's radius and strength; the dots are painted on
 * one canvas. It paints only while a wave is travelling, only the dots the
 * wave touches, and nothing off screen.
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
  fade,
}: {
  gap?: number;
  /** ms between waves */
  every?: number;
  /** Where idle waves start, as a fraction of the field's height from the centre. */
  emit?: number;
  interactive?: boolean;
  /**
   * Fractions of the field's height: the dots appear from the top down to the
   * first, stay until the second and are gone at the third, where the canvas
   * ends too. A CSS mask would cost a full-width pass every frame. Define it
   * outside the component.
   */
  fade?: readonly [number, number, number];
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
    let lit: boolean[] = []; // dots that were not at rest when last painted
    const waves = new Map<Wave, { cancel: () => unknown }>();
    const pointer = { x: -9999, y: -9999 };
    const shown = (y: number) => {
      if (!fade) return 1;
      const at = y / h;
      return Math.max(0, Math.min(1, at / fade[0], (fade[2] - at) / (fade[2] - fade[1])));
    };

    const draw = (all?: unknown) => {
      const fresh = all === true;
      if (fresh) ctx.clearRect(0, 0, w, h);
      const x0 = (w % gap) / 2;
      const y0 = (h % gap) / 2;
      const bottom = h * (fade?.[2] ?? 1);
      let i = -1;
      for (let y = y0; y <= bottom; y += gap) {
        const visible = shown(y);
        for (let x = x0; x <= w; x += gap) {
          i++;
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
          const on = k > 0.003;
          if (!fresh) {
            if (!on && !lit[i]) continue;
            ctx.clearRect(x - gap / 2, y - gap / 2, gap, gap);
          }
          lit[i] = on;
          const alpha = (0.15 + k * 0.75) * visible;
          if (alpha < 0.004) continue;
          const size = 1.3 + k * 2.6;
          const reach = gap / 2 - 3; // several waves at once must not push a dot into the next one's square
          const px = x + Math.max(-reach, Math.min(reach, dx));
          const py = y + Math.max(-reach, Math.min(reach, dy));
          ctx.globalAlpha = alpha;
          ctx.fillStyle = k > 0.25 ? "#7de7f5" : "#22d3ee";
          ctx.fillRect(px - size / 2, py - size / 2, size, size);
        }
      }
    };

    const resize = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = host.clientWidth;
      h = host.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lit = [];
      draw(true);
    });
    resize.observe(canvas);
    if (reduced) return () => resize.disconnect();

    // The hero hides this field once the reactor takes over.
    const hidden = () => host.style.visibility === "hidden";
    const settle = () => {
      waves.forEach((run) => run.cancel());
      waves.clear();
      painter.pause();
      draw();
    };
    // Thirty a second is plenty: a dot takes ten of them to light up, and moves about a pixel in each.
    const painter = createTimer({ autoplay: false, frameRate: 30, onUpdate: () => (hidden() ? settle() : draw()) });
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
      if (!hidden()) send(w / 2, h / 2, h * emit, Math.max(w, h) * 0.6);
    };
    const pulse = createTimer({ autoplay: false, duration: every, loop: true, onLoop: idle });
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) {
        pulse.pause();
        settle();
        return;
      }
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
  }, [gap, every, emit, interactive, fade, reduced]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-full w-full"
      style={fade && { height: `${fade[2] * 100}%` }}
    />
  );
}
