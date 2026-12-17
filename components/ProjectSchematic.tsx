"use client";

import { useRef } from "react";
import { createTimeline } from "animejs";
import type { Project } from "@/lib/content";
import { useMotion, type Motion } from "@/lib/useMotion";

/** A packet runs down the pipeline and lights each stage as it arrives. */
function runPipeline(m: Motion) {
  const packet = m.root.querySelector<HTMLElement>("[data-packet]");
  const stages = m.all("li");
  if (!packet) return;
  m.whileVisible(m.root, () => {
    const tl = createTimeline({ loop: true, loopDelay: 1100, defaults: { ease: "inOutQuad" } });
    const y = stages.map((s) => s.offsetTop + s.offsetHeight / 2 - 4);
    tl.add(packet, { opacity: [0, 1], y: [y[0], y[0]], duration: 250 }, 1400);
    stages.forEach((stage, i) => {
      const at = 1500 + i * 620;
      if (i) tl.add(packet, { y: [y[i - 1], y[i]], duration: 420 }, at - 420);
      tl.add(
        stage,
        {
          backgroundColor: ["rgba(34,211,238,0)", "rgba(34,211,238,0.16)", "rgba(34,211,238,0)"],
          x: [0, 5, 0],
          duration: 1100,
          ease: "outQuad",
        },
        at,
      );
    });
    tl.add(packet, { opacity: 0, duration: 400 }, "+=0");
    return [tl];
  });
}

/** Source-backed architecture; never presented as a screenshot or model output. */
export default function ProjectSchematic({ project }: { project: Project }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, runPipeline);
  const transformer = project.id === "transformer";
  const stages = transformer ? ["Character input", "Embedding + position", "4 decoder blocks", "Next-character logits"] : ["Book pages", "Extract + validate", "SQLite records", "CSV export"];
  return (
    <div className="w-full px-2">
      <p className="mb-4 text-sm font-medium text-text">{transformer ? "Decoder-only Transformer" : "Book-data pipeline"}</p>
      <div ref={ref} className="relative">
        <ol className="space-y-2 text-xs sm:text-sm">
          {stages.map((stage, index) => <li key={stage} className="flex items-center gap-3 border-l-2 border-cyan/40 py-1 pl-3"><span className="mono text-xs text-gold">0{index + 1}</span><span>{stage}</span></li>)}
        </ol>
        <span aria-hidden data-packet className="absolute -left-[3px] top-0 h-2 w-2 rounded-full bg-gold opacity-0 shadow-[0_0_10px_2px_rgba(255,178,62,0.8)]" />
      </div>
      <p className="mt-4 text-xs leading-relaxed text-text-dim">{transformer ? "4 attention heads · 64-dim embeddings · 32-character context" : "Title · price · rating · availability · description · URL"}</p>
    </div>
  );
}
