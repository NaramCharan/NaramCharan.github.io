"use client";

import { useEffect, useState, type RefObject } from "react";
import { scrolling } from "./scrolling";
import { gettingReady } from "./turns";
import { usePrefersReducedMotion } from "@/lib/useReducedMotion";
import { useStills } from "./useStills";

let supported: boolean | undefined;
/**
 * False without WebGL2, and when the processor would have to draw it: that is
 * a frame or two a second and stalls the whole page.
 */
function hasGpu() {
  if (supported === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const name = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "";
    supported = !!gl && !/swiftshader|llvmpipe|softpipe|basic render/i.test(name);
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // browsers allow only a few at once
  }
  return supported;
}

/** Stages further down that wait for a quiet moment, and when the last one was opened. */
const waiting = new Set<Element>();
let opened = -Infinity;
const distance = (el: Element) => Math.abs(el.getBoundingClientRect().top);

/**
 * When a 3D stage should exist and when it should draw. `mounted` turns true
 * once, two screens before the visitor arrives. Whoever has left the hero gets
 * the ones further down too, one at a time while the page rests, so that a jump
 * from the menu finds them ready to build themselves; someone who never scrolls
 * doesn't pay for any of it. It stays false without a GPU to draw it
 * (`unsupported`), and the section must read fine that way.
 * `coming` says the 3D will build itself here: until then the section shows
 * nothing finished, or the visitor would see a still and then the animation.
 * `visible` follows the screen: pass it to `frameloop`.
 * On a phone it never mounts: the section shows its picture instead, unless
 * the visitor has `asked` for the real thing.
 */
export function useStage(ref: RefObject<Element | null>, asked = false) {
  const off = useStills() && !asked;
  const reduced = usePrefersReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || off) return;
    // The next section is already near when the page loads. For the first
    // seconds the hero gets the page to itself, unless the visitor moves on.
    // Opening a canvas holds up a frame or two, so that waits for the scroll to rest.
    let wait: ReturnType<typeof setTimeout>;
    const start = () => {
      clearTimeout(wait);
      waiting.add(el);
      const { top, bottom } = el.getBoundingClientRect();
      const here = top < window.innerHeight && bottom > 0;
      const now = performance.now();
      const busy = top > 3 * window.innerHeight && (gettingReady() || now - opened < 1500 || [...waiting].some((other) => distance(other) < distance(el)));
      if (scrolling() || (!here && now < 2500) || busy) return void (wait = setTimeout(start, 100));
      quit();
      opened = now;
      if (hasGpu()) setMounted(true);
      else setUnsupported(true);
    };
    const left = () => scrollY > window.innerHeight;
    const near = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) start();
        else if (!left()) quit(false);
      },
      { rootMargin: "200% 0px" },
    );
    const onScroll = () => {
      if (!left()) return;
      removeEventListener("scroll", onScroll);
      start();
    };
    const quit = (forGood = true) => {
      clearTimeout(wait);
      waiting.delete(el);
      if (!forGood) return;
      near.disconnect();
      removeEventListener("scroll", onScroll);
    };
    const on = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "80px 0px" });
    near.observe(el);
    addEventListener("scroll", onScroll, { passive: true });
    on.observe(el);
    return () => {
      quit();
      on.disconnect();
    };
  }, [ref, off]);
  return { mounted: mounted && !off, visible, unsupported, coming: !reduced && !off && !unsupported };
}
