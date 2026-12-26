import { projects } from "@/lib/content";

/**
 * The instrument dial around the hero name: a tick ring with a second hand,
 * and one outer arc per project (gold = deployed). It closes into the arc
 * reactor as the visitor scrolls.
 *
 * Markup only. globals.css fills it with ticks from the first paint on and turns
 * the hand; IntroDashboard winds it down with the scroll. Coordinates are
 * rounded so server and client agree.
 *
 * It turns with the scroll, so it has a layer of its own that is only moved,
 * and its lines are see-through by `stroke-opacity`: `opacity` on a group makes
 * the browser compose each one apart, 120 times a frame.
 */
const TICKS = 120;
const STEP = 360 / TICKS;
const TRAIL = 18;
const R = 190;
const GAP = 5;

const arcs = projects.map((p, i) => {
  const span = 360 / projects.length;
  const point = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(R * Math.cos(a)).toFixed(2)} ${(R * Math.sin(a)).toFixed(2)}`;
  };
  return {
    id: p.id,
    live: !!p.demo,
    d: `M${point(i * span + GAP / 2)} A${R} ${R} 0 0 1 ${point((i + 1) * span - GAP / 2)}`,
  };
});

export default function HeroDial() {
  return (
    <div aria-hidden className="hd-frame pointer-events-none absolute inset-0 flex items-center justify-center">
      <svg viewBox="-200 -200 400 400" className="hd-dial will-change-transform size-[clamp(620px,80vh,700px)] shrink-0 overflow-visible">
        <g fill="none" strokeLinecap="round">
          {arcs.map((a, i) => (
            <path
              key={a.id}
              className="hd-arc"
              pathLength={1}
              style={{ "--i": i } as React.CSSProperties}
              d={a.d}
              stroke={a.live ? "var(--color-gold)" : "var(--color-cyan)"}
              strokeWidth={a.live ? 2.4 : 1.6}
              strokeOpacity={a.live ? 0.95 : 0.6}
            />
          ))}
        </g>
        <g stroke="var(--color-cyan)" strokeWidth="0.8">
          {Array.from({ length: TICKS }, (_, i) => (
            <g key={i} transform={`rotate(${i * STEP})`} style={{ "--i": i } as React.CSSProperties} strokeOpacity={i % 10 === 0 ? 0.7 : 0.32}>
              <line className="hd-tick" y1="-182" y2={i % 10 === 0 ? "-171" : "-176"} />
            </g>
          ))}
        </g>
        {/* The second hand: a lit run of ticks that steps round the ring. */}
        <g className="hd-hand" stroke="var(--color-cyan-bright)" strokeWidth="1.1">
          {Array.from({ length: TRAIL }, (_, i) => (
            <line
              key={i}
              y1="-183"
              y2={i === 0 ? "-168" : "-174"}
              transform={`rotate(${-i * STEP})`}
              stroke={i === 0 ? "var(--color-gold)" : undefined}
              strokeOpacity={((1 - i / TRAIL) ** 1.6).toFixed(3)}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}
