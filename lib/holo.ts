/**
 * The five shapes on the Projects stage, each laid out from that project's
 * real data (public/projects/holo.json, built by scripts/build-holo-data.py).
 *
 * One fixed swarm of blocks makes every shape, so a block that is a week of
 * sales in one project is a customer in the next. Pure data: no three.js here.
 *
 * Units: y = 0 is the platform; shapes are about 5 wide and up to 4 tall.
 */

export const BLOCKS = 10368;
/** Order on the page. Shape 0 is the idle ring, so project i is shape i + 1. */
export const SHAPES = ["rsna", "walmart", "churn", "transformer", "scraper"] as const;

export type Shape = {
  /** x, y, z, tone 0..1 (+2 when gold), per block */
  place: Float32Array;
  /** width, height, depth, turn, per block. All zero = not used by this shape. */
  size: Float32Array;
  /** What a block stands for: an index into the source data, or -1. */
  source: Int32Array;
  /** Camera: turn and height angle (radians), then how tall the shape is and how far back its top reaches. */
  view: { yaw: number; pitch: number; top: number; deep: number };
};

type HoloData = {
  xray: { columns: number; rows: number; b64: string };
  sales: { stores: number[]; firstWeek: string; weeks: number; heldOutFrom: number; peak: number; b64: string };
  customers: { b64: string };
  books: { pence: number[]; stars: string; titles: string[] };
};

const TAU = Math.PI * 2;
const deg = (d: number) => (d * Math.PI) / 180;
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Repeatable noise, 0..1. */
export const noise = (i: number, k = 0) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

type Block = [x: number, y: number, z: number, tone: number, w: number, h: number, d: number, turn: number, source: number];

function build(blocks: Block[], view: Shape["view"]): Shape {
  if (blocks.length > BLOCKS) throw new Error(`${blocks.length} blocks, only ${BLOCKS} exist`);
  const used = blocks.length;
  const all = blocks.slice();
  // Spare blocks wait, shrunk to nothing, inside ones that are in use.
  for (let i = used; i < BLOCKS; i++) {
    const [x, y, z] = blocks[Math.floor(noise(i) * used)];
    all.push([x, y, z, 0, 0, 0, 0, 0, -1]);
  }
  // Sorted left to right (loosely), so neighbours travel together between shapes.
  const order = all.map((b, i) => [b[0] + noise(i, 3) * 0.5, i]).sort((p, q) => p[0] - q[0]);
  const shape: Shape = { place: new Float32Array(BLOCKS * 4), size: new Float32Array(BLOCKS * 4), source: new Int32Array(BLOCKS), view };
  order.forEach(([, from], to) => {
    const b = all[from];
    shape.place.set([b[0], b[1], b[2], b[3]], to * 4);
    shape.size.set([b[4], b[5], b[6], b[7]], to * 4);
    shape.source[to] = b[8];
  });
  return shape;
}

/** Idle: the swarm lies in the platform's channel, waiting. */
function ring(): Shape {
  const blocks = Array.from({ length: BLOCKS }, (_, i): Block => {
    const a = (i / BLOCKS) * TAU * 6;
    const r = 1.75 + noise(i) * 0.6;
    return [Math.cos(a) * r, 0.03 + noise(i, 1) * 0.06, Math.sin(a) * r, noise(i, 2) * 0.25, 0.034, 0.034, 0.034, a, -1];
  });
  return build(blocks, { yaw: 0, pitch: deg(20), top: 3.4, deep: 0 });
}

/** The radiograph in relief: the brighter the point, the further it stands out. */
function xray({ columns, rows, b64 }: HoloData["xray"]): Shape {
  const pitch = 0.042;
  const blocks: Block[] = [];
  bytes(b64).forEach((v, i) => {
    if (!v) return;
    const tone = (v - 1) / 254;
    const depth = 0.05 + tone * 0.62;
    const x = ((i % columns) - (columns - 1) / 2) * pitch;
    const y = 0.16 + (rows - 1 - Math.floor(i / columns)) * pitch;
    blocks.push([x, y, depth / 2 - 0.3, tone, pitch * 0.9, pitch * 0.9, depth, 0, i]);
  });
  return build(blocks, { yaw: deg(-24), pitch: deg(5), top: 4.25, deep: 0 });
}

/** 45 stores deep, 143 weeks wide, sales tall. Gold: the weeks held out for the forecast. */
function sales({ stores, weeks, heldOutFrom, b64 }: HoloData["sales"]): Shape {
  const values = new Uint16Array(bytes(b64).buffer);
  const blocks = Array.from(values, (v, i): Block => {
    const week = i % weeks;
    const store = Math.floor(i / weeks);
    const level = v / 65535;
    const h = 0.02 + level * 2.4;
    return [
      (week - (weeks - 1) / 2) * 0.0315,
      h / 2 + 0.03,
      ((stores.length - 1) / 2 - store) * 0.056,
      0.12 + level * 0.88 + (week >= heldOutFrom ? 2 : 0),
      0.026, h, 0.042, 0, i,
    ];
  });
  return build(blocks, { yaw: deg(-34), pitch: deg(27), top: 2.5, deep: 1.2 });
}

const MONTHS = 32; // the last column holds everyone at 31 months or more

/** Every customer, stacked by months with the company. The gold ones left. */
function customers({ b64 }: HoloData["customers"]): Shape {
  const wide = 3;
  const deep = 5;
  const cell = 0.047;
  const stayed = new Array(MONTHS).fill(0);
  const left = new Array(MONTHS).fill(0);
  const all = Array.from(bytes(b64), (v) => ({ month: Math.min(MONTHS - 1, v & 127), gone: v > 127 }));
  const layers = new Array(MONTHS).fill(0);
  all.forEach((c) => !c.gone && layers[c.month]++);
  const blocks = all.map(({ month, gone }, i): Block => {
    const n = gone ? left[month]++ : stayed[month]++;
    const layer = Math.floor(n / (wide * deep));
    const spot = n % (wide * deep);
    let x = (month - (MONTHS - 1) / 2) * 0.148 + ((spot % wide) - (wide - 1) / 2) * cell;
    let z = (Math.floor(spot / wide) - (deep - 1) / 2) * cell;
    let y = 0.05 + layer * cell;
    if (gone) {
      // Leavers lift off the top of their month and drift apart as they rise.
      const rise = layer + noise(i) * 0.9;
      y = 0.14 + Math.ceil(layers[month] / (wide * deep)) * cell + rise * cell * (1.25 + rise * 0.045);
      x += (noise(i, 1) - 0.5) * 0.034 * rise;
      z += (noise(i, 2) - 0.5) * 0.05 * rise;
    }
    return [x, y, z, gone ? 2.7 : 0.18 + (layer / 24) * 0.55, 0.041, 0.041, 0.041, 0, i];
  });
  return build(blocks, { yaw: deg(26), pitch: deg(13), top: 3.7, deep: 0 });
}

const CONTEXT = 32;
const LAYERS = 4;
const HEADS = 4;

/** Which characters may look at which: 4 blocks of 4 heads, each a 32 x 32 triangle. */
function attention(): Shape {
  const cell = 0.052;
  const plate = CONTEXT * cell;
  const step = plate + 0.16;
  const blocks: Block[] = [];
  for (let layer = 0; layer < LAYERS; layer++)
    for (let head = 0; head < HEADS; head++)
      for (let row = 0; row < CONTEXT; row++)
        for (let col = 0; col <= row; col++)
          blocks.push([
            ((head % 2) - 0.5) * step + (col - (CONTEXT - 1) / 2) * cell,
            0.36 + layer * 1.02,
            (Math.floor(head / 2) - 0.5) * step + (row - (CONTEXT - 1) / 2) * cell,
            col === row ? 0.95 : 0.12 + (col / CONTEXT) * 0.38,
            cell * 0.84, 0.045, cell * 0.84, 0,
            ((layer * HEADS + head) * CONTEXT + row) * CONTEXT + col,
          ]);
  // The rest are the 32 characters themselves, running up behind every block.
  const strands = BLOCKS - blocks.length;
  for (let i = 0; i < strands; i++) {
    const strand = i % CONTEXT;
    blocks.push([
      ((strand - (CONTEXT - 1) / 2) / CONTEXT) * (step + plate),
      0.06 + (Math.floor(i / CONTEXT) / (strands / CONTEXT)) * 3.7,
      -step / 2 - plate / 2 - 0.12,
      0.3, 0.016, 0.05, 0.016, 0, -1,
    ]);
  }
  return build(blocks, { yaw: deg(-32), pitch: deg(27), top: 3.7, deep: 1.6 });
}

const FLOORS = 10;

/** A library of every book collected, in the order it was found. Height is price; gold has five stars. */
function library({ pence, stars }: HoloData["books"]): Shape {
  const perFloor = Math.ceil(pence.length / FLOORS);
  const highest = Math.max(...pence);
  const radius = 1.42;
  const rise = 0.41;
  const blocks = pence.map((p, i): Block => {
    const floor = FLOORS - 1 - Math.floor(i / perFloor);
    const a = ((i % perFloor) / perFloor) * TAU;
    const h = 0.09 + (p / highest) * 0.25;
    const gold = stars[i] === "5";
    return [
      Math.sin(a) * radius, 0.1 + floor * rise + h / 2, Math.cos(a) * radius,
      (gold ? 2 : 0) + 0.15 + noise(i) * 0.6,
      0.066 + noise(i, 1) * 0.016, h, 0.3, a, i,
    ];
  });
  const spare = BLOCKS - blocks.length;
  const perShelf = Math.floor(spare / (FLOORS + 1) / 3);
  for (let i = 0; i < perShelf * 3 * (FLOORS + 1); i++) {
    const a = ((i % perShelf) / perShelf) * TAU;
    const lane = Math.floor(i / perShelf) % 3;
    const r = 1.29 + lane * 0.13;
    blocks.push([
      Math.sin(a) * r, 0.082 + Math.floor(i / perShelf / 3) * rise, Math.cos(a) * r,
      lane === 2 ? 0.5 : 0.05, (TAU * r) / perShelf - 0.003, 0.018, 0.124, a, -1,
    ]);
  }
  return build(blocks, { yaw: 0, pitch: deg(13), top: 4.3, deep: 1.4 });
}

const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1e3)}K`);

/** Plain words for one block, shown while the pointer is on it. */
function readouts(data: HoloData): ((i: number) => string)[] {
  const sold = new Uint16Array(bytes(data.sales.b64).buffer);
  const people = bytes(data.customers.b64);
  return [
    () => "",
    () => "",
    (i) => {
      const { stores, weeks, heldOutFrom, firstWeek, peak } = data.sales;
      const week = new Date(`${firstWeek}T00:00:00Z`);
      week.setUTCDate(week.getUTCDate() + (i % weeks) * 7);
      const date = week.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
      return `Store ${stores[Math.floor(i / weeks)]}, week of ${date}: ${money((sold[i] / 65535) * peak)}${i % weeks >= heldOutFrom ? " (forecast week)" : ""}`;
    },
    (i) => {
      const months = people[i] & 127;
      return `${months} month${months === 1 ? "" : "s"} with the company, ${people[i] > 127 ? "left" : "stayed"}`;
    },
    (i) => {
      const plate = Math.floor(i / CONTEXT / CONTEXT);
      const row = Math.floor(i / CONTEXT) % CONTEXT;
      return `Block ${Math.floor(plate / HEADS) + 1}, head ${(plate % HEADS) + 1}: character ${row + 1} looks at ${(i % CONTEXT) + 1}`;
    },
    (i) => `${data.books.titles[i]}: £${(data.books.pence[i] / 100).toFixed(2)}, ${data.books.stars[i]}★`,
  ];
}

export async function loadHolo() {
  const response = await fetch("/projects/holo.json");
  if (!response.ok) throw new Error(`holo.json: ${response.status}`);
  const data: HoloData = await response.json();
  return {
    shapes: [ring(), xray(data.xray), sales(data.sales), customers(data.customers), attention(), library(data.books)],
    readouts: readouts(data),
  };
}
