"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

/** One 3D unit is 100 CSS pixels, so profiles in parts.ts read as pixels / 100. */
export const PX = 100;

type Point = { x: number; y: number };
export type Layout = {
  /** The canvas: only as wide as the machine and its glow. x = 0 is its centre, y = 0 its top edge. */
  width: number;
  height: number;
  /** Centre and size of the plate behind the root label. */
  root: Point & { w: number; h: number };
  hub: Point & { r: number };
  /** Top centre of each branch header the light has to reach. */
  ports: Point[];
};

/** Layout position, ignoring the transforms that entrances put on elements. */
function place(el: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let at: HTMLElement | null = el; at; at = at.offsetParent as HTMLElement | null) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/**
 * The page decides where things go and the 3D follows: this reads the root
 * plate, the hub and the branch headers, and reads them again when they move.
 */
export function useLayout(host: RefObject<HTMLElement | null>) {
  const [layout, setLayout] = useState<Layout | null>(null);
  useLayoutEffect(() => {
    const canvas = host.current;
    const tree = canvas?.closest<HTMLElement>("[data-tree]");
    const root = tree?.querySelector<HTMLElement>("[data-root]");
    const hub = tree?.querySelector<HTMLElement>("[data-hub]");
    const heads = [...(tree?.querySelectorAll<HTMLElement>("[data-head]") ?? [])];
    if (!canvas || !root || !hub || !heads.length) return;

    const measure = () => {
      const frame = place(canvas);
      const at = (el: HTMLElement) => {
        const b = place(el);
        return { x: (b.x + b.w / 2 - frame.x - frame.w / 2) / PX, y: (frame.y - b.y) / PX, w: b.w / PX, h: b.h / PX };
      };
      const r = at(root);
      const h = at(hub);
      const ports = heads.map(at).map(({ x, y }) => ({ x, y }));
      // Stacked branches: only the first header is under the conduit.
      const docks = ports.every((p) => p.y === ports[0].y) ? ports : ports.slice(0, 1);
      const half = Math.max(2.7, ...docks.map((p) => Math.abs(p.x))) + 1.36; // the light has faded out by then
      const next: Layout = {
        width: Math.min(frame.w, 2 * Math.round(half * PX)) / PX,
        height: frame.h / PX,
        root: { ...r, y: r.y - r.h / 2 },
        hub: { x: h.x, y: h.y - h.h / 2, r: h.w / 2 },
        ports: docks,
      };
      setLayout((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    [canvas, root, hub, ...heads].forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, [host]);
  return layout;
}
