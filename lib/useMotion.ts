"use client";

import { useLayoutEffect, type RefObject } from "react";
import {
  animate,
  cleanInlineStyles,
  createDrawable,
  createTimeline,
  scrambleText,
  splitText,
  type Timeline,
} from "animejs";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "./useReducedMotion";

gsap.registerPlugin(ScrollTrigger);

/**
 * One place for how this site moves: anime.js does the animating, this hook
 * decides when, and puts the DOM back afterwards.
 *
 * Markup always renders the final, readable state. Nothing is hidden until
 * the script is running and the element is still below the fold, so a failed
 * script or reduced motion leaves a complete page.
 *
 * Scroll position comes from ScrollTrigger: anime's own onScroll did not
 * track on this page (see CLAUDE.md).
 */

type Revertible = { revert: () => unknown };

/** The block cursor that leads every scramble. */
const CURSOR = "░▒▓█";

export type Motion = {
  root: HTMLElement;
  all: <T extends Element = HTMLElement>(selector: string) => T[];
  /** Register something to undo on unmount. */
  cleanup: (undo: () => void) => void;
  /** Hide `el` until it scrolls in (or `visible`, 0..1, of it has), then call `play` once. */
  onEnter: (el: Element | null | undefined, play: () => void, visible?: number) => void;
  /** A one-shot timeline. Its inline styles are removed when it ends, so CSS owns the element again. */
  entrance: (build: (tl: Timeline) => void, after?: () => void) => void;
  /** Loops that exist only while `el` is on screen. */
  whileVisible: (el: Element | null | undefined, start: () => Revertible[]) => void;
  /** Follow the scroll: `update` gets 0..1 between `start` and `end`. */
  scrub: (
    trigger: Element,
    range: { start: string; end: string; smooth?: number },
    update: (p: number) => void,
  ) => void;
  /** Split text into words or chars; call `join` to restore the original markup. */
  split: (
    el: HTMLElement,
    params: Parameters<typeof splitText>[1],
  ) => { words: HTMLElement[]; chars: HTMLElement[]; join: () => void };
  draw: (lines: SVGElement[]) => ReturnType<typeof createDrawable>;
  scramble: (el: HTMLElement | null | undefined, options?: Parameters<typeof scrambleText>[0]) => void;
  /** Count every number inside the element's text up from zero. */
  count: (el: HTMLElement | null | undefined, options?: { duration?: number; delay?: number }) => void;
};

function createMotion(root: HTMLElement) {
  const undo = new Set<() => void>();
  const track = (fn: () => void) => {
    undo.add(fn);
    return () => void undo.delete(fn);
  };

  const m: Motion = {
    root,
    all: <T extends Element>(selector: string) => [...root.querySelectorAll<T>(selector)],
    cleanup: (fn) => void track(fn),

    onEnter(el, play, visible) {
      if (!el) return;
      // Already reached when the script starts: leave it alone, no flash.
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.setAttribute("data-await", "");
      // The root reaches far above the screen so that a fast scroll or a jump
      // link can't skip past an element and leave it hidden.
      const io = new IntersectionObserver(
        (entries) => {
          const e = entries[entries.length - 1];
          if (!e.isIntersecting || e.intersectionRatio < (visible ?? 0)) return;
          io.disconnect();
          el.removeAttribute("data-await");
          if (e.boundingClientRect.bottom > 0) play(); // already passed: just show it
        },
        { rootMargin: `99999px 0px ${visible === undefined ? "-14%" : "0px"} 0px`, threshold: visible ?? 0 },
      );
      io.observe(el);
      track(() => {
        io.disconnect();
        el.removeAttribute("data-await");
      });
    },

    entrance(build, after) {
      let untrack = () => {};
      const tl = createTimeline({
        autoplay: false,
        defaults: { ease: "outExpo", duration: 800 },
        onComplete: (self) => {
          untrack();
          cleanInlineStyles(self);
          after?.();
        },
      });
      untrack = track(() => {
        tl.revert();
        after?.();
      });
      build(tl);
      tl.init(); // paint every first frame now, delayed children included
      tl.play();
    },

    whileVisible(el, start) {
      if (!el) return;
      let running: Revertible[] = [];
      const stop = () => {
        running.forEach((a) => a.revert());
        running = [];
      };
      const io = new IntersectionObserver(([e]) => {
        stop();
        if (e.isIntersecting) running = start();
      });
      io.observe(el);
      track(() => {
        io.disconnect();
        stop();
      });
    },

    scrub(trigger, { start, end, smooth = 0.5 }, update) {
      const state = { p: 0 };
      update(0);
      const tween = gsap.to(state, {
        p: 1,
        ease: "none",
        onUpdate: () => update(state.p),
        scrollTrigger: { trigger, start, end, scrub: smooth },
      });
      track(() => {
        tween.scrollTrigger?.kill();
        tween.kill();
      });
    },

    split(el, params) {
      const s = splitText(el, params);
      let joined = false;
      const join = () => {
        if (joined) return;
        joined = true;
        untrack();
        s.revert();
      };
      const untrack = track(join);
      return { words: [...s.words], chars: [...s.chars], join };
    },

    draw(lines) {
      const drawables = createDrawable(lines);
      // createDrawable leaves dash attributes behind; a reverted line would stay hidden.
      track(() =>
        lines.forEach((line) =>
          ["pathLength", "stroke-dasharray", "stroke-dashoffset"].forEach((a) => line.removeAttribute(a)),
        ),
      );
      return drawables;
    },

    scramble(el, options = {}) {
      if (!el) return;
      const final = el.textContent ?? "";
      const a = animate(el, {
        textContent: scrambleText({ chars: "A-Z0-9#%/", cursor: CURSOR, revealRate: 42, ...options }),
      });
      track(() => {
        a.cancel();
        el.textContent = final;
      });
    },

    count(el, { duration = 1500, delay = 0 } = {}) {
      if (!el) return;
      const final = el.textContent ?? "";
      // A digit straight after a letter is part of a name (F1), not a value.
      const at = (k: number) =>
        final.replace(/(^|[^A-Za-z\d.])(\d[\d,]*(?:\.\d+)?)/g, (_, before: string, n: string) => {
          const decimals = n.split(".")[1]?.length ?? 0;
          return before + (Number(n.replace(/,/g, "")) * k).toFixed(decimals);
        });
      const state = { k: 0 };
      el.textContent = at(0);
      const a = animate(state, {
        k: 1,
        duration,
        delay,
        ease: "outExpo",
        onUpdate: () => {
          el.textContent = at(state.k);
        },
        onComplete: () => {
          el.textContent = final;
        },
      });
      track(() => {
        a.cancel();
        el.textContent = final;
      });
    },
  };

  return { m, destroy: () => [...undo].reverse().forEach((fn) => fn()) };
}

/**
 * Run `choreograph` against `ref` once motion is allowed, and undo all of it
 * on unmount or when the visitor turns reduced motion on. Pass a function
 * defined at module level (or memoised) so it doesn't re-run each render.
 */
export function useMotion(ref: RefObject<HTMLElement | null>, choreograph: (m: Motion) => void) {
  const reduced = usePrefersReducedMotion();
  useLayoutEffect(() => {
    if (reduced || !ref.current) return;
    const { m, destroy } = createMotion(ref.current);
    choreograph(m);
    return destroy;
  }, [ref, reduced, choreograph]);
}
