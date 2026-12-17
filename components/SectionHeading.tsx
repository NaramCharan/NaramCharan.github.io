"use client";

import { useRef } from "react";
import { stagger } from "animejs";
import { useMotion, type Motion } from "@/lib/useMotion";

const TICKS = 33;
const PITCH = 5;
const rest = (i: number) => (i % 8 === 0 ? 8 : 4);

/**
 * The ruler above each title is a small timeline: its playhead follows the
 * scroll and the ticks rise around it. On entry the title's letters rise and
 * the label decodes.
 */
function choreograph(m: Motion) {
  const { root } = m;
  const ticks = m.all<SVGLineElement>(".sh-tick");
  const head = root.querySelector(".sh-head");
  const title = root.querySelector("h2");

  m.scrub(root, { start: "top 90%", end: "top 10%", smooth: 0.4 }, (p) => {
    const at = p * (TICKS - 1);
    head?.setAttribute("transform", `translate(${(at * PITCH).toFixed(1)} 0)`);
    ticks.forEach((tick, i) => {
      const lift = Math.exp(-((i - at) ** 2) / 12) * 9;
      tick.setAttribute("y1", (20 - rest(i) - lift).toFixed(1));
    });
  });

  m.onEnter(root, () => {
    if (!title) return;
    const { chars, join } = m.split(title, { chars: true });
    m.scramble(root.querySelector<HTMLElement>("[data-label]"), { revealRate: 16 });
    m.entrance((tl) => {
      tl.add(ticks, { opacity: [0, 1], duration: 250, delay: stagger(14) }, 0)
        .add(chars, { opacity: [0, 1], y: ["0.7em", "0em"], duration: 900, delay: stagger(24) }, 120)
        .add(m.all("[data-sub]"), { opacity: [0, 1], y: [16, 0], duration: 900 }, 420);
    }, join);
  });
}

export default function SectionHeading({ index, title, subtitle }: { index: string; title: string; subtitle?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, choreograph);
  return (
    <div ref={ref} className="mb-10 sm:mb-12">
      <div className="mb-4 flex items-center gap-3">
        <span className="mono text-xs tracking-[0.2em] text-gold">{index}</span>
        <svg aria-hidden viewBox={`0 0 ${(TICKS - 1) * PITCH + 2} 20`} className="h-5 w-40 min-w-0 shrink overflow-visible">
          <g stroke="var(--color-cyan)" strokeOpacity="0.55" transform="translate(1 0)">
            {Array.from({ length: TICKS }, (_, i) => (
              <line key={i} className="sh-tick" x1={i * PITCH} x2={i * PITCH} y1={20 - rest(i)} y2="20" />
            ))}
          </g>
          <g className="sh-head">
            <line x1="1" x2="1" y1="0" y2="20" stroke="var(--color-gold)" strokeWidth="1.5" />
          </g>
        </svg>
        <span data-label className="mono text-[10px] tracking-[0.25em] text-text-dim">PORTFOLIO</span>
      </div>
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {subtitle && <p data-sub className="mt-4 max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">{subtitle}</p>}
    </div>
  );
}
