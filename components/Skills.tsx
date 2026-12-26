"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { stagger } from "animejs";
import { skillSystems, type SkillSystem } from "@/lib/content";
import { lockTogether, pictureIn } from "@/lib/pictures";
import type { Motion } from "@/lib/useMotion";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import { useStage } from "./three/useStage";
import Still from "./Still";
import HudPanel from "./HudPanel";
import SectionHeading from "./SectionHeading";
import { SystemIcon } from "./SystemIcons";
import SkillsBackdrop from "./SkillsWorld";

const EmblemStage = dynamic(() => import("./skills3d/EmblemStage").catch(() => ({ default: StageMissing })), { ssr: false });

/** The download failed: the flat icons take over. */
function StageMissing({ onFail }: { onFail: () => void }) {
  useEffect(onFail, [onFail]);
  return null;
}

/** On a phone the emblem is a picture. Its quarters fly in turning and lock. */
const QUARTERS = [
  { clip: "inset(0 49.8% 49.8% 0)", x: -46, y: -30, turn: -75 },
  { clip: "inset(0 0 49.8% 49.8%)", x: 34, y: -46, turn: 60 },
  { clip: "inset(49.8% 0 0 49.8%)", x: 46, y: 30, turn: 80 },
  { clip: "inset(49.8% 49.8% 0 0)", x: -34, y: 46, turn: -65 },
];

/**
 * A system comes online: the card surfaces from the star field, its emblem
 * assembles (skills3d/ does that; without WebGL the flat icon draws itself),
 * then as its light strikes every skill is thrown out of it into place.
 */
function bringOnline(m: Motion) {
  const { root } = m;
  const emblem = root.querySelector<HTMLElement>("[data-emblem]");
  const ring = root.querySelector<SVGElement>(".hud-ring");
  if (!emblem || !ring) return;

  m.cleanup(() => ring.style.removeProperty("rotate"));
  m.scrub(root, { start: "top bottom", end: "bottom top", smooth: 0.6 }, (p) => {
    ring.style.setProperty("rotate", `${(p * 300).toFixed(1)}deg`);
  });

  m.onEnter(root, () => {
    const lead = root.offsetLeft > 200 ? 160 : 0;
    const from = emblem.getBoundingClientRect();
    const chips = m.all("[data-chip]");
    const throws = chips.map((chip) => {
      const r = chip.getBoundingClientRect();
      return {
        x: from.left + from.width / 2 - (r.left + r.width / 2),
        y: from.top + from.height / 2 - (r.top + r.height / 2),
      };
    });
    const photo = pictureIn(emblem);
    if (photo) lockTogether(m, photo, QUARTERS, lead + 250);
    const icon = m.draw([...emblem.querySelectorAll<SVGElement>("[data-icon] :is(path, circle, ellipse, rect)")]);
    m.scramble(root.querySelector<HTMLElement>("[data-online]"), { delay: lead + 900, revealRate: 16 });
    m.entrance((tl) => {
      tl.add(root, { opacity: [0, 1], y: [70, 0], z: [-280, 0], rotateX: [16, 0], duration: 1200 }, lead)
        .add(ring, { opacity: [0, 1], scale: [1.6, 1], duration: 1000 }, lead + 150)
        .add(icon, { draw: ["0 0", "0 1"], duration: 800, ease: "inOutQuad", delay: stagger(80) }, lead + 300)
        .add(
          chips,
          {
            x: { from: (_: unknown, i?: number) => throws[i!].x, to: 0 },
            y: { from: (_: unknown, i?: number) => throws[i!].y, to: 0 },
            scale: [0.15, 1],
            opacity: { from: 0, to: 1, duration: 300 },
            duration: 850,
            ease: "outBack(1.2)",
            delay: stagger(60),
          },
          lead + 1000,
        )
        .add(m.all("[data-evidence]"), { opacity: [0, 1], duration: 700 }, lead + 1300);
    });
  });
}

/**
 * The canvas is filled by skills3d/EmblemStage, which then sets `data-live`
 * here. Until that happens (`data-coming` on the grid) only the ring is there,
 * turning. Without WebGL the flat icon shows, and a phone shows a picture of
 * the emblem. The canvas is larger than the emblem to leave room for its glow
 * and for flying parts.
 */
function SystemEmblem({ icon }: { icon: SkillSystem["icon"] }) {
  return (
    <div
      data-emblem={icon}
      aria-hidden
      className="group/emblem relative h-28 w-28 self-center @md:row-span-2 @md:h-40 @md:w-40 @md:self-start"
    >
      <div className="absolute inset-[8%] transition-[opacity,visibility] duration-300 group-data-[live]/emblem:invisible group-data-[live]/emblem:opacity-0 stills:invisible">
        <svg viewBox="0 0 96 96" className="absolute inset-0 h-full w-full in-data-coming:animate-[spin-slow_5s_linear_infinite] group-data-[live]/emblem:animate-none">
          <circle cx="48" cy="48" r="44" fill="none" stroke="#0f1828" strokeWidth="2" />
          <circle
            className="hud-ring"
            cx="48"
            cy="48"
            r="44"
            fill="none"
            stroke="#22d3ee"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="14 10"
            style={{ filter: "drop-shadow(0 0 4px rgba(34,211,238,0.5))" }}
          />
          {/* corner ticks */}
          {[0, 90, 180, 270].map((deg) => (
            <line
              key={deg}
              x1="48"
              y1="6"
              x2="48"
              y2="12"
              stroke="#ffb23e"
              strokeWidth="2"
              transform={`rotate(${deg} 48 48)`}
            />
          ))}
        </svg>
        <div data-icon className="absolute inset-0 flex items-center justify-center text-cyan glow-cyan in-data-coming:invisible">
          <SystemIcon name={icon} className="h-[38%] w-[38%]" />
        </div>
      </div>
      <canvas className="pointer-events-none absolute -left-[20%] -top-[20%] h-[140%] w-[140%] opacity-0 transition-opacity duration-700 group-data-[live]/emblem:opacity-100 stills:hidden" />
      <Still name={`emblem-${icon}`} className="pointer-events-none absolute -left-[20%] -top-[20%] hidden h-[140%] w-[140%] max-w-none stills:block" />
    </div>
  );
}

function SystemCard({ s, index }: { s: SkillSystem; index: number }) {
  return (
    <HudPanel
      choreograph={bringOnline}
      className="@container rounded-xl border border-line bg-surface/75 p-5 sm:p-7"
    >
      {/* Narrow card: the emblem sits beside the title and the skills get the full width. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 @md:grid-rows-[auto_1fr] @md:gap-x-6">
        <SystemEmblem icon={s.icon} />
        <div className="self-center @md:self-start">
          <div data-tag className="mb-1 flex flex-col gap-1 @[19rem]:flex-row @[19rem]:items-center @[19rem]:justify-between">
            <span className="mono text-[10px] tracking-[0.25em] text-gold">
              ◢ SYS-0{index + 1} · {s.tag}
            </span>
            <span className="mono inline-flex items-center gap-1.5 text-[9px] tracking-[0.25em] text-cyan/80">
              <span aria-hidden className="hud-led" />
              <span data-online>ONLINE</span>
            </span>
          </div>
          <h3 data-heading className="text-lg font-semibold text-text">
            {s.system}
          </h3>
        </div>
        <ul className="col-span-2 mt-4 flex flex-wrap content-start gap-2 @md:col-span-1 @md:col-start-2 @md:mt-3">
          {s.items.map((it) => (
            <li
              key={it}
              data-chip
              className="mono rounded bg-cyan/8 px-2 py-1 text-[11px] text-cyan/90 ring-1 ring-inset ring-cyan/20 transition-colors duration-200 hover:bg-cyan/15 hover:text-cyan-bright"
            >
              {it}
            </li>
          ))}
        </ul>
        {/* Evidence line — without it these chips just repeat the tech chips
            already on the project cards above. This makes the card an index
            back into the work. */}
        <p data-evidence className="mono col-span-2 mt-4 border-t border-line/60 pt-3 text-sm leading-relaxed text-text-muted">
          {s.evidence}
        </p>
      </div>
    </HudPanel>
  );
}

export default function Skills() {
  const grid = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const { mounted, visible, coming } = useStage(grid);
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => setFailed(true), []);

  // The world wrapper holds the sticky star-field backdrop behind the cards.
  return (
    <div className="sw-world relative">
      <SkillsBackdrop />
      <section id="skills" className="relative z-10 scroll-mt-20 pb-24 pt-24 sm:pb-36 sm:pt-36">
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <SectionHeading
            index="02"
            title="Skills & Systems"
            subtitle="Tools I use, with evidence from the projects where I applied them."
          />
          <div ref={grid} data-coming={(coming && !failed) || undefined} className="sw-grid grid grid-cols-1 gap-5 md:grid-cols-2">
            {skillSystems.map((s, i) => (
              <SystemCard key={s.system} s={s} index={i} />
            ))}
          </div>
        </div>
        {mounted && <EmblemStage gridRef={grid} visible={visible} reduced={reduced} onFail={onFail} />}
      </section>
    </div>
  );
}
