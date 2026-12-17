"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useMotion, type Motion } from "@/lib/useMotion";

/**
 * Holographic panel shell shared by project and skill cards: HUD corner
 * brackets, a cursor-following glow, an outline that draws itself and a scan
 * line. The caller's `choreograph` decides how those play; define it at
 * module level so it stays stable between renders.
 *
 * The server markup is the final, fully visible state.
 */
export default function HudPanel({
  as: Tag = "div",
  name,
  className = "",
  choreograph,
  children,
}: {
  as?: "div" | "article";
  /** Exposed as data-project so a shared choreography can vary per card. */
  name?: string;
  className?: string;
  choreograph: (m: Motion) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useMotion(ref, choreograph);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Glow tracks the pointer through CSS vars — no React re-render.
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  }, []);

  return (
    <Tag ref={ref as never} data-project={name} className={`hud-panel ${className}`}>
      <span aria-hidden className="hud-corner hud-corner--tl" />
      <span aria-hidden className="hud-corner hud-corner--tr" />
      <span aria-hidden className="hud-corner hud-corner--bl" />
      <span aria-hidden className="hud-corner hud-corner--br" />
      <svg aria-hidden className="hud-trace">
        <rect x="1" y="1" rx="15" />
      </svg>
      <span aria-hidden className="hud-scan" />
      {children}
    </Tag>
  );
}
