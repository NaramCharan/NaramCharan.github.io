/**
 * Retakes the pictures in public/stills from the live 3D scenes. Run it by hand
 * after changing a scene, on a Mac with a GPU: `node scripts/make-stills.mjs`,
 * or only some of them: `node scripts/make-stills.mjs reactor projects`
 * (groups: projects, which includes the skill emblems, reactor, conduit, projector).
 *
 * It copies the project to a temporary folder, adds a few hooks to that copy
 * (reach the scenes, render sharper, hold the reactor lit and level), runs it,
 * photographs every scene and writes small see-through WebP files.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = join(ROOT, "public/stills");
const PORT = 3105;
const URL_ = `http://127.0.0.1:${PORT}/`;
const PAGE = [5, 8, 15]; // #05080f
const BLACK = [0, 0, 0];

/* ── the copy ── */
const copy = mkdtempSync(join(tmpdir(), "stills-"));
for (const name of readdirSync(ROOT)) if (!/^(\.git|\.next|out|test-results|playwright-report)$/.test(name)) execFileSync("cp", ["-cR", join(ROOT, name), copy]);
const hook = (file, find, add) => {
  const path = join(copy, file);
  const code = readFileSync(path, "utf8");
  if (!code.includes(find)) throw new Error(`${file} has changed: "${find}" is not there any more`);
  writeFileSync(path, code.replace(find, add));
};
const G = "(globalThis as any)";
const WARM = "  const [studio, setStudio] = useState(false);";
hook("components/three/Warm.tsx", WARM, `${WARM}\n  useEffect(() => void (${G}.__stages ??= []).push({ gl, scene, camera, composer }), [gl, scene, camera, composer]);`);
hook("components/three/effort.ts", "export function useSharpness(best: number) {", `export function useSharpness(best: number) {\n  best = ${G}.__sharp ?? best;`);
hook("components/reactor3d/Reactor3D.tsx", "const t = state.clock.elapsedTime;", `const t = ${G}.__whole ? 0 : state.clock.elapsedTime;`);
hook(
  "components/reactor3d/Reactor3D.tsx",
  "    if (root.current) {\n",
  `    if (${G}.__whole && root.current) {
      const on = { bezel, vanes, housing, coils, tubes, collar, frame, nodes, core, arms, root };
      ${G}.__parts = Object.fromEntries(Object.entries(on).map(([name, ref]) => [name, ref.current]));
      root.current.scale.setScalar(1);
      root.current.position.set(0, 0, 0);
      root.current.rotation.set(0, 0, 0);
    } else if (root.current) {\n`,
);

/* ── the camera ── */
const image = async (url) => {
  const { data, info } = await sharp(Buffer.from(url.split(",")[1], "base64")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

async function open(viewport, deviceScaleFactor, still, globals) {
  const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport, deviceScaleFactor, reducedMotion: still ? "reduce" : "no-preference" });
  await page.addInitScript((values) => Object.assign(globalThis, values), globals);
  await page.goto(URL_, { waitUntil: "load", timeout: 90_000 });
  await page.waitForTimeout(2500);
  return { page, close: () => browser.close() };
}

/** What the canvas inside `selector` shows, from a frame drawn just now. */
async function photograph(page, selector) {
  const find = (sel) => (globalThis.__stages ?? []).find((s) => s.gl.domElement.isConnected && s.gl.domElement.closest(sel));
  await page.waitForFunction(find, selector, { timeout: 30_000 });
  await page.waitForTimeout(5000);
  return image(
    await page.evaluate((sel) => {
      const stage = globalThis.__stages.find((s) => s.gl.domElement.isConnected && s.gl.domElement.closest(sel));
      stage.composer.current.render(0);
      return stage.gl.domElement.toDataURL("image/png");
    }, selector),
  );
}

/** Clear wherever there is no light over `ground`. `solid` marks what hides the layer below even where it is dark. */
function cutOut({ data, width, height }, ground, solid) {
  const cut = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    let a = Math.max(0, ...ground.map((g, k) => (data[i + k] - g) / (255 - g)));
    if (solid) a = Math.max(a, Math.min(1, (Math.min(solid.data[i], solid.data[i + 1], solid.data[i + 2]) / 255 - 0.2) / 0.5));
    if (a < 1.5 / 255) continue;
    ground.forEach((g, k) => (cut[i + k] = Math.min(255, Math.max(0, Math.round((data[i + k] - (1 - a) * g) / a)))));
    cut[i + 3] = Math.round(a * 255);
  }
  return { data: cut, width, height };
}

/** Its left and right ends fade out, so a screen wider than the picture shows no edge. */
function fadeEnds(picture, share) {
  const { data, width } = picture;
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % width;
    const t = Math.min(1, Math.min(x, width - 1 - x) / (width * share));
    data[i + 3] = Math.round(data[i + 3] * t * t * (3 - 2 * t));
  }
  return picture;
}

async function save(name, { data, width, height }, to, quality, box) {
  let picture = sharp(data, { raw: { width, height, channels: 4 } });
  if (box) picture = picture.extract(box);
  const small = await picture.resize({ width: to, kernel: "lanczos3" }).png().toBuffer();
  const { size } = await sharp(small).webp({ quality, alphaQuality: 85, effort: 6, smartSubsample: true }).toFile(join(OUT, `${name}.webp`));
  console.log(name.padEnd(20), `${Math.round(size / 1024)} KB`);
}
const middle = ({ width, height }, share) => ({ left: Math.round((width * (1 - share)) / 2), top: 0, width: Math.round(width * share), height });

/* ── the pictures ── */
async function projectsAndEmblems() {
  const { page, close } = await open({ width: 390, height: 844 }, 3, true, { __sharp: 3 });
  for (const id of await page.$$eval("[data-holo]", (slots) => slots.map((slot) => slot.dataset.holo))) {
    await page.evaluate((name) => {
      const slot = document.querySelector(`[data-holo="${name}"]`);
      scrollTo({ top: scrollY + slot.getBoundingClientRect().top - 200, behavior: "instant" });
    }, id);
    await save(`project-${id}`, cutOut(await photograph(page, ".holo-stage"), PAGE), 780, 60);
  }
  for (let i = 0; i < 80 && (await page.locator("[data-emblem][data-live]").count()) < 4; i++) {
    await page.locator("[data-emblem]").nth(i % 4).evaluate((emblem) => emblem.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(500);
  }
  for (const [name, url] of await page.$$eval("[data-emblem]", (all) => all.map((e) => [e.dataset.emblem, e.querySelector("canvas").toDataURL("image/png")])))
    await save(`emblem-${name}`, await image(url), 400, 74);
  await close();
}

/** On phones the root plate and the hub have one size, and so do they on tablets: two views fit every width. */
async function machines(viewport, suffix, conduit, projector) {
  const { page, close } = await open(viewport, 2, true, { __sharp: 2.5 });
  if (conduit) {
    await page.locator("[data-hub]").evaluate((hub) => hub.scrollIntoView({ block: "center", behavior: "instant" }));
    const picture = await photograph(page, "[data-tree]");
    await save(`conduit${suffix}`, picture, conduit.to, 74, middle(picture, conduit.share));
  }
  if (projector) {
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await save(`projector${suffix}`, fadeEnds(cutOut(await photograph(page, "#contact"), BLACK), 0.06), projector.to, projector.quality);
  }
  await close();
}

/** The hero's reactor in the four layers that components/PhoneReactor.tsx puts together. */
async function reactor() {
  const { page, close } = await open({ width: 1400, height: 1500 }, 1, false, { __sharp: 1, __whole: true, __pin: 1 });
  await page.evaluate(() => scrollTo({ top: 300, behavior: "instant" }));
  const shows = () => globalThis.__parts && document.querySelector("#top canvas[data-engine]")?.closest(".transition-opacity:not(.opacity-0)");
  await page.waitForFunction(shows, null, { timeout: 30_000 });
  await page.evaluate(() => scrollTo({ top: 500, behavior: "instant" }));
  await page.waitForTimeout(2500);
  const pictures = await page.evaluate(() => {
    const { gl, scene, composer } = globalThis.__stages[0];
    const { root, arms, ...parts } = globalThis.__parts;
    const layers = { casing: ["bezel", "vanes"], well: ["housing"], coils: ["coils", "tubes"], core: ["collar", "frame", "nodes", "core"] };
    const haze = root.children.find((o) => o.isMesh);
    const shoot = () => (composer.current.render(0), gl.domElement.toDataURL("image/png"));
    const meshes = (names) => {
      const found = [];
      names.forEach((name) => parts[name].traverse((o) => o.isMesh && found.push(o)));
      return found;
    };
    arms.visible = false;
    scene.background.setRGB(0, 0, 0);
    scene.fog = null;
    gl.shadowMap.autoUpdate = true;
    composer.current.passes.forEach((pass) => pass.effects?.forEach((effect) => effect.uniforms.get("box")?.value.set(0.5, 0.5, 0, 0))); // no dark corners
    return Object.entries(layers).map(([name, own]) => {
      const undo = [];
      const wear = (o, change) => {
        const { material } = o;
        change((o.material = material.clone()));
        undo.push(() => (o.material = material));
      };
      const others = Object.keys(parts).filter((part) => !own.includes(part));
      // The other layers leave the picture but keep throwing their shadows on this one.
      meshes(others).forEach((o) => wear(o, (m) => Object.assign(m, { colorWrite: false, depthWrite: false })));
      haze.visible = name === "core";
      const picture = shoot();
      // Its solid parts in flat white, just too dim to glow.
      haze.visible = false;
      others.forEach((part) => (parts[part].visible = false));
      const clear = meshes(own).filter((o) => o.material.transparent);
      clear.forEach((o) => (o.visible = false));
      meshes(own).filter((o) => o.material.emissive).forEach((o) =>
        wear(o, (m) => {
          m.color.setRGB(0, 0, 0);
          m.emissive.setRGB(0.9, 0.9, 0.9);
          Object.assign(m, { emissiveIntensity: 1, emissiveMap: null, envMapIntensity: 0 });
        }),
      );
      const solid = shoot();
      [...undo].reverse().forEach((back) => back());
      clear.forEach((o) => (o.visible = true));
      others.forEach((part) => (parts[part].visible = true));
      return [name, picture, solid];
    });
  });
  // A square of 78.7% of the stage's height round the reactor's middle: PhoneReactor's box.
  const box = { left: 110, top: 88, width: 1180, height: 1180 };
  for (const [name, picture, solid] of pictures) await save(`reactor-${name}`, cutOut(await image(picture), BLACK, await image(solid)), 900, 78, box);
  await close();
}

const groups = process.argv.slice(2);
const wanted = (group) => !groups.length || groups.includes(group);
const answers = () => fetch(URL_).then((r) => r.ok, () => false);
let server;
try {
  // Next may stop once, just after its first start in a new folder, to show a reminder: wait until it stays up.
  for (let up = 0, tries = 0; up < 3; tries++) {
    if (tries > 60) throw new Error("the temporary copy did not start");
    if (!server || server.exitCode !== null) server = spawn("npx", ["next", "dev", "-p", String(PORT), "-H", "127.0.0.1"], { cwd: copy, stdio: "ignore", detached: true });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    up = (await answers()) ? up + 1 : 0;
  }
  const phone = { width: 430, height: 900 };
  const tablet = { width: 820, height: 1100 };
  await Promise.all([
    wanted("projects") && projectsAndEmblems(),
    wanted("reactor") && reactor(),
    wanted("conduit") && machines({ width: 620, height: 900 }, "", { to: 880, share: 440 / 578 }),
    wanted("projector") && machines(phone, "", undefined, { to: 860, quality: 66 }),
    wanted("conduit") && machines(tablet, "-wide", { to: 1160, share: 580 / 770 }),
    wanted("projector") && machines(tablet, "-wide", undefined, { to: 1480, quality: 62 }),
  ]);
} finally {
  if (server?.exitCode === null) process.kill(-server.pid);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  rmSync(copy, { recursive: true, force: true });
}
