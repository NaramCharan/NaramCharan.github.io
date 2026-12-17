"use client";

import { stagger } from "animejs";
import { skillSystems, type SkillSystem } from "@/lib/content";
import type { Motion } from "@/lib/useMotion";
import HudPanel from "./HudPanel";
import SectionHeading from "./SectionHeading";
import { SystemIcon } from "./SystemIcons";
import SkillsBackdrop from "./SkillsWorld";

/**
 * A system comes online: the card surfaces from the star field, its icon
 * draws itself, then every skill is thrown out of the icon into its place.
 * The emblem's ring turns with the scroll, like the world behind it.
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
            delay: stagger(65),
          },
          lead + 800,
        )
        .add(m.all("[data-evidence]"), { opacity: [0, 1], duration: 700 }, lead + 1300);
    });
  });
}

function SystemEmblem({ icon }: { icon: SkillSystem["icon"] }) {
  // 96px of emblem left the text column only 161px at 375px — every skill chip
  // wrapped onto its own line. Shrinks on phones, full size from sm.
  return (
    <div className="relative h-16 w-16 shrink-0 sm:h-24 sm:w-24">
      <div className="absolute inset-0">
        {/* The dashed ring turns with the scroll, and freely while hovered,
            so at rest the skill text stays the focus. */}
        <svg viewBox="0 0 96 96" className="absolute inset-0 h-full w-full">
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
        <div data-icon className="absolute inset-0 flex items-center justify-center text-cyan glow-cyan">
          <SystemIcon name={icon} className="h-6 w-6 sm:h-9 sm:w-9" />
        </div>
      </div>
    </div>
  );
}

function SystemCard({ s, index }: { s: SkillSystem; index: number }) {
  return (
    <HudPanel
      choreograph={bringOnline}
      className="flex gap-4 rounded-xl border border-line bg-surface/65 p-5 backdrop-blur-[3px] sm:gap-5 sm:p-7"
    >
      <div data-emblem>
        <SystemEmblem icon={s.icon} />
      </div>
      <div className="min-w-0">
        <div data-tag className="mb-1 flex items-center justify-between gap-3">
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
        <ul className="mt-3 flex flex-wrap gap-2">
          {s.items.map((it) => (
            <li
              key={it}
              data-chip
              className="monorounded bg-cyan/8 px-2 py-1 text-[11px] text-cyan/90 ring-1 ring-inset ring-cyan/20 transition-colors duration-200 hover:bg-cyan/15 hover:text-cyan-bright"
            >
              {it}
            </li>
          ))}
        </ul>
        {/* Evidence line — without it these chips just repeat the tech chips
            already on the project cards above. This makes the card an index
            back into the work. */}
        <p data-evidence className="mono mt-3 border-t border-line/60 pt-3 text-sm leading-relaxed text-text-muted">
          {s.evidence}
        </p>
      </div>
    </HudPanel>
  );
}

export default function Skills() {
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
          <div className="sw-grid grid grid-cols-1 gap-5 md:grid-cols-2">
            {skillSystems.map((s, i) => (
              <SystemCard key={s.system} s={s} index={i} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
