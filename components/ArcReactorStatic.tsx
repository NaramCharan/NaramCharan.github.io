"use client";

/**
 * The arc reactor as a drawing: the same machine as the 3D one
 * (reactor3d/parts.tsx), at the same proportions. Pure SVG, so it is crisp at
 * any size and needs no WebGL. Used by the reduced-motion hero, the hero's
 * loading frame and the FRIDAY project brief.
 *
 * Coordinates are rounded so server and client agree.
 */

const K = 40.2; // drawing units per scene unit
const TAU = Math.PI * 2;

/** Polar to SVG: 0° is 3 o'clock, 90° is 12 o'clock. `r` in scene units. */
const at = (deg: number, r: number) => {
  const a = (deg * TAU) / 360;
  return `${(100 + Math.cos(a) * r * K).toFixed(2)} ${(100 - Math.sin(a) * r * K).toFixed(2)}`;
};
const px = (r: number) => +(r * K).toFixed(2);

/** Short radial strokes, as one path. */
const spokes = (angles: number[], r0: number, r1: number) => angles.map((a) => `M${at(a, r0)}L${at(a, r1)}`).join("");
const every = (n: number, skip?: (i: number) => boolean) =>
  Array.from({ length: n }, (_, i) => i).filter((i) => !skip?.(i)).map((i) => (i / n) * 360);

const sector = (mid: number, half: number, r0: number, r1: number) =>
  `M${at(mid - half, r0)}L${at(mid - half, r1)}A${px(r1)} ${px(r1)} 0 0 0 ${at(mid + half, r1)}L${at(mid + half, r0)}A${px(r0)} ${px(r0)} 0 0 1 ${at(mid - half, r0)}Z`;

/** Rounded equilateral triangle; `tip` is the angle of its first corner. */
function triangle(r: number, tip: number, corner = 0.1) {
  const v = [0, 1, 2].map((i) => at(tip + i * 120, r).split(" ").map(Number));
  const mix = (a: number[], b: number[]) => a.map((n, i) => (n + (b[i] - n) * corner).toFixed(2)).join(" ");
  return v.map((p, i) => `${i ? "L" : "M"}${mix(p, v[(i + 2) % 3])}Q${p.join(" ")} ${mix(p, v[(i + 1) % 3])}`).join("") + "Z";
}

const COILS = [116, 64, 172, 210, 248, 292, 330, 10].map((mid, i) => {
  const half = i < 2 ? 17.2 : 11;
  const turns = i < 2 ? 17 : 11;
  const pitch = ((half - 1.2) * 2) / turns;
  const wires = Array.from({ length: turns }, (_, t) => mid - half + 1.2 + pitch * (t + 0.5));
  return {
    mid,
    bed: sector(mid, half - 0.6, 1.15, 1.66),
    wires: spokes(wires, 1.16, 1.65),
    shine: spokes(wires.map((a) => a + pitch * 0.16), 1.2, 1.6),
    clamps: spokes([mid - half, mid + half], 1.12, 1.69),
  };
});
const TUBES = [90, 190, 230, 310, 350];
const NODES = [30, 150, 270].map((a) => at(a, 1.24).split(" ").map(Number));
const CENTRE = { transformOrigin: "100px 100px" };

/** Circle around the centre, radius in scene units. */
function Ring({ r, ...rest }: { r: number } & Omit<React.SVGProps<SVGCircleElement>, "r">) {
  return <circle cx="100" cy="100" r={px(r)} fill="none" {...rest} />;
}

export default function ArcReactorStatic() {
  return (
    <div aria-hidden className="relative flex h-full w-full items-center justify-center">
      <svg viewBox="0 0 200 200" className="h-full max-h-[460px] w-full">
        <defs>
          <radialGradient id="ar-core" cx="50%" cy="64%" r="62%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="28%" stopColor="#c9f7fe" />
            <stop offset="70%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#0b7f93" />
          </radialGradient>
          <radialGradient id="ar-glow">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.5" />
            <stop offset="70%" stopColor="#22d3ee" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ar-well">
            <stop offset="55%" stopColor="#0e5566" />
            <stop offset="78%" stopColor="#08303c" />
            <stop offset="100%" stopColor="#051a22" />
          </radialGradient>
          {/* turned metal: light catches two opposite arcs */}
          <linearGradient id="ar-metal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c3d3dc" />
            <stop offset="20%" stopColor="#4b5d69" />
            <stop offset="50%" stopColor="#18242c" />
            <stop offset="80%" stopColor="#2c4653" />
            <stop offset="100%" stopColor="#6fb9c9" />
          </linearGradient>
          <linearGradient id="ar-copper" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f09a5c" />
            <stop offset="60%" stopColor="#c4652a" />
            <stop offset="100%" stopColor="#8d431a" />
          </linearGradient>
        </defs>

        <circle cx="100" cy="100" r="99" fill="url(#ar-glow)" />

        {/* casing: rim, engraved face, light line in its groove */}
        <Ring r={2.29} fill="#0a1218" stroke="url(#ar-metal)" strokeWidth="1.6" />
        <Ring r={2.15} stroke="url(#ar-metal)" strokeWidth="7" />
        <path d={spokes(every(90), 2.1, 2.13)} stroke="#cfe9f2" strokeOpacity="0.7" strokeWidth="0.45" />
        <path d={spokes(every(12), 2.1, 2.16)} stroke="#cfe9f2" strokeWidth="0.6" />
        {every(12).map((a) => {
          const [x, y] = at(a, 2.2).split(" ");
          return <circle key={a} cx={x} cy={y} r="1.1" fill="#0a1218" stroke="#b9cbd5" strokeWidth="0.55" />;
        })}
        <Ring r={2.04} stroke="#22d3ee" strokeWidth="1.3" strokeOpacity="0.95" />
        <Ring r={2.04} stroke="#dffaff" strokeWidth="0.45" />

        {/* vanes */}
        <Ring r={1.87} stroke="#0b151b" strokeWidth="6" />
        <g className="animate-spin-slow" style={CENTRE}>
          <path d={spokes(every(72, (i) => i % 6 === 0), 1.835, 1.905)} stroke="#9db4c0" strokeWidth="1.2" />
          <path d={spokes(every(12), 1.835, 1.905)} stroke="#7de7f5" strokeWidth="1.2" />
        </g>
        <Ring r={1.79} stroke="url(#ar-metal)" strokeWidth="2" />

        {/* well, coils, gas tubes */}
        <Ring r={1.75} fill="url(#ar-well)" />
        {COILS.map((c) => (
          <g key={c.mid}>
            <path d={c.bed} fill="#3a1a09" />
            <path d={c.wires} stroke="url(#ar-copper)" strokeWidth="1.32" />
            <path d={c.shine} stroke="#ffd3a8" strokeOpacity="0.55" strokeWidth="0.3" />
            <path d={c.clamps} stroke="#5d717d" strokeWidth="0.9" />
          </g>
        ))}
        <path d={spokes(TUBES, 1.12, 1.68)} stroke="#0b151b" strokeWidth="4.6" strokeLinecap="round" />
        <path d={spokes(TUBES, 1.17, 1.63)} stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />
        <path d={spokes(TUBES, 1.18, 1.62)} stroke="#eafdff" strokeWidth="0.9" strokeLinecap="round" />
        <path d={spokes(TUBES, 1.13, 1.2) + spokes(TUBES, 1.6, 1.67)} stroke="#a9bcc7" strokeWidth="2.8" />

        {/* inner track, gear collar, dish */}
        <Ring r={1.1} fill="#0c171e" stroke="url(#ar-metal)" strokeWidth="1.8" />
        <Ring r={1.02} stroke="#22d3ee" strokeWidth="1.1" strokeOpacity="0.8" />
        <Ring r={0.95} stroke="url(#ar-metal)" strokeWidth="1.4" />
        {every(24).map((a) => {
          const [x, y] = at(a, 0.87).split(" ");
          return <circle key={a} cx={x} cy={y} r="0.55" fill="#ffb347" />;
        })}
        <g className="animate-spin-rev" style={{ ...CENTRE, animationDuration: "35s" }}>
          <path d={spokes(every(24), 0.64, 0.73)} stroke="#8ba2af" strokeWidth="2.3" />
        </g>
        <Ring r={0.63} fill="#0a1d26" stroke="url(#ar-metal)" strokeWidth="2.4" />
        <Ring r={0.52} stroke="#22d3ee" strokeWidth="0.7" strokeOpacity="0.7" />

        {/* triangle: metal frame, dark channel, gas tube; nodes cap its corners */}
        <g fill="none">
          <path d={triangle(1.13, -90)} stroke="#061016" strokeWidth="8.2" />
          <path d={triangle(1.13, -90)} stroke="url(#ar-metal)" strokeWidth="7" />
          <path d={triangle(1.13, -90)} stroke="#071117" strokeWidth="3.6" />
          <path d={triangle(1.13, -90)} stroke="#22d3ee" strokeWidth="2.6" />
          <path d={triangle(1.13, -90)} stroke="#f1feff" strokeWidth="1.1" />
          <path d={triangle(0.75, -90, 0.08)} stroke="#22d3ee" strokeOpacity="0.75" strokeWidth="0.8" />
        </g>
        {NODES.map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="8.6" fill="#101b22" stroke="url(#ar-metal)" strokeWidth="1.5" />
            <circle cx={x} cy={y} r="5.8" fill="#0b2a35" stroke="#22d3ee" strokeWidth="1.3" />
            <circle cx={x} cy={y} r="2.7" fill="#22d3ee" />
            <circle cx={x} cy={y} r="1.5" fill="#f1feff" />
          </g>
        ))}

        {/* core */}
        <g className="animate-pulse-core" style={CENTRE}>
          <path d={triangle(0.5, 90, 0.08)} fill="#22d3ee" fillOpacity="0.14" stroke="#7de7f5" strokeOpacity="0.6" strokeWidth="0.5" />
          <path d={triangle(0.4, 90, 0.07)} fill="url(#ar-core)" stroke="#eafdff" strokeWidth="0.8" />
          <path d={triangle(0.27, 90, 0.07)} fill="none" stroke="#0b7f93" strokeOpacity="0.5" strokeWidth="0.45" />
          <path d={triangle(0.16, 90, 0.07)} fill="#ffffff" fillOpacity="0.9" />
        </g>
      </svg>
    </div>
  );
}
