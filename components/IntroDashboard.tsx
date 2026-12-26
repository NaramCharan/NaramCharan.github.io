"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { animate, createTimeline, random, scrambleText, stagger } from "animejs";
import { demoWait, profile, projects } from "@/lib/content";
import { useHashLanding } from "@/lib/useHashLanding";
import { useMotionWish } from "@/lib/useReducedMotion";
import { useMotion, type Motion } from "@/lib/useMotion";
import ArcReactorStatic from "./ArcReactorStatic";
import DotGrid from "./DotGrid";
import HeroDial from "./HeroDial";
import HeroHud from "./HeroHud";
import { scrolling } from "./three/scrolling";
import { useStage } from "./three/useStage";
import PhoneReactor from "./PhoneReactor";

// Split the three.js bundle out of the initial load.
const HeroCanvas = dynamic(() => import("./reactor3d/HeroCanvas").catch(() => ({ default: CanvasMissing })), { ssr: false });

/** The 3D code didn't arrive: the pictures fly together instead, as if there were no GPU. */
function CanvasMissing({ onFail }: { onFail: () => void }) {
  useEffect(onFail, [onFail]);
  return null;
}

/** What the 3D stage looks like where nothing stands on it: #05080f with dark corners, after tone mapping. */
const BACKDROP =
  "radial-gradient(farthest-corner, #00030b 35%, #00030a 50%, #000309 58.5%, #000208 65%, #000207 71%, #000206 77%, #000105 82.5%, #000104 88%, #000103 94%, #000102 100%)";

/**
 * The reactor behind the hero. The 3D one fades in once it has compiled its
 * shaders in the background and drawn a frame. Someone who scrolls before that
 * sees PhoneReactor's pictures fly together over the same stretch, and so does
 * everyone without a GPU: nothing here is ever shown finished first.
 *
 * three.js is ~1.1MB and was being fetched and parsed while React was still
 * hydrating: 450ms before the page would answer a tap. The reactor is faint
 * until you scroll, so wait for the main thread to go idle, and for the scroll
 * to rest: running it holds up a slow laptop for 100 to 150ms. Phones never
 * load it (useStage).
 */
function ReactorStage() {
  const box = useRef<HTMLDivElement>(null);
  const { mounted, visible, unsupported } = useStage(box);
  const [idle, setIdle] = useState(false);
  const [early, setEarly] = useState(false); // scrolled before the 3D one was there
  const [ready, setReady] = useState(false);
  const [covered, setCovered] = useState(false);
  const [failed, setFailed] = useState(false);
  const [onFail] = useState(() => () => setFailed(true));
  useEffect(() => {
    let wait: ReturnType<typeof setTimeout>;
    const start = () => {
      if (scrolling()) wait = setTimeout(start, 100);
      else setIdle(true);
    };
    // Safari only shipped requestIdleCallback recently, so fall back to a timer.
    const canIdle = typeof window.requestIdleCallback === "function";
    const id = canIdle ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 700);
    return () => {
      clearTimeout(wait);
      if (canIdle) window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, []);
  useEffect(() => {
    if (ready) return;
    const onScroll = () => setEarly(true);
    addEventListener("scroll", onScroll, { passive: true, once: true });
    return () => removeEventListener("scroll", onScroll);
  }, [ready]);
  return (
    // Faint at rest (scattered parts can't glint over the identity text), full
    // strength as soon as the scroll assembly begins.
    <div ref={box} data-p aria-hidden className="absolute inset-0" style={{ opacity: "calc(0.25 + var(--p, 0) * 6)", backgroundImage: BACKDROP }}>
      <PhoneReactor everywhere={unsupported || failed || (early && !covered)} />
      {idle && mounted && !failed && (
        <div
          className={`absolute inset-0 transition-opacity duration-700 ${ready ? "" : "opacity-0"}`}
          onTransitionEnd={() => setCovered(true)}
        >
          <HeroCanvas visible={visible} onReady={() => setReady(true)} onFail={onFail} />
        </div>
      )}
    </div>
  );
}

gsap.registerPlugin(ScrollTrigger);

/**
 * A chip's number, counting up as the chip pops in. The text is the final
 * value, and it stays that when React arrives after the chip has: nobody
 * should see a number they have read jump back to zero.
 */
function Tick({ to }: { to: number }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    const arrival = el?.closest("[data-boot]")?.getAnimations()[0];
    const wait = Number(arrival?.effect?.getTiming().delay ?? 0) - Number(arrival?.currentTime ?? 0);
    if (!el || wait <= 0) return;
    const o = { v: 0 };
    el.textContent = "0";
    const a = animate(o, {
      v: to,
      delay: wait + 150,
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
      el.textContent = String(to);
    };
  }, [to]);
  return (
    <b ref={ref} className="font-semibold">
      {to}
    </b>
  );
}

/**
 * The name, letter by letter: they slide in from alternate sides and lock, the
 * middle ones first, like the plates of the suit. Once they stand they become
 * plain text again, which has the right spacing and the sheen.
 */
function HeroName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    let gone = false;
    const letters = ref.current?.getAnimations({ subtree: true }) ?? [];
    Promise.allSettled(letters.map((a) => a.finished)).then(() => !gone && setLocked(true));
    return () => void (gone = true);
  }, []);
  if (locked) return name;
  const middle = (name.length - 1) / 2;
  const words = name.split(" ");
  return (
    <>
      <span className="sr-only">{name}</span>
      <span ref={ref} aria-hidden data-letters>
        {words.map((word, w) => {
          const start = words.slice(0, w).join(" ").length + Math.min(w, 1);
          return (
            <Fragment key={w}>
              {w > 0 && " "}
              <span className="inline-block whitespace-nowrap">
                {[...word].map((letter, i) => (
                  <span
                    key={i}
                    className="boot-letter"
                    style={{ "--i": Math.abs(start + i - middle), "--side": (start + i) % 2 ? -1 : 1 } as React.CSSProperties}
                  >
                    {letter}
                  </span>
                ))}
              </span>
            </Fragment>
          );
        })}
      </span>
    </>
  );
}

/** Every project on the page — learning builds included, so the hero says
 *  "built", not "shipped". Counted from content so it can't drift. */
const BUILT_COUNT = projects.length;
/** Anything with a public URL — a deployed app is the strongest claim here,
 *  so the hero states how many there are rather than leaving it to be found. */
const DEPLOYED_COUNT = projects.filter((p) => p.demo).length;
const DEMO = projects.find((p) => p.demo)?.demo;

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
 * The anime.js half of the hero (GSAP still scrubs the plain fades): on
 * scroll the dial winds down into the space where the reactor assembles, then
 * the name returns as loose letters that lock like the ones at the start.
 *
 * The opening itself is CSS ("The hero's opening" in globals.css): it has to
 * run from the first paint, long before any of this is here.
 */
function choreograph(m: Motion) {
  const { root } = m;
  const one = (selector: string) => root.querySelector<HTMLElement>(selector);
  const heading = one(".ia-name > span");
  const frame = one(".hd-frame");
  const dots = one(".hd-dots");
  const spec = one("[data-specialty]");
  if (!heading || !frame || !dots || !spec) return;

  /* ── scroll ── */
  const close = createTimeline({ autoplay: false, defaults: { ease: "linear" } })
    // Lands on the 3D reactor's rim (its size and centre), then hands over.
    .add(m.all<SVGElement>(".hd-dial"), { scale: [1, 0.82], translateY: ["0%", "-6%"], rotate: [0, 150], duration: 1000, ease: "inOutQuad" }, 0)
    .add([frame, dots], { opacity: [1, 0], duration: 350 }, 650)
    .init();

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
  m.cleanup(() => {
    close.revert();
    assemble.revert();
  });

  m.scrub(root, { start: "top top", end: "bottom bottom", smooth: 0.3 }, (p) => {
    const closed = within(p, 0.1, 0.52);
    close.seek(closed * close.duration);
    frame.style.visibility = dots.style.visibility = closed === 1 ? "hidden" : "visible";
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
 *   A (0–28%)  · identity inside the dial → fade out
 *   B (28–74%) · the 3D assembly (owned by the canvas) + code streams
 *   C (74–100%)· identity in, quote "types" on, HUD panels stagger in
 *
 * The server's HTML holds the opening of the animation and the still version;
 * CSS shows the one this visitor gets, from the first paint on (`boot:`).
 * Reduced motion, and no JavaScript: no WebGL, a drawn reactor and all content.
 */
export default function IntroDashboard() {
  useHashLanding();
  const wish = useMotionWish();
  const unknown = wish === "unknown";
  const finale = unknown ? "boot:invisible" : ""; // GSAP brings it in

  const trackRef = useRef<HTMLElement>(null);
  useMotion(trackRef, choreograph);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || wish !== "moving") return;
    const followers = track.querySelectorAll<HTMLElement>("[data-p]");

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        scrollTrigger: {
          trigger: track,
          start: "top top",
          end: "bottom bottom",
          scrub: true,
          // --p and data-seg let CSS and HeroHud follow the scroll without React re-renders.
          // --p goes only on what reads it: on the track it restyled all 800 elements at every step.
          onUpdate: ({ progress: p }) => {
            followers.forEach((el) => el.style.setProperty("--p", p.toFixed(4)));
            track.dataset.seg = p < 0.28 ? "a" : p < 0.74 ? "b" : "c";
          },
        },
      });
      // positions below are in scroll-fraction terms; pad total to ~1 at the end.
      tl.to(".ia-hint", { autoAlpha: 0, duration: 0.05 }, 0.03)
        .to(".ia-welcome", { autoAlpha: 0, y: -40, scale: 1.05, duration: 0.1, ease: "power1.in" }, 0.15)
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
  }, [wish]);

  return (
    <section
      id="top"
      ref={trackRef}
      aria-label="Intro"
      data-seg="a"
      // 180vh: one sequence (the reactor). More was too long a runway for a portfolio.
      className={`relative ${wish === "moving" ? "h-[180vh]" : unknown ? "boot:h-[180vh]" : ""}`}
    >
      {/* svh: a phone's address bar comes and goes with the scroll, and a stage that
          follows it lays out anew and gets new WebGL buffers in mid-scroll. */}
      <div
        className="sticky top-0 flex h-svh flex-col items-center justify-center overflow-hidden bg-bg"
      >
        {/* WebGL reactor (or static fallback under reduced motion) */}
        {wish === "moving" ? (
          <ReactorStage />
        ) : (
          // Where the 3D one parks; from lg up its rim meets HeroHud's conduits.
          <div className="boot:hidden absolute left-1/2 top-[34%] aspect-square w-56 -translate-x-1/2 -translate-y-1/2 sm:w-64 lg:w-[min(51.5svh,34.3vw)] [&_svg]:max-h-none">
            <ArcReactorStatic />
          </div>
        )}

        {/* Over the canvas, under the text: above it, the buttons looked switched off. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-[6] h-32 bg-gradient-to-b from-transparent to-bg" />

        {/* Waves leave from the dial's rim, so the name stays on calm ground. */}
        {wish === "moving" ? (
          <div className="hd-dots pointer-events-none absolute inset-0 z-0">
            <DotGrid emit={0.36} />
          </div>
        ) : (
          <div className="hud-grid boot:hidden pointer-events-none absolute inset-0 z-0 opacity-30" />
        )}
        {wish !== "still" && (
          <div className={unknown ? "hidden boot:contents" : "contents"}>
            <HeroDial />
          </div>
        )}

        {/* Segment A — at-rest identity: name + role at headline scale, no scroll needed */}
        {wish !== "still" && (
          <div
            // Centred in the viewport, over the faint at-rest reactor.
            className={`ia-welcome pointer-events-none absolute inset-0 z-20 items-center justify-center px-6 ${unknown ? "hidden boot:flex" : "flex"}`}
          >
            {/* The opening animates [data-boot] children, so GSAP keeps
                sole ownership of .ia-welcome's own transform/opacity. */}
            <div
              aria-hidden
              data-boot="aura"
              className="hero-aura absolute left-1/2 top-1/2 h-[520px] w-[min(92vw,820px)] -translate-x-1/2 -translate-y-1/2"
            />
            <div
              className="par-layer relative flex flex-col items-center gap-2.5 text-center"
              style={{ "--par-m": 6 } as React.CSSProperties}
            >
              <p data-boot="hello" className="text-sm tracking-wide text-cyan/90 sm:text-base">
                Welcome to the world,
              </p>
              <p
                // font-display: this is a <p>, so without it the name renders in
                // Sora here but Space Grotesk in segment C — one hero, one name,
                // two typefaces.
                className="font-display text-balance text-5xl font-semibold tracking-tight text-hero-gradient sm:text-6xl lg:text-7xl"
              >
                <HeroName name={profile.name} />
              </p>
              <p data-boot="role" className="text-sm tracking-wide text-text sm:text-base">
                ML ENGINEER · 3RD-YEAR CS ·{" "}
                <span className="whitespace-nowrap text-gold">OPEN TO INTERNSHIPS</span>
              </p>
              {/* Proof, at rest. These numbers used to sit three viewport
                  scrolls away behind the assembly; LET'S DIVE IN moved into
                  the scroll-hint stack so the two can't collide. */}
              <ul className="mono mt-2 flex flex-wrap items-center justify-center gap-2 text-[10px] tracking-[0.14em] sm:text-[11px]">
                {/* Counted, not typed — this line read "5 SHIPPED" for a while
                    after the project list changed underneath it. */}
                <li data-boot="chip" style={{ "--i": 0 } as React.CSSProperties} className="rounded-full border border-cyan/30 bg-cyan/[0.06] px-3 py-1 text-cyan">
                  <Tick to={BUILT_COUNT} /> PROJECTS BUILT
                </li>
                <li data-boot="chip" style={{ "--i": 1 } as React.CSSProperties} className="flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/[0.07] px-3 py-1 text-gold">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" />
                  <Tick to={DEPLOYED_COUNT} /> DEPLOYED LIVE
                </li>
                <li data-boot="chip" style={{ "--i": 2 } as React.CSSProperties} className="rounded-full border border-cyan/30 bg-cyan/[0.06] px-3 py-1 text-cyan">
                  <Tick to={83} />% PNEUMONIA RECALL
                </li>
              </ul>
              {/* Project access stays visible before the scroll sequence starts. */}
              <div data-boot="cta" className="mt-5 flex flex-col items-center gap-4 sm:flex-row">
                <a href="#projects" className="pointer-events-auto inline-flex min-h-12 items-center rounded-md border border-cyan/50 bg-cyan/15 px-6 text-base font-medium text-cyan-bright">View Projects →</a>
                <a
                  href={DEMO}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pointer-events-auto group text-sm text-gold/90 transition-colors hover:text-gold"
                >
                  <span className="underline decoration-gold/40 underline-offset-4 group-hover:decoration-gold">Try the pneumonia detector ↗</span>
                  <span className="mt-1 block text-xs text-text-muted">{demoWait}</span>
                </a>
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
          className={`par-layer pointer-events-none absolute inset-x-0 bottom-[6%] z-10 flex flex-col items-center px-6 text-center ${finale}`}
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
              {wish === "moving" && (
                <span aria-hidden className="ia-caret ml-0.5 inline-block h-5 w-2 translate-y-0.5 animate-blink bg-cyan align-baseline" />
              )}
            </span>
          </p>
          {/* One CTA only. Resume is always reachable in the navbar and again
              in the dossier immediately below — three entry points was noise. */}
          <div className="ia-ctas pointer-events-auto mt-6 flex items-center gap-3">
            <a
              href="#projects"
              className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-cyan/50 bg-cyan/10 whitespace-nowrap px-4 py-3 sm:px-7 text-sm font-medium text-cyan transition-all duration-300 hover:bg-cyan/20 hover:shadow-[0_0_26px_rgba(34,211,238,0.35)]"
            >
              View Projects
              <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
            </a>
            <a
              href={DEMO}
              target="_blank"
              rel="noopener noreferrer"
              aria-describedby="hero-demo-note"
              className="inline-flex min-h-12 items-center justify-center rounded-md border border-gold/50 bg-gold/10 whitespace-nowrap px-4 py-3 sm:px-7 text-sm font-medium text-gold transition-all duration-300 hover:bg-gold/20 hover:shadow-[0_0_26px_rgba(255,178,62,0.3)]"
            >
              Live Demo ↗
            </a>
          </div>
          <p id="hero-demo-note" className="ia-ctas mt-3 text-xs text-text-muted">
            My pneumonia detector, live on Azure. {demoWait}
          </p>
        </div>

        {/* ── HUD panels (desktop, Segment C) — far layer, drifts opposite ── */}
        <div
          aria-hidden
          className={`par-layer pointer-events-none absolute inset-0 z-10 hidden lg:block ${finale}`}
          style={{ "--par-m": -10 } as React.CSSProperties}
        >
          <HeroHud />
        </div>

        {/* Header + scroll hint (sits below the always-visible navbar) */}
        {wish !== "still" && (
          <div
            data-p
            className="pointer-events-none absolute left-1/2 top-[74px] z-20 -translate-x-1/2 whitespace-nowrap mono text-[10px] tracking-[0.5em] text-cyan/70"
            // Gone before the reactor rises to park where this label sits.
            style={{ opacity: "calc((0.84 - var(--p, 0)) * 12)" }}
          >
            <span data-boot="hello" className={unknown ? "hidden boot:block" : "block"}>J.A.R.V.I.S // MARK XLII</span>
          </div>
        )}
        {wish !== "still" && (
          <div className="ia-hint pointer-events-none absolute bottom-8 left-1/2 z-20 -translate-x-1/2">
            <div data-boot="hint" className={`flex-col items-center gap-1.5 ${unknown ? "hidden boot:flex" : "flex"}`}>
              <span className="mono text-[11px] tracking-[0.35em] text-cyan sm:text-xs">LET&apos;S DIVE IN</span>
              <span className="mono text-[9px] tracking-[0.35em] text-cyan/60">SCROLL TO INITIALIZE</span>
              <svg viewBox="0 0 24 24" className="h-4 w-4 animate-bounce text-cyan/70" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M12 5v14M5 12l7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        )}

        {/* Phase rail — takes over the scroll hint's slot once scrolling starts.
            Which phase is lit + the bar's fill are driven entirely by the
            data-seg on the track and --p on this element (see .seg-rail CSS). */}
        {wish === "moving" && (
          <div
            data-p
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

      </div>
    </section>
  );
}

