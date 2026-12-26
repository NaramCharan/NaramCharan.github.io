import type { CSSProperties } from "react";
import Still from "./Still";

/** 0 to 1 while the scroll goes from `from` to `to`, slowing down at the end, for use in calc(). */
const during = (from: number, to: number) => ({ "--k": `clamp(0, (var(--p, 0) - ${from}) / ${(to - from).toFixed(2)}, 1)`, "--e": "calc(var(--k) * (2 - var(--k)))" });

/** Where each layer starts from: its window of the scroll, then offset in %, turn in degrees and size. */
const LAYERS = [
  { name: "casing", from: 0.3, to: 0.47, x: -70, y: -35, turn: -150, size: 0.6 },
  { name: "well", from: 0.38, to: 0.55, x: 65, y: 40, turn: 120, size: 0.55 },
  { name: "coils", from: 0.43, to: 0.66, x: 0, y: 0, turn: 100, size: 1.9 },
  { name: "core", from: 0.54, to: 0.72, x: 0, y: 0, turn: -140, size: 0.1 },
];

/**
 * The hero's reactor on a phone: the 3D one photographed in four layers, which
 * fly in, lock together and light up over the same stretch of the scroll. Only
 * transforms and opacity change, so the phone just moves four pictures. `--p`
 * comes from IntroDashboard. The numbers match reactor3d/Reactor3D.tsx, so
 * with `everywhere` it can also stand in for that one on a larger screen.
 */
export default function PhoneReactor({ everywhere }: { everywhere: boolean }) {
  return (
    <div
      className={`absolute top-[45%] left-1/2 aspect-square w-[78.7svh] will-change-transform [--rise:14.1svh] [--shrink:0.42] sm:[--rise:11.3svh] sm:[--shrink:0.26] ${everywhere ? "" : "hidden stills:block"}`}
      style={{ ...during(0.8, 0.96), transform: "translate(-50%, calc(-50% - var(--e) * var(--rise))) scale(calc(1 - var(--e) * var(--shrink)))" } as CSSProperties}
    >
      {LAYERS.map(({ name, from, to, x, y, turn, size }) => (
        <div
          key={name}
          className="absolute inset-0 will-change-[transform,opacity]"
          style={
            {
              ...during(from, to),
              "--off": "calc(1 - var(--e))",
              "--lit": "clamp(0, (var(--p, 0) - 0.66) / 0.12, 1)",
              transform: `translate(calc(var(--off) * ${x}%), calc(var(--off) * ${y}%)) rotate(calc(var(--off) * ${turn}deg)) scale(calc(1 - var(--off) * ${1 - size}))`,
              opacity: "calc(min(1, var(--k) * 4) * (0.45 + var(--lit) * 0.55))",
            } as CSSProperties
          }
        >
          <Still name={`reactor-${name}`} className="size-full" />
        </div>
      ))}
      {/* the flash as it lights */}
      <div
        className="absolute inset-0 bg-[radial-gradient(closest-side,rgba(125,231,245,0.55),rgba(34,211,238,0.18)_45%,transparent)] will-change-[opacity]"
        style={{ "--k": "clamp(0, (var(--p, 0) - 0.66) / 0.16, 1)", opacity: "calc(var(--k) * (1 - var(--k)) * 3.2)" } as CSSProperties}
      />
    </div>
  );
}
