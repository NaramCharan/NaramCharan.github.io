"use client";

import { useEffect, useState, type RefObject } from "react";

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

/**
 * When a 3D stage should exist and when it should draw. `mounted` turns true
 * once, a screen before the visitor arrives, so three.js and the scene are
 * never paid for by someone who doesn't scroll that far; it stays false
 * without a GPU to draw it (`unsupported`), and the section must read fine that way.
 * `visible` follows the screen: pass it to `frameloop`.
 */
export function useStage(ref: RefObject<Element | null>) {
  const [mounted, setMounted] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        if (hasGpu()) setMounted(true);
        else setUnsupported(true);
      },
      { rootMargin: "100% 0px" },
    );
    const on = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "80px 0px" });
    near.observe(el);
    on.observe(el);
    return () => {
      near.disconnect();
      on.disconnect();
    };
  }, [ref]);
  return { mounted, visible, unsupported };
}
