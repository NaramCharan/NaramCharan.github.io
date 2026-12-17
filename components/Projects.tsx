"use client";

import { useCallback, useState } from "react";
import { animate, stagger } from "animejs";
import { projects, type Project } from "@/lib/content";
import type { Motion } from "@/lib/useMotion";
import SectionHeading from "./SectionHeading";
import ProjectHologram from "./ProjectHologram";
import ProjectEvidence from "./ProjectEvidence";
import HudPanel from "./HudPanel";

const priority = ["rsna", "walmart", "churn", "transformer", "scraper"];
const ordered = [...projects].sort((a, b) => {
  const rank = (id: string) => priority.includes(id) ? priority.indexOf(id) : priority.length;
  return rank(a.id) - rank(b.id);
});

const GRID: [number, number] = [14, 9]; // matches .hud-tiles in globals.css

/* How each preview clears. The order says something about the project. */
const CLEAR = {
  rsna: () => stagger([0, 800], { grid: GRID, axis: "y" }), // a plate scanned top to bottom
  walmart: () => stagger([0, 800], { grid: GRID, axis: "x" }), // left to right, like time
  churn: () => stagger([0, 700], { from: "random" }), // customers leaving one by one
  transformer: () => stagger([0, 700], { grid: GRID, from: "center" }), // attention spreading out
  scraper: () => stagger([0, 800]), // page by page, line by line
};

const fill = (host: HTMLElement) => {
  host.replaceChildren(...Array.from({ length: GRID[0] * GRID[1] }, () => document.createElement("i")));
  return [...host.children] as HTMLElement[];
};

/** Hovering a preview sends one ring through the grid from where you entered. */
function ringOnHover(m: Motion, host: HTMLElement) {
  const frame = host.parentElement!;
  let ring: ReturnType<typeof animate> | null = null;
  const onEnter = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || host.childElementCount) return;
    const r = frame.getBoundingClientRect();
    const cell = (v: number, size: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor((v / size) * n)));
    const from = cell(e.clientY - r.top, r.height, GRID[1]) * GRID[0] + cell(e.clientX - r.left, r.width, GRID[0]);
    host.dataset.ring = "";
    ring = animate(fill(host), {
      opacity: [0, 0.8, 0],
      scale: [0.5, 0.92, 0.7],
      duration: 620,
      delay: stagger(42, { grid: GRID, from }),
      ease: "outQuad",
      onComplete: clear,
    });
  };
  const clear = () => {
    host.replaceChildren();
    delete host.dataset.ring;
  };
  frame.addEventListener("pointerenter", onEnter);
  m.cleanup(() => {
    frame.removeEventListener("pointerenter", onEnter);
    ring?.cancel();
    clear();
  });
}

/**
 * A scan line prints the card from the top down while the outline draws
 * round it. Then each part plays as it comes on screen, so nothing on a tall
 * phone card is over before you reach it.
 */
function printCard(m: Motion) {
  const { root } = m;
  const part = (name: string) => root.querySelector<HTMLElement>(`[data-part=${name}]`);
  const scan = root.querySelector<HTMLElement>(".hud-scan");
  const trace = root.querySelector<SVGElement>(".hud-trace");
  const host = root.querySelector<HTMLElement>("[data-tiles]");
  if (!scan || !trace || !host) return;

  m.onEnter(root, () => {
    const outline = m.draw([...trace.querySelectorAll("rect")]);
    const lead = root.offsetLeft > 200 ? 140 : 0; // right-hand card follows its neighbour
    const travel = { duration: 1150, ease: "inOutCubic" };
    m.entrance((tl) => {
      tl.add(root, { clipPath: ["inset(0% 0% 100% 0%)", "inset(0% 0% 0% 0%)"], ...travel }, lead)
        .add(scan, { y: [0, root.offsetHeight + 110], ...travel }, lead)
        .add(scan, { opacity: [1, 1, 0], duration: 1150, ease: "linear" }, lead)
        .add(trace, { opacity: [1, 1, 0], duration: 2100, ease: "linear" }, lead)
        .add(outline, { draw: ["0 0", "0 1"], duration: 1500, ease: "inOutQuad" }, lead + 100)
        .add(m.all(":scope > .hud-corner"), { scale: [0, 1], duration: 600, ease: "outBack(2.2)", delay: stagger(90) }, lead + 800);
    });
  });

  m.onEnter(part("evidence"), () => {
    const cells = fill(host);
    const order = CLEAR[root.dataset.project as keyof typeof CLEAR] ?? CLEAR.scraper;
    m.entrance((tl) => {
      tl.add(cells, { backgroundColor: ["#070c16", "#1b8fa3"], duration: 260, delay: order(), ease: "outQuad" }, 450)
        .add(cells, { scale: [1, 0], opacity: [1, 0], duration: 480, delay: order(), ease: "inQuad" }, 640);
    }, () => host.replaceChildren());
  });

  const metric = part("metric");
  m.onEnter(metric, () => {
    m.count(metric!.querySelector<HTMLElement>("[data-count]"), { delay: 450, duration: 1700 });
    m.entrance((tl) => {
      tl.add(metric!, { opacity: [0, 1], x: [-18, 0] }, 450);
    });
  });

  const wins = part("wins");
  m.onEnter(wins, () => {
    m.entrance((tl) => {
      tl.add([...wins!.children], { opacity: [0, 1], x: [-22, 0], delay: stagger(110) }, 550)
        .add([...wins!.querySelectorAll("[data-bullet]")], { scale: [0, 1], duration: 700, ease: "outBack(3)", delay: stagger(110) }, 650);
    });
  });

  const chips = part("chips");
  m.onEnter(chips, () => {
    m.entrance((tl) => {
      tl.add([...chips!.children], { opacity: [0, 1], scale: [0.5, 1], duration: 500, ease: "outBack(1.8)", delay: stagger(55) }, 650);
    });
  });

  ringOnHover(m, host);
}

function Status({ p }: { p: Project }) {
  const [label, tone] = p.demo
    ? ["LIVE", "text-gold"]
    : p.wip
      ? ["IN PROGRESS", "text-gold"]
      : /learning/i.test(p.domain)
        ? ["ONGOING", "text-gold"]
        : ["COMPLETE", "text-cyan"];
  return (
    <span className={`mono inline-flex items-center gap-2 text-[10px] tracking-[0.25em] ${tone}`}>
      <span aria-hidden className="hud-led" />
      {label}
    </span>
  );
}

function ProjectCard({ p, onBrief }: { p: Project; onBrief: (p: Project) => void }) {
  return (
    <HudPanel
      as="article"
      name={p.id}
      choreograph={printCard}
      className={`project-card rounded-2xl border border-line bg-surface/70 p-5 sm:p-7 ${p.featured ? "md:col-span-2" : ""}`}
    >
      <div className={p.featured ? "grid items-start gap-7 md:grid-cols-2" : "flex h-full flex-col"}>
        <div className="flex h-full flex-col">
          {!p.featured && <div className="mb-6"><ProjectEvidence project={p} /></div>}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mono text-xs tracking-[0.15em] text-cyan">{p.code}</span>
              <span aria-hidden className="h-px w-5 bg-cyan/40" />
              <span className="mono text-[11px] uppercase tracking-[0.15em] text-text-muted">{p.domain}</span>
            </div>
            <div className="flex items-center gap-3">
              {p.featured && <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-xs text-gold">Featured project</span>}
              <Status p={p} />
            </div>
          </div>
          <h3 className="text-xl font-semibold leading-tight sm:text-2xl">{p.name}</h3>
          <div data-part="metric" className="mt-4 border-l-2 border-gold/80 pl-3">
            <p className="mono text-[10px] tracking-[0.3em] text-text-dim">PRIMARY METRIC</p>
            <p data-count className="glow-gold mt-1 text-2xl font-semibold text-gold">{p.metric}</p>
          </div>
          <p className="mt-4 text-base leading-relaxed text-text-muted">{p.description}</p>
          <ul data-part="wins" className="mt-5 space-y-2 text-sm leading-relaxed">
            {p.wins.map(win => (
              <li key={win} className="flex gap-2.5">
                <span aria-hidden data-bullet className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rotate-45 bg-cyan shadow-[0_0_6px_rgba(34,211,238,0.8)]" />
                <span>{win}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm leading-relaxed text-text-muted"><span className="font-medium text-text">Known limit:</span> {p.limit}</p>
          <ul data-part="chips" className="mt-5 flex flex-wrap gap-2" aria-label="Tech stack">
            {p.tech.map((tech) => (
              <li key={tech} className="mono rounded-md bg-cyan/5 px-2.5 py-1 text-[11px] text-cyan-bright ring-1 ring-inset ring-cyan/25">
                {tech}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex-1" aria-hidden="true" />
          <div className="mt-auto flex flex-wrap gap-3 border-t border-line pt-5">
            {p.demo && <a href={p.demo} target="_blank" rel="noopener noreferrer" aria-describedby={`${p.id}-demo-note`} className="inline-flex min-h-11 items-center rounded-md border border-gold/50 bg-gold/10 px-4 text-sm font-medium text-gold transition-shadow hover:shadow-[0_0_18px_rgba(255,178,62,0.3)]">Live Demo ↗</a>}
            <button onClick={() => onBrief(p)} className="inline-flex min-h-11 items-center rounded-md border border-cyan/40 px-4 text-sm text-cyan-bright transition-[background-color,box-shadow] hover:bg-cyan/10 hover:shadow-[0_0_18px_rgba(34,211,238,0.25)]" aria-label={`Project Details — ${p.name}`}>Project Details</button>
            <a href={p.repo} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} — view code on GitHub`} className="inline-flex min-h-11 items-center text-sm text-text-muted hover:text-cyan">View Code ↗</a>
            {/* Measured 2026-12-17: 29s to wake, 1.4s after. Remove if the container is kept warm. */}
            {p.demo && <p id={`${p.id}-demo-note`} className="w-full text-xs leading-relaxed text-text-muted">The demo sleeps when nobody is using it. The first open can take about 30 seconds.</p>}
          </div>
        </div>
        {p.featured && <ProjectEvidence project={p} />}
      </div>
    </HudPanel>
  );
}
export default function Projects() {
  const [active, setActive] = useState<Project | null>(null);
  const close = useCallback(() => setActive(null), []);
  return (
    <section id="projects" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-6 sm:py-24">
      <SectionHeading index="01" title="Selected Projects" subtitle="Medical imaging, forecasting, and the pipelines behind them. Explore the results, my contribution, and what I learned." />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">{ordered.map((p) => <ProjectCard key={p.id} p={p} onBrief={setActive} />)}</div>
      <ProjectHologram project={active} onClose={close} />
    </section>
  );
}
