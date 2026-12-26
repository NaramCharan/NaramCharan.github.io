"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { stagger } from "animejs";
import { demoWait, projects, type Project } from "@/lib/content";
import { pictureIn, swarm } from "@/lib/pictures";
import { useMotion, type Motion } from "@/lib/useMotion";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import SectionHeading from "./SectionHeading";
import ProjectHologram from "./ProjectHologram";
import HudPanel from "./HudPanel";
import { useStage } from "./three/useStage";
import { useStills } from "./three/useStills";
import Still from "./Still";

const HoloStage = dynamic(() => import("./holo/HoloStage").catch(() => ({ default: StageMissing })), { ssr: false });

/** The stage's code didn't arrive: do without, as if there were no GPU. */
function StageMissing({ onFail }: { onFail: () => void }) {
  useEffect(onFail, [onFail]);
  return null;
}

const priority = ["rsna", "walmart", "churn", "transformer", "scraper"];
const ordered = [...projects].sort((a, b) => {
  const rank = (id: string) => priority.includes(id) ? priority.indexOf(id) : priority.length;
  return rank(a.id) - rank(b.id);
});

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
  if (!scan || !trace) return;

  m.onEnter(root, () => {
    const outline = m.draw([...trace.querySelectorAll("rect")]);
    const travel = { duration: 1150, ease: "inOutCubic" };
    m.entrance((tl) => {
      tl.add(root, { clipPath: ["inset(0% 0% 100% 0%)", "inset(0% 0% 0% 0%)"], ...travel }, 0)
        .add(scan, { y: [0, root.offsetHeight + 110], ...travel }, 0)
        .add(scan, { opacity: [1, 1, 0], duration: 1150, ease: "linear" }, 0)
        .add(trace, { opacity: [1, 1, 0], duration: 2100, ease: "linear" }, 0)
        .add(outline, { draw: ["0 0", "0 1"], duration: 1500, ease: "inOutQuad" }, 100)
        .add(m.all(":scope > .hud-corner"), { scale: [0, 1], duration: 600, ease: "outBack(2.2)", delay: stagger(90) }, 800);
    });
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

/** The published result or app capture behind the card; full size in Project Details. */
function Proof({ p, onOpen }: { p: Project; onOpen: () => void }) {
  if (!p.evidence) return null;
  const { src, width, height, caption, source } = p.evidence;
  return (
    <div className="mt-5 flex items-center gap-4 rounded-lg border border-line bg-bg-2/80 p-2.5">
      <button onClick={onOpen} aria-label={`Open the evidence for ${p.name}`} className="group relative h-[72px] w-[112px] shrink-0 overflow-hidden rounded-md border border-line">
        <Image src={src} alt="" width={width} height={height} sizes="112px" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
      </button>
      <p className="min-w-0 text-xs leading-relaxed text-text-muted">
        {caption}{" "}
        <a href={source} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-cyan-bright underline decoration-dotted underline-offset-4">View source ↗</a>
      </p>
    </div>
  );
}

function ProjectCard({ p, onBrief }: { p: Project; onBrief: (p: Project) => void }) {
  return (
    <HudPanel
      as="article"
      name={p.id}
      choreograph={printCard}
      className="rounded-2xl border border-line bg-surface/95 p-5 sm:p-7 lg:bg-surface/80"
    >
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
      <Proof p={p} onOpen={() => onBrief(p)} />
      <ul data-part="chips" className="mt-5 flex flex-wrap gap-2" aria-label="Tech stack">
        {p.tech.map((tech) => (
          <li key={tech} className="mono rounded-md bg-cyan/5 px-2.5 py-1 text-[11px] text-cyan-bright ring-1 ring-inset ring-cyan/25">
            {tech}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
        {p.demo && <a href={p.demo} target="_blank" rel="noopener noreferrer" aria-describedby={`${p.id}-demo-note`} className="inline-flex min-h-11 items-center rounded-md border border-gold/50 bg-gold/10 px-4 text-sm font-medium text-gold transition-shadow hover:shadow-[0_0_18px_rgba(255,178,62,0.3)]">Live Demo ↗</a>}
        <button onClick={() => onBrief(p)} className="inline-flex min-h-11 items-center rounded-md border border-cyan/40 px-4 text-sm text-cyan-bright transition-[background-color,box-shadow] hover:bg-cyan/10 hover:shadow-[0_0_18px_rgba(34,211,238,0.25)]" aria-label={`Project Details — ${p.name}`}>Project Details</button>
        <a href={p.repo} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} — view code on GitHub`} className="inline-flex min-h-11 items-center text-sm text-text-muted hover:text-cyan">View Code ↗</a>
        {p.demo && <p id={`${p.id}-demo-note`} className="w-full text-xs leading-relaxed text-text-muted">The demo sleeps when nobody is using it. {demoWait}</p>}
      </div>
    </HudPanel>
  );
}

/** Under the first two shapes. The X-ray has no readouts: a single point of it says nothing. */
const HINTS = ["Drag to turn it.", "Drag to turn it, or pick out a single block."];

/** On a phone the shape is a picture, built from its own blocks as it comes up. */
function buildPicture(m: Motion) {
  const photo = pictureIn(m.root);
  if (photo) m.onEnter(m.root, () => swarm(m, photo), 0.35);
}

/** On a phone: a picture until its button is pressed, then the 3D shape, once it is ready. */
type Shown = "picture" | "loading" | "live";

/**
 * One project: its card, and the slot its 3D shape stands in. The slot holds a
 * picture of the shape for phones and for reduced motion. Where the shape will
 * build itself the slot only shows the platform powering up (`awaiting`).
 */
function ProjectRow({
  p,
  hint,
  shown,
  picture,
  awaiting,
  onAsk,
  onBrief,
}: {
  p: Project;
  hint?: string;
  shown: Shown;
  picture: boolean;
  awaiting: boolean;
  onAsk?: () => void;
  onBrief: (p: Project) => void;
}) {
  const slot = useRef<HTMLDivElement>(null);
  useMotion(slot, buildPicture);
  return (
    <div className="holo-row flex flex-col pb-14 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:pb-0">
      <figure className="holo-figure relative order-first lg:order-last lg:pt-[calc(100dvh-15.5rem)]">
        <div ref={slot} aria-hidden data-holo={p.id} data-shown={shown} className="holo-slot relative h-(--slot-height) lg:absolute lg:inset-0 lg:h-auto">
          {picture && <Still name={`project-${p.id}`} className="holo-still" />}
          {awaiting && <div className="holo-wait"><span /></div>}
        </div>
        {/* On wide screens the caption waits at the foot of the screen while its project passes. */}
        <figcaption data-holo-caption className="pointer-events-none select-none pb-6 pt-1 lg:sticky lg:top-[calc(100dvh-7.75rem)] lg:pb-4 lg:pl-6 lg:pt-0">
          <p className="font-[family-name:var(--font-display)] text-lg font-semibold text-text">{p.stage.title}</p>
          <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-text-muted">{p.stage.text}</p>
          {hint && <p className="holo-hint mt-1.5 text-xs text-cyan-bright stills:hidden">{hint}</p>}
          {onAsk && (
            <button
              onClick={onAsk}
              disabled={shown !== "picture"}
              aria-label={shown === "picture" ? `Turn it in 3D: ${p.stage.title}` : undefined}
              className="pointer-events-auto mt-3 hidden min-h-11 items-center rounded-md border border-cyan/40 px-4 text-sm text-cyan-bright disabled:border-transparent disabled:px-0 disabled:text-text-muted stills:inline-flex"
            >
              {shown === "picture" ? "Turn it in 3D" : shown === "loading" ? "Building the 3D shape…" : (hint ?? HINTS[1])}
            </button>
          )}
        </figcaption>
      </figure>
      <div className="lg:pb-[26vh]">
        <ProjectCard p={p} onBrief={onBrief} />
      </div>
    </div>
  );
}

export default function Projects() {
  const [active, setActive] = useState<Project | null>(null);
  const close = useCallback(() => setActive(null), []);
  const track = useRef<HTMLElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const stills = useStills();
  const [pressed, setPressed] = useState<number | null>(null);
  const asked = stills ? pressed : null; // on a phone: the one shape that is live
  const [live, setLive] = useState(false);
  const [covered, setCovered] = useState(false);
  const { mounted, visible, unsupported, coming } = useStage(track, asked !== null);
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => setFailed(true), []);
  const onLive = useCallback(() => {
    setLive(true);
    setTimeout(() => setCovered(true), 700); // what stood in the slots has faded out
  }, []);
  const broken = unsupported || failed;
  const flat = broken && asked === null; // cards only: they say everything without the stage. A phone keeps its pictures.
  const shown = (i: number): Shown => (asked !== i || broken ? "picture" : live ? "live" : "loading");
  return (
    <section ref={track} id="projects" data-stage={flat ? "off" : mounted && !broken ? "on" : undefined} data-live={(live && asked === null) || undefined} className="relative scroll-mt-20 [--slot-height:min(92vw,27rem)]">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="holo-stage sticky top-0 h-lvh lg:ml-[46%]">
          {mounted && !broken && <HoloStage track={track} tip={tip} only={asked} visible={visible} reduced={reduced} onLive={onLive} onFail={onFail} />}
        </div>
      </div>
      <div className="relative z-10 mx-auto max-w-6xl px-5 pt-16 sm:px-6 sm:pt-24">
        <SectionHeading index="01" title="Selected Projects" subtitle={`Medical imaging, forecasting, and the pipelines behind them.${flat ? "" : " Each one stands with its real data, built block by block."}`} />
        {ordered.map((p, i) => (
          <ProjectRow key={p.id} p={p} hint={HINTS[i]} shown={shown(i)} picture={stills || (!coming && !covered)} awaiting={coming && !stills && !covered && !broken} onAsk={broken ? undefined : () => setPressed(i)} onBrief={setActive} />
        ))}
      </div>
      <div ref={tip} aria-hidden className="holo-tip" />
      <ProjectHologram project={active} onClose={close} />
    </section>
  );
}
