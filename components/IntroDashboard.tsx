"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { animate, createTimeline, random, scrambleText, stagger } from "animejs";
import { profile, projects } from "@/lib/content";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import { lensLayout } from "@/lib/lensLayout";
import { useMotion, type Motion } from "@/lib/useMotion";
import ArcReactorStatic from "./ArcReactorStatic";
import HeroHud from "./HeroHud";

// Split the three.js bundle out of the initial load. The name is readable at
// once; the specs rise into the empty space above it when the canvas arrives.
const HeroCanvas = dynamic(() => import("./reactor3d/HeroCanvas"), { ssr: false });

gsap.registerPlugin(ScrollTrigger);

/** Chip number that counts up once the boot stagger has revealed it. The
 *  rendered text is already the final value, so SSR / reduced motion are fine. */
function Tick({ to, delay }: { to: number; delay: number }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    const o = { v: 0 };
    el.textContent = "0";
    const a = animate(o, {
      v: to,
      delay,
      duration: 1300,
      ease: "outExpo",
      onUpdate: () => {
        el.textContent = String(Math.round(o.v));
      },
      onComplete: () => {
        el.textContent = String(to);
      },
    });
    return () => {
      a.revert();
    };
  }, [to, delay, reduced]);
  return (
    <b ref={ref} className="font-semibold">
      {to}
    </b>
  );
}

/** Every project on the page — learning builds included, so the hero says
 *  "built", not "shipped". Counted from content so it can't drift. */
const BUILT_COUNT = projects.length;
/** Anything with a public URL — a deployed app is the strongest claim here,
 *  so the hero states how many there are rather than leaving it to be found. */
const DEPLOYED_COUNT = projects.filter((p) => p.demo).length;

const SPECIALTIES = [
  "Computer Vision",
  "Demand Forecasting",
  "Data Engineering",
  "Neural Networks",
];

const CODE_LINES = [
  "model = resnet34(weights='DEFAULT')",
  "loss = CrossEntropyLoss(weight=class_w)",
  "f1_score(y_true, y_pred)  # 0.79",
  "att = q @ k.transpose(-2, -1) * hs**-0.5",
  "att = att.masked_fill(tril == 0, -inf)",
  "ids = bpe.encode(text)  # GPT-2 regex",
  "assert bpe.decode(ids) == text",
  "study = optuna.create_study()",
  "study.optimize(objective, n_trials=120)",
  "r2_score(y_val, y_pred)  # 0.9555",
];

const within = (p: number, from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));

/**
 * The anime.js half of the hero (GSAP still scrubs the plain fades):
 *
 *   load   · letters slide in from alternate sides and lock, like the plates
 *            of the suit, while the 3D specs come down over your view
 *   scroll · once the reactor is built, the name returns as loose letters that
 *            assemble the same way
 */
function choreograph(m: Motion) {
  const { root } = m;
  const one = (selector: string) => root.querySelector<HTMLElement>(selector);
  const name = one("[data-boot=name]");
  const heading = one(".ia-name > span");
  const spec = one("[data-specialty]");
  if (!name || !heading || !spec) return;

  /* ── load ── */
  const letters = m.split(name, { chars: true });
  m.scramble(one("[data-boot=hello]"), { chars: "a-z", override: "", revealRate: 28 });
  m.entrance((tl) => {
    tl.add(
      letters.chars,
      {
        opacity: [0, 1],
        y: { from: (_: unknown, i?: number) => (i! % 2 ? "-0.9em" : "0.9em"), to: "0em" },
        duration: 950,
        delay: stagger(45, { from: "center" }),
      },
      250,
    )
      .add(m.all("[data-boot=role]"), { clipPath: ["inset(0% 50% 0% 50%)", "inset(0% 0% 0% 0%)"], duration: 900 }, 750)
      .add(m.all("[data-boot=chip]"), { opacity: [0, 1], scale: [0.6, 1], ease: "outBack(1.8)", duration: 550, delay: stagger(90) }, 950)
      .add(m.all("[data-boot=cta]"), { opacity: [0, 1], y: [14, 0] }, 1050);
  }, letters.join);

  /* ── scroll ── */
  const loose = m.split(heading, { chars: true });
  const assemble = createTimeline({ autoplay: false })
    .add(loose.chars, {
      opacity: [0, 1],
      x: { from: () => random(-280, 280), to: 0 },
      y: { from: () => random(-220, 120), to: 0 },
      rotate: { from: () => random(-140, 140), to: 0 },
      scale: { from: () => random(0.4, 1.9, 2), to: 1 },
      duration: 700,
      delay: stagger([0, 420], { from: "random" }),
      ease: "outQuart",
    })
    .init();
  m.cleanup(() => void assemble.revert());

  m.scrub(root, { start: "top top", end: "bottom bottom", smooth: 0.3 }, (p) => {
    assemble.seek(within(p, 0.6, 0.82) * assemble.duration);
  });

  /* ── the specialty line decodes from one word to the next ── */
  m.whileVisible(spec, () => {
    const tl = createTimeline({ loop: true });
    SPECIALTIES.forEach((_, i) => {
      const text = SPECIALTIES[(i + 1) % SPECIALTIES.length];
      tl.add(spec, { textContent: scrambleText({ text, chars: "a-z", cursor: "▒█", override: false }) }, 1800 + i * 2600);
    });
    return [
      {
        revert: () => {
          tl.cancel();
          spec.textContent = SPECIALTIES[0];
        },
      },
    ];
  });
}

/**
 * The hero — a scroll-scrubbed cinematic. A WebGL reactor (HeroCanvas)
 * assembles while a GSAP timeline (scrubbed on the same #top track) drives the
 * DOM overlays in lockstep:
 *
 *   A (0–28%)  · you are wearing the specs, identity on the left lens →
 *                you go through the right one (reactor3d/Specs.tsx)
 *   B (28–74%) · the 3D assembly, onto its blueprint + code streams
 *   C (74–100%)· identity in, quote "types" on, HUD panels stagger in
 *
 * DOM markup renders the FINAL, readable state (SSR/SEO/reduced-motion safe).
 * Reduced motion skips WebGL entirely and shows a static reactor + all content.
 */
export default function IntroDashboard() {
  const reduced = usePrefersReducedMotion();

  /* three.js is ~1.1MB and was being fetched and parsed while React was still
     hydrating — 450ms of blocking time before the page would answer a tap.
     The name and buttons stand on their own, so wait for the main thread to go
     idle, or for the first scroll (whichever lands first), then pull it in. */
  const [canvasReady, setCanvasReady] = useState(false);
  useEffect(() => {
    if (reduced) return;
    let settled = false;
    const start = () => {
      if (settled) return;
      settled = true;
      cleanup();
      setCanvasReady(true);
    };
    // Safari only shipped requestIdleCallback recently, so fall back to a timer.
    const idle = typeof window.requestIdleCallback === "function";
    const id = idle
      ? window.requestIdleCallback(start, { timeout: 1500 })
      : window.setTimeout(start, 700);
    function cleanup() {
      window.removeEventListener("scroll", start);
      if (idle) window.cancelIdleCallback(id);
      else clearTimeout(id);
    }
    window.addEventListener("scroll", start, { passive: true });
    return cleanup;
  }, [reduced]);
  const trackRef = useRef<HTMLElement>(null);
  useMotion(trackRef, choreograph);

  // Fit the text to its lens; Specs.tsx moves it from there (--lens-*).
  const lensRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = lensRef.current;
    const stage = el?.parentElement;
    if (!el || !stage) return;
    const fit = () => {
      const { panel } = lensLayout(stage.clientWidth, stage.clientHeight);
      el.style.left = `${panel.x - panel.width / 2}px`;
      el.style.top = `${panel.y - panel.height / 2}px`;
      el.style.width = `${panel.width}px`;
      el.style.height = `${panel.height}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [reduced]);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || reduced) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        scrollTrigger: { trigger: track, start: "top top", end: "bottom bottom", scrub: true },
      });
      // positions below are in scroll-fraction terms; pad total to ~1 at the end.
      tl.to(".ia-hint", { autoAlpha: 0, duration: 0.05 }, 0.03)
        .to(".ia-welcome", { autoAlpha: 0, duration: 0.07, ease: "power1.in" }, 0.07)
        .fromTo(".ia-code", { autoAlpha: 0 }, { autoAlpha: 0.55, duration: 0.08 }, 0.3)
        // each code line streams in on its own beat (container caps opacity)
        .fromTo(
          ".ia-code span",
          { autoAlpha: 0, y: 10 },
          { autoAlpha: 1, y: 0, duration: 0.03, stagger: 0.012 },
          0.31
        )
        .to(".ia-code", { autoAlpha: 0, duration: 0.08 }, 0.58)
        .from(".ia-spec", { autoAlpha: 0, y: 14, duration: 0.06 }, 0.76)
        .fromTo(".ia-quote", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.1, ease: "none" }, 0.8)
        // caret exists only while the quote "types" — hidden at rest and after
        .fromTo(".ia-caret", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01 }, 0.8)
        .to(".ia-caret", { autoAlpha: 0, duration: 0.02 }, 0.94)
        .from(".ia-ctas", { autoAlpha: 0, y: 16, duration: 0.06 }, 0.86)
        // panels boot one-by-one — scale + wider stagger makes each land legibly
        // conduits belong to the panels — invisible until segment C
        .from(".ia-hud-wire", { autoAlpha: 0, duration: 0.06 }, 0.7)
        .from(
          ".ia-panel",
          { autoAlpha: 0, y: 18, scale: 0.94, duration: 0.07, stagger: 0.035 },
          0.68
        )
        .to({}, { duration: 0.001 }, 1); // pad so positions ≈ scroll fraction

      ScrollTrigger.refresh();
    }, track);

    return () => ctx.revert();
  }, [reduced]);

  return (
    <section
      id="top"
      ref={trackRef}
      aria-label="Intro"
      data-seg="a"
      // 180vh: one sequence (the reactor). The 3D helmet lives on /armor; it
      // briefly led this hero (260vh) but two builds stacked before any
      // project was too long a runway for a portfolio.
      className={reduced ? "relative" : "relative h-[180vh]"}
    >
      <div
        className="sticky top-0 flex h-dvh flex-col items-center justify-center overflow-hidden bg-bg"
      >
        {/* WebGL reactor (or static fallback under reduced motion) */}
        {reduced ? (
          <div className="relative z-10 h-56 w-56 sm:h-64 sm:w-64">
            <ArcReactorStatic />
          </div>
        ) : (
          <div aria-hidden className="absolute inset-0">
            {canvasReady && <HeroCanvas trackId="top" />}
          </div>
        )}

        {reduced && <div className="hud-grid pointer-events-none absolute inset-0 z-0 opacity-30" />}

        {/* Segment A — at-rest identity: name + role at headline scale, no scroll needed */}
        {!reduced && (
          <div
            ref={lensRef}
            className="pointer-events-none absolute z-20 [container-type:size]"
            style={{ transform: "translate(var(--lens-x, 0px), var(--lens-y, 0px)) scale(var(--lens-k, 1))" }}
          >
            {/* The load sequence animates [data-boot] children; GSAP owns
                .ia-welcome's opacity; the wrapper above follows the glass. */}
            <div className="ia-welcome flex h-full flex-col items-center justify-center gap-[clamp(6px,2.4cqh,12px)] text-center">
              <p data-boot="hello" className="text-sm tracking-wide text-cyan sm:text-base [@container(max-height:260px)]:hidden">
                Welcome to the world,
              </p>
              <p
                data-boot="name"
                // font-display: this is a <p>, so without it the name renders in
                // Sora here but Space Grotesk in segment C — one hero, one name,
                // two typefaces.
                className="font-display whitespace-nowrap text-[clamp(36px,14.4cqw,84px)] font-semibold leading-[1.05] tracking-tight text-hero-gradient"
              >
                {profile.name}
              </p>
              <p data-boot="role" className="text-[clamp(13px,5cqw,16px)] tracking-wide text-text">
                <span className="whitespace-nowrap">ML ENGINEER · 3RD-YEAR CS ·</span>{" "}
                <span className="whitespace-nowrap text-gold">OPEN TO INTERNSHIPS</span>
              </p>
              {/* Proof, at rest. These numbers used to sit three viewport
                  scrolls away behind the assembly; LET'S DIVE IN moved into
                  the scroll-hint stack so the two can't collide. */}
              <ul className="mono mt-1 flex max-w-[95%] flex-wrap [@container(max-height:300px)]:hidden items-center justify-center gap-2 text-[10px] tracking-[0.14em] sm:text-[11px]">
                {/* Counted, not typed — this line read "5 SHIPPED" for a while
                    after the project list changed underneath it. */}
                <li data-boot="chip" className="rounded-full border border-cyan/30 bg-cyan/[0.06] px-3 py-1 text-cyan">
                  <Tick to={BUILT_COUNT} delay={1100} /> PROJECTS BUILT
                </li>
                <li data-boot="chip" className="flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/[0.07] px-3 py-1 text-gold">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" />
                  <Tick to={DEPLOYED_COUNT} delay={1200} /> DEPLOYED LIVE
                </li>
                <li data-boot="chip" className="rounded-full border border-cyan/30 bg-cyan/[0.06] px-3 py-1 text-cyan">
                  <Tick to={83} delay={1300} />% PNEUMONIA RECALL
                </li>
              </ul>
              {/* Project access stays visible before the scroll sequence starts. */}
              <div data-boot="cta" className="mt-2 flex flex-col items-center gap-[clamp(8px,3cqh,16px)]">
                <a href="#projects" className="pointer-events-auto inline-flex min-h-12 items-center rounded-md border border-cyan/50 bg-cyan/15 px-6 text-base font-medium text-cyan-bright">View Projects →</a>
                <Link
                  href="/armor/"
                  className="pointer-events-auto group mono inline-flex items-center gap-2 text-[10px] tracking-[0.3em] text-gold sm:text-[11px] [@container(max-height:260px)]:hidden"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                  PROJECT AEGIS — WATCH THE FULL BUILD
                  <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Streaming code columns (desktop, during assembly) */}
        <div aria-hidden className="ia-code pointer-events-none absolute inset-y-0 left-6 z-[5] hidden w-64 flex-col justify-center gap-1.5 opacity-0 lg:flex">
          {CODE_LINES.slice(0, 5).map((l) => (
            <span key={l} className="mono text-[10px] leading-4 text-cyan/60">{l}</span>
          ))}
        </div>
        <div aria-hidden className="ia-code pointer-events-none absolute inset-y-0 right-6 z-[5] hidden w-64 flex-col items-end justify-center gap-1.5 opacity-0 text-right lg:flex">
          {CODE_LINES.slice(5).map((l) => (
            <span key={l} className="mono text-[10px] leading-4 text-cyan/60">{l}</span>
          ))}
        </div>

        {/* Segment C — identity (bottom-centre, under the reactor) */}
        <div
          className="par-layer pointer-events-none absolute inset-x-0 bottom-[6%] z-10 flex flex-col items-center px-6 text-center"
          style={{ "--par-m": 5 } as React.CSSProperties}
        >
          {/* The status line lived here, but it repeated the at-rest role line
              above and the dossier's AVAILABILITY field below. Cut — the hero
              is the cinematic beat, the dossier carries the facts. */}
          <h1 className="ia-name text-balance text-4xl font-semibold leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl">
            <span className="text-hero-gradient">{profile.name}</span>
          </h1>
          {/* Stacks below sm: as one row the reserved 13ch pushed the line to
              308px, so it overflowed and sat visibly left of the name's axis. */}
          <div className="ia-spec mt-3 flex flex-col items-center gap-1 mono text-xs tracking-[0.15em] text-text-dim sm:h-6 sm:flex-row sm:gap-2 sm:text-sm">
            <span className="flex items-center gap-2">
              <span className="text-gold">◢</span>
              <span>SPECIALIZING IN</span>
            </span>
            {/* As wide as the longest specialty, so the line never re-centres mid-decode. */}
            <span data-specialty className="inline-block whitespace-nowrap text-center text-cyan sm:min-w-[22ch] sm:text-left">
              {SPECIALTIES[0]}
            </span>
          </div>
          <p className="mt-3 max-w-md text-balance text-lg leading-relaxed text-text sm:text-xl">
            {/* Caret lives inside the quote span — outside it, the wrapped
                tagline orphaned it onto a line of its own as a stray block. */}
            <span className="ia-quote inline-block">
              &ldquo;{profile.tagline}&rdquo;
              {!reduced && (
                <span aria-hidden className="ia-caret ml-0.5 inline-block h-5 w-2 translate-y-0.5 animate-blink bg-cyan align-baseline" />
              )}
            </span>
          </p>
          {/* One CTA only. Resume is always reachable in the navbar and again
              in the dossier immediately below — three entry points was noise. */}
          <div className="ia-ctas pointer-events-auto mt-6 flex flex-col items-center gap-3 sm:flex-row">
            <a
              href="#projects"
              className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-cyan/50 bg-cyan/10 px-7 py-3 text-sm font-medium text-cyan transition-all duration-300 hover:bg-cyan/20 hover:shadow-[0_0_26px_rgba(34,211,238,0.35)]"
            >
              View Projects
              <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
            </a>
            <Link
              href="/armor/"
              className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-gold/40 px-6 py-3 text-sm font-medium text-gold/90 transition-all duration-300 hover:border-gold/70 hover:bg-gold/10 hover:text-gold"
            >
              Project Aegis
              <span className="mono text-[10px] tracking-[0.2em] text-gold/60">3D</span>
              <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
            </Link>
          </div>
        </div>

        {/* ── HUD panels (desktop, Segment C) — far layer, drifts opposite ── */}
        <div
          aria-hidden
          className="par-layer pointer-events-none absolute inset-0 z-10 hidden lg:block"
          style={{ "--par-m": -10 } as React.CSSProperties}
        >
          <HeroHud />
        </div>

        {/* Header + scroll hint (sits below the always-visible navbar) */}
        <div
          className="pointer-events-none absolute left-1/2 top-[74px] z-20 -translate-x-1/2 whitespace-nowrap mono text-[10px] tracking-[0.5em] text-cyan/70"
          // Only while the reactor builds: the glasses, then the reactor, need the room.
          style={{ opacity: "min(calc((var(--p, 0) - 0.32) * 12), calc((0.84 - var(--p, 0)) * 12))" }}
        >
          J.A.R.V.I.S // MARK XLII
        </div>
        {!reduced && (
          <div className="ia-hint pointer-events-none absolute bottom-6 left-1/2 [@media(max-aspect-ratio:11/10)]:bottom-2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
            <span className="mono text-[11px] tracking-[0.35em] text-cyan sm:text-xs">LET&apos;S DIVE IN</span>
            <span className="mono text-[9px] tracking-[0.35em] text-cyan/60 hidden min-[1400px]:block">SCROLL TO LOOK CLOSER</span>
            <svg viewBox="0 0 24 24" className="h-4 w-4 animate-bounce text-cyan/70" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M12 5v14M5 12l7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}

        {/* Phase rail — takes over the scroll hint's slot once scrolling starts.
            Which phase is lit + the bar's fill are driven entirely by the
            data-seg/--p the canvas stamps on the track (see .seg-rail CSS). */}
        {!reduced && (
          <div
            aria-hidden
            className="seg-rail pointer-events-none absolute bottom-7 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2"
          >
            <div className="flex items-center gap-4 mono text-[9px] tracking-[0.3em] sm:gap-6 sm:text-[10px]">
              <span className="seg-item seg-a">01 SCAN</span>
              <span className="seg-item seg-b">02 ASSEMBLE</span>
              <span className="seg-item seg-c">03 ONLINE</span>
            </div>
            <div className="h-px w-52 overflow-hidden rounded-full bg-cyan/15 sm:w-64">
              <div
                className="h-full w-full origin-left bg-gradient-to-r from-cyan via-cyan-bright to-gold"
                style={{ transform: "scaleX(var(--p, 0))" }}
              />
            </div>
          </div>
        )}

        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] h-32 bg-gradient-to-b from-transparent to-bg" />
      </div>
    </section>
  );
}

