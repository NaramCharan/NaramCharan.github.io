"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import { useStage } from "./three/useStage";

/**
 * Origin Story visual: the 3D Mark III helmet assembling
 * as the story scrolls in. three.js is code-split, so it only
 * downloads when the visitor gets near this section. On a phone, without a GPU,
 * or if the download fails, a still of the finished helmet stands in.
 */
const OriginHelmetCanvas = dynamic(() => import("./helmet/OriginHelmetCanvas").catch(() => ({ default: CanvasMissing })), { ssr: false });

function CanvasMissing({ onFail }: { onFail: () => void }) {
  useEffect(onFail, [onFail]);
  return null;
}

export default function OriginHelmet() {
  const reduced = usePrefersReducedMotion();
  const status = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLElement>(null);
  const { mounted, visible, unsupported } = useStage(box);
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => setFailed(true), []);
  const onStatus = useCallback((s: string) => {
    if (status.current) status.current.textContent = s;
  }, []);

  return (
    <figure ref={box} aria-hidden data-helmet className="relative mx-auto h-[300px] w-full max-w-[360px] sm:h-[380px] lg:h-[440px] lg:max-w-none">
      {/* cool halo behind, warm bounce under the chin */}
      <div className="absolute inset-[6%] rounded-full bg-[radial-gradient(closest-side,rgba(34,211,238,0.14),transparent)]" />
      <div className="absolute inset-x-[20%] bottom-[4%] h-[24%] rounded-full bg-[radial-gradient(closest-side,rgba(255,120,60,0.14),transparent)]" />
      {/* eslint-disable-next-line @next/next/no-img-element -- static export: nothing resizes images */}
      <img
        src="/models/mark3-helmet.webp"
        alt=""
        loading="lazy"
        decoding="async"
        className={`absolute inset-0 h-full w-full object-contain ${unsupported || failed ? "" : "hidden stills:block"}`}
      />
      {mounted && !unsupported && !failed && <OriginHelmetCanvas visible={visible} reduced={reduced} onStatus={onStatus} onFail={onFail} />}
      <span
        ref={status}
        className="mono absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] tracking-[0.35em] text-gold/80"
      >
        MARK III · ONLINE
      </span>
    </figure>
  );
}
