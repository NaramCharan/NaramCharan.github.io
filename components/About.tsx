"use client";

import { useRef } from "react";
import { createTimeline, stagger } from "animejs";
import { profile, education, certifications } from "@/lib/content";
import { lockTogether, pictureIn } from "@/lib/pictures";
import { useMotion, type Motion } from "@/lib/useMotion";
import SectionHeading from "./SectionHeading";
import OriginHelmet from "./OriginHelmet";

/** The helmet's picture, cut along its seams: brow, both cheeks, jaw. */
const PLATES = [
  { clip: "polygon(0 0, 100% 0, 100% 46%, 50% 49%, 0 46%)", x: 0, y: -26, turn: -8 },
  { clip: "polygon(0 45.7%, 50.2% 48.7%, 50.2% 74.2%, 0 70.2%)", x: -30, y: 2, turn: -22 },
  { clip: "polygon(100% 45.7%, 49.8% 48.7%, 49.8% 74.2%, 100% 70.2%)", x: 30, y: 2, turn: 22 },
  { clip: "polygon(0 69.8%, 50% 73.8%, 100% 69.8%, 100% 100%, 0 100%)", x: 0, y: 18, turn: 7 },
];

/**
 * The story lights up word by word at reading pace as you scroll, the way the
 * helmet beside it assembles. A light then runs down the certificates and
 * each one answers as it passes. Both follow the scroll in either direction.
 */
function tellStory(m: Motion) {
  const story = m.root.querySelector<HTMLElement>("[data-story]");
  const certs = m.root.querySelector<HTMLElement>("[data-certs]");
  const panel = m.root.querySelector<HTMLElement>("[data-education]");
  if (!story || !certs || !panel) return;

  const words = [...story.children].flatMap((p) => m.split(p as HTMLElement, { words: true }).words);
  const lit = new Map(words.map((w) => [w, getComputedStyle(w).color]));
  const telling = createTimeline({ autoplay: false, defaults: { ease: "linear" } })
    .add(words, {
      opacity: [0.45, 1],
      color: { from: "#22d3ee", to: (w: unknown) => lit.get(w as HTMLElement)!, ease: "inQuad" },
      duration: 420,
      delay: stagger(40),
    })
    .init();

  const step = 1000 / certifications.length;
  const run = createTimeline({ autoplay: false, defaults: { ease: "linear" } })
    .add(m.all("[data-spine]"), { scaleY: [0, 1], duration: 1000 }, 0)
    .add(m.all("[data-light]"), { top: ["0%", "100%"], duration: 1000 }, 0)
    .add(m.all("[data-light]"), { opacity: [1, 0], duration: 60 }, 940)
    .add(m.all("[data-cert-dot]"), { scale: [0, 1], duration: 160, ease: "outBack(3)", delay: stagger(step) }, step * 0.2)
    // 20px is the page gutter; any more would widen the page on phones.
    .add(m.all("[data-cert-item]"), { opacity: [0, 1], x: [20, 0], duration: 220, ease: "outCubic", delay: stagger(step) }, 0)
    .init();

  m.cleanup(() => {
    telling.revert();
    run.revert();
  });
  // Fully lit as soon as the last line is on screen, so nobody reads ahead of it.
  m.scrub(story, { start: "top 95%", end: "bottom 88%" }, (p) => telling.seek(p * telling.duration));
  m.scrub(certs, { start: "top 88%", end: "bottom 78%" }, (p) => run.seek(p * run.duration));

  // On a phone the helmet is a picture, whose plates close over each other.
  const helmet = m.root.querySelector("[data-helmet]");
  const photo = pictureIn(helmet);
  if (photo) m.onEnter(helmet, () => lockTogether(m, photo, PLATES), 0.45);

  m.onEnter(panel, () => {
    m.count(panel.querySelector<HTMLElement>("[data-count]"), { delay: 350, duration: 1800 });
    m.entrance((tl) => {
      tl.add(panel, { opacity: [0, 1], y: [40, 0], duration: 1000 }, 0).add(
        [...panel.children],
        { opacity: [0, 1], x: [-18, 0], delay: stagger(90) },
        200,
      );
    });
  });
}

export default function About() {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, tellStory);

  return (
    <section id="about" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-6 sm:py-28">
      <SectionHeading index="03" title="Origin Story" />

      {/* Row 1 — the story, with the helmet it opens with assembling beside it */}
      <div ref={ref}>
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-5">
          <div className="lg:col-span-3">
            {/* max-w-[62ch]: lines were running 82–85 characters at the smallest
                body size on the longest read on the page. */}
            <div data-story className="max-w-[62ch] space-y-5 text-[17px] leading-relaxed text-text-muted">
              {profile.about.map((para, i) => (
                <p key={i} className={i === 0 ? "text-text" : undefined}>
                  {para}
                </p>
              ))}
            </div>
          </div>
          <div className="order-first lg:order-none lg:col-span-2">
            <OriginHelmet />
          </div>
        </div>

        {/* Row 2 — education + certifications */}
        <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-5">
          <div className="lg:col-span-3">
            {/* Education panel */}
            <div data-education className="rounded-xl border border-line bg-surface/50 p-6">
              <div className="mb-3 mono text-[10px] tracking-[0.3em] text-gold">
                EDUCATION
              </div>
              <h3 className="text-lg font-semibold text-text">
                {education.degree}
              </h3>
              <p className="text-sm text-cyan/90">{education.specialization}</p>
              <p className="mt-1 text-sm text-text-muted">
                {education.school} · {education.year}
              </p>
              <div className="mt-5 flex items-end justify-between gap-4 rounded-md border border-line bg-bg-2/60 px-4 py-3">
                <div>
                  <div className="mono text-[9px] tracking-[0.2em] text-text-dim">
                    CGPA AVERAGE
                  </div>
                  <div data-count className="mono text-2xl font-bold text-cyan glow-cyan">
                    {education.cgpa}
                  </div>
                </div>
                <div className="text-right">
                  <div className="mono text-[9px] tracking-[0.2em] text-text-dim">
                    GRADUATION
                  </div>
                  <div className="mono text-sm text-gold">{education.graduation}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Certifications timeline */}
          <div data-certs className="lg:col-span-2">
            <div className="mb-4 mono text-[10px] tracking-[0.3em] text-gold">
              CERTIFICATIONS
            </div>
            <div className="relative space-y-3 pl-6">
              {/* Timeline spine draws itself top-to-bottom on reveal */}
              <span
                data-spine
                aria-hidden
                className="absolute left-0 top-0 h-full w-px origin-top bg-gradient-to-b from-cyan/70 via-line to-transparent"
              />
              <span
                data-light
                aria-hidden
                className="absolute -left-[3px] top-0 h-10 w-[7px] -translate-y-full rounded-full bg-gradient-to-b from-transparent via-cyan/40 to-cyan-bright opacity-0 blur-[1px]"
              />
              {certifications.map((c) => (
                <div key={c.name} data-cert-item className="relative">
                  <span
                    data-cert-dot
                    aria-hidden
                    className="absolute -left-[26px] top-3.5 h-2.5 w-2.5 rounded-full border border-cyan bg-bg shadow-[0_0_8px_rgba(34,211,238,0.7)]"
                  />
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${c.name} — view ${c.kind === "certificate" ? "certificate" : "credential"} (opens in new tab)`}
                    className="group block rounded-lg border border-line bg-surface/40 px-4 py-3 transition-all duration-300 hover:border-cyan/60 hover:bg-surface-2/60 hover:shadow-[0_0_22px_-8px_rgba(34,211,238,0.4)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-text transition-colors duration-200 group-hover:text-cyan-bright">
                        {c.name}
                      </p>
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-dim transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M7 17 17 7M9 7h8v8" />
                      </svg>
                    </div>
                    <p className="text-xs text-text-muted">{c.issuer}</p>
                    {c.description && <p className="mt-2 text-xs leading-relaxed text-text-muted">{c.description}</p>}
                    <p className="mono mt-1 text-[10px] tracking-wide text-cyan/80">
                      {c.note} · {c.kind === "certificate" ? "VIEW CERTIFICATE" : "VERIFY"} →
                    </p>
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
