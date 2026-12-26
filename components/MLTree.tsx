"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { createTimeline, stagger, type Timeline } from "animejs";
import { ML_TREE, type TreeModel } from "@/lib/mlTree";
import { projects } from "@/lib/content";
import { EASE } from "@/lib/motion";
import { ignite, pictureIn } from "@/lib/pictures";
import { useMotion, type Motion } from "@/lib/useMotion";
import { useStage } from "./three/useStage";
import ConduitStage from "./tree3d/ConduitStage";
import { conduit, markDrawn, PATH, restConduit, whenDrawn } from "./tree3d/signal";

/**
 * The ML taxonomy, projected as a hologram.
 *
 * Root splits into the two things that actually decide your whole approach:
 * whether the data arrives as a table, or as pixels/tokens. Left branch is
 * traditional ML on tabular data; right is deep learning on unstructured.
 * Expand a category to reach the models, and every model that maps to real
 * work links straight to that project.
 *
 * Three node states, because "no project" means two different things:
 * shipped work (cyan pip, links to the repo), FOUNDATION (the theory a branch
 * stands on — sequential models are the problem transformers solved, so they
 * carry no project by design), and a genuine not-yet gap (hollow pip). Only
 * the last counts against the mapped total. A taxonomy that implied a project
 * behind every leaf would be dishonest; one that called theory a gap would be
 * unfair to the work.
 */

const projectById = new Map(projects.map((p) => [p.id, p]));

const onScreen = (el: Element) => el.getClientRects().length > 0; // only one trunk is laid out per breakpoint

const LOCKED = 1750; // ms: the conduit's parts are seated and the gas may strike
const SEND = 3300; // a pulse leaves the root
const TRAVEL = 1500; // and needs this long to reach the branches
const passes = (at: number) => SEND + at * TRAVEL;

/**
 * The tree grows from its root: the conduit locks together and its gas
 * ignites downward, the branches land, the models file in. After that a pulse
 * keeps leaving the root, splits at the question, and lights every model it
 * reaches that has a project behind it.
 *
 * `conduit` is the 3D machine (components/tree3d). The SVG lines run the same
 * score for visitors without WebGL, and on a phone its picture does.
 */
function grow(m: Motion) {
  const { root } = m;
  const top = root.querySelector<HTMLElement>("[data-top]");
  const trunk = m.all<SVGPathElement>(".ml-trunk-line").filter(onScreen);
  const signal = m.all<SVGPathElement>(".ml-signal").filter(onScreen);
  let loop: Timeline | undefined;
  m.cleanup(restConduit);

  m.onEnter(top, () => {
    const lines = m.draw(trunk);
    m.scramble(root.querySelector<HTMLElement>("[data-root-label]"), { chars: "A-Z", revealRate: 22, delay: 350 });
    m.entrance((tl) => {
      tl.add(m.all("[data-root-text]"), { opacity: [0, 1], duration: 600 }, 350)
        .add(m.all("[data-question]"), { opacity: [0, 1], y: [8, 0], duration: 900 }, 1250)
        .add(lines, { draw: ["0 0", "0 1"], duration: 700, ease: "inOutQuad", delay: stagger(200, { start: 0 }) }, LOCKED);
    });
    const photo = pictureIn(root.querySelector("[data-machine]"));
    if (photo) ignite(m, photo, "down");
    // If three.js is still loading, the words are there first and the machine builds around them.
    Object.assign(conduit, { build: 0, lit: 0 });
    m.cleanup(
      whenDrawn(() => {
        m.entrance((tl) => {
          tl.add(conduit, { build: [0, 1], duration: 1900, ease: "linear" }, 0)
            .add(conduit, { lit: [0, 1], duration: 1250, ease: "inOutSine" }, LOCKED);
        });
        loop?.restart(); // the first pulse waits for the machine
      }),
    );
  });

  m.all(".ml-tree-branch").forEach((branch, i) => {
    const side = i ? 1 : -1;
    const head = branch.querySelector("[data-head]");
    m.onEnter(head, () =>
      m.entrance((tl) => {
        tl.add(head!, { opacity: [0, 1], y: [-26, 0], duration: 900 }, 250);
      }),
    );
    branch.querySelectorAll("[data-category]").forEach((category) => {
      m.onEnter(category, () =>
        m.entrance((tl) => {
          tl.add(category, { opacity: [0, 1], duration: 500 }, 200)
            .add([...category.querySelectorAll(".ml-tree-model")], { opacity: [0, 1], x: [46 * side, 0], delay: stagger(75) }, 300)
            .add([...category.querySelectorAll("[data-pip]")], { scale: [0, 1], duration: 600, ease: "outBack(4)", delay: stagger(75) }, 550);
        }),
      );
    });
  });

  const [stem, ...arms] = m.draw(signal);
  const pass = { draw: ["0 0", "0 0.35", "0.65 1", "1 1"], ease: "linear" };
  m.whileVisible(root, () => {
    loop = createTimeline({ loop: true, loopDelay: 700 });
    // starts before the root and runs on past the end, so its tail clears the tubes
    loop.add(conduit, { pulse: [-0.2, 1.5], duration: 1.7 * TRAVEL, ease: "linear" }, passes(-0.2));
    loop.add(signal, { opacity: [1, 1], duration: 1 }, SEND).add(stem, { ...pass, duration: PATH.arm[0] * TRAVEL }, SEND);
    loop.add(arms, { ...pass, duration: (1 - PATH.arm[0]) * TRAVEL }, passes(PATH.arm[0]));
    m.all(".ml-tree-branch").forEach((branch, i) => {
      // Stacked on a phone, the conduit only plugs into the first branch.
      const docks = i === 0 || arms.length > 1 ? [...branch.querySelectorAll("[data-dock]")] : [];
      loop!
        .add(docks, { opacity: [0, 1, 0], duration: 1500, ease: "outQuad" }, passes(0.96))
        .add(
          [...branch.querySelectorAll("[data-pip=built]")],
          { scale: [1, 2.4, 1], filter: ["brightness(1)", "brightness(2.2)", "brightness(1)"], duration: 700, ease: "outQuad", delay: stagger(110) },
          passes(1.08),
        );
    });
    return [loop];
  });
}

/* ── one model row ───────────────────────────────────────────────────── */
function ModelRow({ model, open, onToggle }: { model: TreeModel; open: boolean; onToggle: () => void }) {
  const linked = model.projectIds.map((id) => projectById.get(id)).filter(Boolean);
  const hasWork = linked.length > 0 || model.wip || model.foundation;

  return (
    <li className="ml-tree-model">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`group flex w-full items-center gap-2.5 rounded-md border px-3 py-2.5 text-left transition-all duration-300 ${
          open
            ? "border-cyan/60 bg-cyan/10"
            : hasWork
            ? "border-line bg-surface/40 hover:border-cyan/50 hover:bg-surface-2/60"
            : "border-line/50 bg-transparent hover:border-line"
        }`}
      >
        {/* status pip: cyan = shipped, amber = WIP, ringed = foundation, hollow = gap */}
        <span
          aria-hidden
          data-pip={linked.length ? "built" : "studied"}
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            model.wip
              ? "bg-gold shadow-[0_0_8px_rgba(255,178,62,0.9)] motion-safe:animate-pulse"
              : linked.length
              ? "bg-cyan shadow-[0_0_8px_rgba(34,211,238,0.8)]"
              : model.foundation
              ? "border border-cyan/50 bg-cyan/20"
              : "border border-text-dim/60"
          }`}
        />
        <span className={`flex-1 text-sm ${hasWork ? "text-text" : "text-text-dim"}`}>
          {model.label}
        </span>

        {model.wip && (
          <span className="mono shrink-0 rounded border border-gold/50 px-1.5 py-0.5 text-[9px] tracking-[0.14em] text-gold">
            IN PROGRESS
          </span>
        )}
        {!model.wip && linked.length > 0 && (
          <span className="mono shrink-0 text-[9px] tracking-[0.14em] text-cyan/80">
            {linked.length} PROJECT{linked.length > 1 ? "S" : ""}
          </span>
        )}
        {!model.wip && linked.length === 0 && model.foundation && (
          <span className="mono shrink-0 text-[9px] tracking-[0.14em] text-cyan/60">
            FOUNDATION
          </span>
        )}
        {!model.wip && linked.length === 0 && !model.foundation && (
          <span className="mono shrink-0 text-[9px] tracking-[0.14em] text-text-dim/70">—</span>
        )}
        <span
          aria-hidden
          className={`shrink-0 text-text-dim transition-transform duration-300 ${open ? "rotate-90" : ""}`}
        >
          ›
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="ml-3 mt-1.5 space-y-2 border-l border-line pl-4 pb-1">
              {model.note && (
                <p className="pt-1.5 text-[13px] leading-relaxed text-text-muted">{model.note}</p>
              )}

              {linked.map((p) => (
                <a
                  key={p!.id}
                  href={p!.repo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group/card block rounded-md border border-line bg-bg-2/60 px-3 py-2.5 transition-all duration-300 hover:border-cyan/60 hover:bg-surface-2/60"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="mono text-[10px] tracking-[0.16em] text-cyan">{p!.code}</span>
                    <span className="mono text-[11px] text-gold">{p!.metric}</span>
                  </div>
                  <p className="mt-1 text-[13px] font-medium text-text transition-colors group-hover/card:text-cyan-bright">
                    {p!.name}
                  </p>
                  <p className="mono mt-1 text-[9px] tracking-[0.14em] text-text-dim">
                    {p!.domain} · VIEW CODE →
                  </p>
                </a>
              ))}

              {model.seeAlso && (
                <a
                  href={model.seeAlso.href}
                  className="mono inline-block text-[10px] tracking-[0.14em] text-cyan hover:text-cyan-bright"
                >
                  {model.seeAlso.label} ↓
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

/* ── one branch column ───────────────────────────────────────────────── */
function Branch({
  branch,
  side,
  openModels,
  toggleModel,
}: {
  branch: (typeof ML_TREE)["branches"][number];
  side: "left" | "right";
  openModels: Set<string>;
  toggleModel: (id: string) => void;
}) {
  const accent = side === "left" ? "cyan" : "gold";

  return (
    <div className="ml-tree-branch flex-1">
      {/* branch head */}
      <div
        data-head
        className={`relative rounded-lg border px-4 py-3.5 ${
          side === "left"
            ? "border-cyan/40 bg-cyan/[0.06]"
            : "border-gold/40 bg-gold/[0.06]"
        }`}
      >
        {/* light spilling into the box when the pulse arrives */}
        <span
          aria-hidden
          data-dock
          className={`pointer-events-none absolute -inset-px rounded-lg border opacity-0 ${
            side === "left"
              ? "border-cyan/80 bg-[radial-gradient(ellipse_55%_120%_at_50%_0%,rgba(34,211,238,0.30),transparent_70%)]"
              : "border-gold/80 bg-[radial-gradient(ellipse_55%_120%_at_50%_0%,rgba(255,178,62,0.28),transparent_70%)]"
          }`}
        />
        <p
          className={`mono text-[10px] tracking-[0.24em] ${
            side === "left" ? "text-cyan" : "text-gold"
          }`}
        >
          {branch.dataType}
        </p>
        {/* h3, not h4 — the section heading above is an h2 and skipping a level
            breaks screen-reader outline navigation. */}
        <h3 className="mt-1 text-lg font-semibold text-text">{branch.label}</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-text-muted">{branch.caption}</p>
      </div>

      {/* categories */}
      <div className="mt-4 space-y-4">
        {branch.categories.map((cat) => (
          <div key={cat.id} data-category className="rounded-lg border border-line bg-surface/30 p-3.5">
            <p
              className={`mono text-[10px] tracking-[0.2em] ${
                accent === "cyan" ? "text-cyan/90" : "text-gold/90"
              }`}
            >
              {cat.label}
            </p>
            <p className="mt-1 mb-3 text-[12px] leading-relaxed text-text-dim">{cat.caption}</p>
            <ul className="space-y-1.5">
              {cat.models.map((m) => (
                <ModelRow
                  key={m.id}
                  model={m}
                  open={openModels.has(m.id)}
                  onToggle={() => toggleModel(m.id)}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── the hologram ────────────────────────────────────────────────────── */
export default function MLTree() {
  const wrapRef = useRef<HTMLDivElement>(null);
  useMotion(wrapRef, grow);
  const [openModels, setOpenModels] = useState<Set<string>>(new Set());
  const machine = useRef<HTMLDivElement>(null);
  const { mounted, visible, coming } = useStage(machine);
  const [drawn, setDrawn] = useState(false); // the 3D conduit is on screen
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => setFailed(true), []);
  const bare = drawn || (coming && !failed); // no line drawing: the machine is here, or will build itself
  const onDrawn = useCallback(() => {
    setDrawn(true);
    markDrawn(true);
  }, []);
  useEffect(() => () => markDrawn(false), []);

  const toggleModel = (id: string) =>
    setOpenModels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /* Count what the tree actually covers — a real number, computed. */
  const stats = useMemo(() => {
    const all = ML_TREE.branches.flatMap((b) => b.categories.flatMap((c) => c.models));
    const mapped = all.filter((m) => m.projectIds.length > 0).length;
    // Foundations are lineage, not portfolio gaps — they never count against you.
    const applicable = all.filter((m) => !m.foundation).length;
    return { applicable, mapped };
  }, []);

  return (
    <div
      ref={wrapRef}
      data-tree
      className="relative overflow-hidden rounded-xl border border-line bg-surface/40 px-4 py-6 sm:px-6"
    >
      {/* holographic wash + scanlines */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,rgba(34,211,238,0.10),transparent_70%)]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.18] [background-image:repeating-linear-gradient(0deg,rgba(34,211,238,0.5)_0px,rgba(34,211,238,0.5)_1px,transparent_1px,transparent_4px)]"
      />

      <div className="relative">
        {/* header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <span className="mono text-[10px] tracking-[0.24em] text-text-dim">
            PROJECTION · ML TAXONOMY
          </span>
          <span className="mono text-[10px] tracking-[0.18em] text-text-dim">
            <b className="font-normal text-cyan">{stats.mapped}</b>/{stats.applicable} MAPPED TO PROJECTS
          </span>
        </div>

        {/* Root and conduit enter together. The page lays out the root plate
            ([data-root]), the splitter ([data-hub]) and the branch heads; the 3D
            machine measures them and builds itself to fit. What is drawn here
            is the fallback without it. */}
        <div data-top className="relative z-10 pt-3.5">
          <ConduitStage host={machine} mounted={mounted} visible={visible} drawn={drawn} onDrawn={onDrawn} onFail={onFail} />

          <div
            data-root
            className={`ml-tree-root relative mx-auto flex h-16 w-[212px] flex-col items-center justify-center rounded-lg border text-center transition-colors duration-500 sm:h-[78px] sm:w-[300px] ${
              bare ? "border-transparent" : "border-cyan/60 bg-cyan/10"
            }`}
          >
            <span data-root-text className="mono text-[9px] leading-none tracking-[0.3em] text-cyan sm:text-[10px]">ROOT</span>
            <p data-root-text data-root-label className="mt-1.5 text-[17px] font-semibold leading-none tracking-tight text-text sm:mt-2 sm:text-2xl sm:leading-none">
              {ML_TREE.root}
            </p>
          </div>

          {/* Splits by the one question that decides everything. Below lg the two
              branches STACK, so a fork would dead-end in empty space: there it is
              a single spine, and the fork only appears once there really are two
              columns to fork into. */}
          <div className="relative h-48 lg:h-60">
            <div aria-hidden className={`transition-[opacity,visibility] duration-500 ${bare ? "invisible opacity-0" : ""}`}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full lg:hidden">
                <path className="ml-trunk-line" d="M50 0 V100" fill="none" stroke="var(--color-cyan)" strokeWidth="1.5" opacity="0.65" vectorEffect="non-scaling-stroke" />
                <path className="ml-signal" d="M50 0 V100" vectorEffect="non-scaling-stroke" />
              </svg>
              {/* spans exactly from the middle of one column to the middle of the other */}
              <svg viewBox="0 0 100 240" preserveAspectRatio="none" className="absolute inset-y-0 left-[calc(25%-8px)] hidden h-full w-[calc(50%+16px)] overflow-visible lg:block">
                <path className="ml-trunk-line" d="M50 0 V128" fill="none" stroke="var(--color-cyan)" strokeWidth="1.5" opacity="0.7" vectorEffect="non-scaling-stroke" />
                <path className="ml-trunk-line" d="M50 128 H0 V240" fill="none" stroke="var(--color-cyan)" strokeWidth="1.5" opacity="0.55" vectorEffect="non-scaling-stroke" />
                <path className="ml-trunk-line" d="M50 128 H100 V240" fill="none" stroke="var(--color-gold)" strokeWidth="1.5" opacity="0.55" vectorEffect="non-scaling-stroke" />
                <path className="ml-signal" d="M50 0 V128" vectorEffect="non-scaling-stroke" />
                <path className="ml-signal" d="M50 128 H0 V240" vectorEffect="non-scaling-stroke" />
                <path className="ml-signal" d="M50 128 H100 V240" style={{ stroke: "var(--color-gold-bright)" }} vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
            <span
              aria-hidden
              data-hub
              className={`absolute inset-x-0 top-[52px] mx-auto size-[68px] transition-opacity duration-500 lg:top-[76px] lg:size-[104px] ${bare ? "opacity-0" : ""}`}
            >
              <svg viewBox="0 0 100 100" fill="none" stroke="var(--color-cyan)" strokeLinejoin="round">
                <circle cx="50" cy="50" r="48" fill="var(--color-bg)" strokeWidth="2" strokeOpacity="0.7" />
                <circle cx="50" cy="50" r="36" strokeWidth="8" strokeOpacity="0.25" strokeDasharray="16.8 2.05" />
                <path d="M50 30 L67.3 60 H32.7 Z" fill="var(--color-cyan)" fillOpacity="0.35" strokeWidth="2" />
              </svg>
            </span>
            {/* on phones the question reads across the splitter, on wide screens below it */}
            <p
              data-question
              className="mono absolute inset-x-0 top-[79px] grid -translate-y-1/2 grid-cols-[1fr_96px_1fr] text-xs leading-4 tracking-[0.06em] text-text sm:text-sm sm:leading-4 sm:tracking-[0.14em] lg:top-[194px] lg:block lg:translate-y-0 lg:text-center lg:text-[15px]"
            >
              <span className="text-right">WHAT SHAPE</span> <span className="col-start-3">IS THE DATA?</span>
            </p>
          </div>
        </div>

        {/* the two branches */}
        <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
          {ML_TREE.branches.map((b, i) => (
            <Branch
              key={b.id}
              branch={b}
              side={i === 0 ? "left" : "right"}
              openModels={openModels}
              toggleModel={toggleModel}
            />
          ))}
        </div>

        <p className="mono mt-5 border-t border-line pt-3 text-[10px] leading-relaxed tracking-wide text-text-dim">
          <b className="font-normal text-text-muted">HOW TO READ THIS.</b> A filled cyan dot means
          I&apos;ve shipped a project with that model — open the node to jump to the code. Amber is
          in progress. <b className="font-normal text-cyan/80">FOUNDATION</b> means I&apos;ve
          studied it in theory and understand how it works, and it carries no project by design:
          RNN → LSTM → attention is the line the modern era of AI was built on, and the architecture
          it ends at is the one running inside ChatGPT, Gemini and Claude today. A hollow dot is a
          method I know but haven&apos;t built with yet.
        </p>
      </div>
    </div>
  );
}
