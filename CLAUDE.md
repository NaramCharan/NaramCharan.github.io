@AGENTS.md

# Project Memory — JARVIS Portfolio (Naram Charan)

> Living context for this repo. Update as the build evolves.

## What this is
A premium, "$10K-tier" personal portfolio for **Naram Charan** — a 3rd-year CS/AI
student (Iron Man fan → ML obsession). Themed as Tony Stark's **JARVIS / Mark 42
hologram-blue HUD**, but functions as a real, content-complete portfolio. All
content is REAL, sourced from naramcharan.me.

## Stack & conventions
- **Next.js 16 (App Router, Turbopack)** + TypeScript + **Tailwind CSS v4**
  (CSS-first: tokens live in `@theme` in `app/globals.css`, no tailwind.config).
- **Three.js / React-Three-Fiber + drei + postprocessing (Bloom)** power the hero's
  3D arc reactor (Avengers / Mark VI triangular core design); **GSAP + ScrollTrigger** scrubs both the WebGL progress and the DOM
  overlays; **Framer Motion** for the rest of the UI. The reduced-motion hero fallback and shimmer are
  the matching pure-SVG `ArcReactorStatic`.
- Static-export friendly. `npm run dev` → http://localhost:3000. `npm run build` must pass.
- AGENTS.md rule: this is a modified Next.js — check `node_modules/next/dist/docs/` before
  using unfamiliar APIs.

## Design system (locked)
- **Theme:** OLED black-navy `#05080F` base, cyan `#22D3EE` HUD lines, gold `#FFB23E`
  accents. 3–4 colors only. Tokens in `app/globals.css` `@theme`.
- **Typography (chosen, NOT Inter/Roboto):** Space Grotesk (display/headings) +
  Sora (body) + JetBrains Mono (HUD readouts). **Self-hosted** via `next/font/local`
  from `app/fonts/` (latin variable woff2 from @fontsource-variable, OFL-1.1 licence
  files alongside) — NOT next/font/google, whose build-time fetch failed the Pages
  deploy twice (2026-10). Builds need no network for fonts. Headings auto-use display face via
  global `h1–h4` rule. Font vars: `--font-display`, `--font-body`, `--font-mono-face`.
- **Motion language:** one easing curve `EASE = [0.16,1,0.3,1]` in `lib/motion.ts`
  (helpers `enter()` / `reveal()`). Section reveals use a clip-wipe rule line.
- **A11y:** muted text lifted to `#a8c6d2` for WCAG AA; skip link, focus rings,
  `prefers-reduced-motion` honored globally (CSS) + per-component (`lib/useReducedMotion.ts`).

## Architecture
- `lib/content.ts` — **single source of truth** for ALL portfolio data (profile,
  stats, projects, skillSystems, education, certs, contact). Edit content here.
- `lib/motion.ts` — shared easing + reveal helpers.
- `lib/useMotion.ts` — the anime.js motion hook every section uses (see "Motion system").
- `lib/useReducedMotion.ts` — SSR-safe reduced-motion hook.
- `app/page.tsx` order: Navbar → main[ IntroDashboard, StatsBar, Projects, Skills,
  About, HowIThink, Contact ]. (HudFrame + CircuitConduit removed 2026-08-10 —
  decorative chrome, cut to reduce on-screen clutter. Files kept on disk.) (No separate Hero/boot gate — IntroDashboard
  IS the hero.)

### Key components
- `Navbar.tsx` — scroll-aware sticky nav: top scroll-progress line, reveals after
  hero, active-section tracking (IntersectionObserver) with animated `layoutId`
  indicator, gold RESUME button. Wired in `app/page.tsx`.
- `IntroDashboard.tsx` — **the hero**: pinned `h-[320vh]` track + sticky `h-dvh`
  stage. The 3D reactor is `reactor3d/HeroCanvas` (WebGL, absolute inset-0). A GSAP
  timeline scrubbed on the same `#top` track drives the **DOM overlays** in lockstep:
  **A 0–28%** at-rest identity block (2026-07-03 recruiter-first pass: "Welcome to
  the world," is a small eyebrow; NAME at headline scale + readable role line with
  gold OPEN TO INTERNSHIPS + "LET'S DIVE IN", all in flow so nothing overlaps;
  drifts out on scroll); **B 28–74%** the 3D assembly (owned by the canvas) +
  streaming code columns; **C 74–100%** status → name → SPECIALIZING IN → tagline
  "types" on (clip-path wipe + caret, caret hidden outside its 0.85–0.96 window) →
  CTAs (View Projects + a gold "Live Demo" to the first project with a `demo`; segment A
  links it too; both carry `demoWait`, the measured wake-up time); 2 HUD panels stagger in — `HeroHud.tsx` (anime.js, 2026-10): PROJECTS BUILT
  build log (count-up + one MK tag per project, gold = has `demo`, looping scanner sweep)
  and DEPLOYED ONLINE segmented ring (one arc per project, gold sonar ping), each wired to
  the reactor rim by a drawn conduit with a travelling packet. Replays on entering
  `data-seg="c"` (MutationObserver on #top), reverted on leaving; markup = final state. The canvas is wrapped in a div with
  `opacity: calc(0.25 + var(--p)*6)` — scattered parts stay faint at rest so they
  can't glint over the identity text (GSAP can't target the canvas: it mounts after
  the timeline is built). Navbar is ALWAYS visible now (no scroll gate) — the
  RESUME button must be reachable without scrolling. Timeline tween positions
  are in scroll-fraction terms padded to ~1 (`tl.to({},{duration:.001},1)`) so
  position ≈ scroll progress. `.from()` immediateRender hides identity at load; DOM
  renders the FINAL readable state (SSR/SEO safe). **Reduced motion** skips WebGL
  entirely → static `ArcReactorStatic` + all content shown. (History: framer
  `useScroll` and anime.js `onScroll` did NOT track on this page; GSAP ScrollTrigger
  works.) **Reactor-first (2026-10, user decision):** the homepage hero has ONE
  3D sequence — the arc reactor. The 3D helmet briefly led this hero (scroll-built,
  track 260vh) but was removed so visitors reach projects faster and the palette stays
  cyan/gold. Track is back to 180vh, the
  welcome block is centred (fades at 0.15), and there is no opening lock-on overlay.
  Don't add more 3D to the hero without asking. The helmet DOES appear once on the
  homepage — in the Origin Story (see `About.tsx`), at the user's request, since the
  story opens with "a man in a suit of armor".
- **Helmet model** (2026-10): `public/models/mark3-helmet.glb` is "Ironman Mark III
  Helmet *free*" by Demonic Arts (Sketchfab, **CC-BY-4.0** — attribution REQUIRED; it
  sits in the Contact footer). Optimised from the 18 MB
  download with gltf-transform (resize 1024, WebP q85, meshopt) to ~0.59 MB; drei's
  bundled meshopt decoder loads it (`useGLTF(url, false, true)` — no Draco CDN).
  `helmet/HelmetGLB.tsx` normalises it to `HEIGHT` and splits its five nodes
  (Back_low, Middle_low, Bottom_low, Front_low, Glas_low) into <Part/>s; the single
  shared material is cloned and its emissiveIntensity drives the eye glow.
- **The Iron Man suit page (`/armor`, "Project Aegis") was removed 2026-12-26** (user decision:
  a downloaded, non-commercial model that drew visitors away from the projects). Don't bring it
  back. `app/armor/page.tsx` only sends old links home. The helmet and the reactor stay.
- `reactor3d/` — the WebGL hero. `HeroCanvas.tsx`: client-only `<Canvas>` (mounts
  post-hydration; camera z **9.2**, reactor group offset **y 0.35** — sized/placed so
  the assembled reactor clears the sticky navbar), lights + framed
  `<Environment>`/`<Lightformer>` (no network HDR fetch), `<Bloom>` postprocessing,
  and the single `ScrollTrigger` that writes 0..1 into a `progress` ref (+
  `--p`/`data-seg` on the track). **Rebuilt 2026-12 for quality** (user request; same
  design, layout and fly-in windows). `parts.tsx` generates everything in code: `turned()`
  lathe parts (one band per profile step = crisp chamfers; explicit tangents, or the
  anisotropic brushed highlight breaks into facets), `winding()` real copper wire coils,
  `glow()` gas-tube shader (HDR, `uPower`), core/plasma shaders, canvas-engraved scale.
  `Reactor3D.tsx`: assembly + ignition that travels outward (core → triangle → nodes →
  tubes → vanes → rim), then calms from p 0.82 so the name reads; the root settles to
  0.74 (0.58 under 640px) and rises. HeroHud's conduits dock on that final rim size.
  Rendering: 4x MSAA in the composer, DPR 1.4 while it builds and up to 2 once parked, shadows,
  Bloom threshold 1 (only light sources exceed 1), NEUTRAL tone mapping. Only `Thrift` in
  `HeroCanvas.tsx` may size its buffers. Dev-only `window.__pin` pins progress. `ArcReactorStatic.tsx` is the same machine,
  same proportions, in pure SVG: change both together. **Quirk:**
  in the hidden preview tab rAF is throttled → the R3F loop + ScrollTrigger freeze;
  each `preview_screenshot` pumps a few frames (scroll via eval →
  `dispatchEvent('scroll')` → screenshot). Also: HMR reloads can corrupt the
  screenshot canvas scaling → do a fresh `preview_start` + `preview_resize`.
- `ArcReactorStatic.tsx` — the same reactor as the 3D one, as an SVG. Used by `ProjectHologram` (FRIDAY brief modal). It sits in the brief's HEADER beside the
  title on every screen size (restored 2026-11 after #49 dropped it — the user missed it),
  and the whole reactor revolves (12s turn, `animate-spin-slow`) as it used to.
- `ProjectHologram.tsx` — FRIDAY deep-dive dialog opened from project-card chips
  (a11y complete: dialog role, ESC/scrim close, focus + scroll lock). Three-layer
  hologram stack: glass (backdrop-blur 15px + cyan gradient), glow (inset + outer
  cyan shadows), glitch (`.holo-glitch` skew blip every 3s, on an INNER wrapper so
  it can't fight framer's entrance/exit transform).
- **Cursor:** the system default (2026-10: the custom Iron Man arrowhead cursor was
  removed at the user's request). The hero is also static under the mouse — the
  `.par-layer` pointer parallax and the magnetic View Projects button were removed.
  `par-layer` / `--par-m` attributes are now inert.
- Hydration safety: GlyphRail glyphs and reactor coil coords are deterministic
  (no `Math.random()` in render) to avoid SSR/client mismatch.
- Branded favicon: `app/icon.svg` (mini arc reactor). No Three.js deps — the reactors
  are all pure SVG + anime.js/CSS.
- `Projects.tsx` — 5 repos as HUD scan cards, numbered chronologically (2026-10:
  the recommendation-system project was removed from the site at the user's request
  and the rest renumbered): MK-01 scraper → MK-02 churn → MK-03 Walmart → MK-04 RSNA
  pneumonia (deployed) → MK-05 Handbuilt Transformer (learning project). Shown
  newest-first. Any "MK-0x" in skill/ML-tree prose must match these codes.
- `Skills.tsx` + `SystemIcons.tsx` — "Suit Systems" with **icon emblems, NO numbers**
  (brain=Deep Learning, circuit=ML, database=Data, terminal=Engineering) in rotating reticles.
  **Skills world (2026-11, user request: "like diving into a new world"):** `SkillsWorld.tsx`
  (`SkillsBackdrop`) puts a sticky full-viewport canvas starfield + perspective grid floor
  behind the cards (`.sw-world`); cards surface from depth (translateZ reveal). Stars are
  scroll-LINKED (position = f(scroll), damped rAF that stops when caught up) — no idle loop.
  The pinned "dive" portal (rings, warp, "Enter the Systems" title) that preceded the cards
  was REMOVED at the user's request (2026-11) — don't re-add it. Reduced motion: one
  static frame, floor still.
- `About.tsx` — origin story + education GPAs + cert timeline. Row 1: story paragraphs
  beside `OriginHelmet` (→ `helmet/OriginHelmetCanvas`, next/dynamic): the Mark III helmet
  assembles on scroll — its own figure is the ScrollTrigger (bottom 92% → center 45%: starts only once fully in view), so
  it works beside the story (desktop) or above it (phone); renders only while on screen
  (IntersectionObserver → frameloop); reduced motion = assembled. Row 2: education +
  certifications.
- `Contact.tsx` — terminal-style contact panel (email, GitHub, LinkedIn — no phone/WhatsApp, removed for privacy).
- `HudFrame.tsx` — fixed decorative corner brackets overlay.

## Motion system (2026-12, user request: "make the animation more", anime.js, inspired by animejs.com)
Supersedes the "calm motion" / CSS card reveal notes further down. One signature move per
section, so don't reuse one section's move in another:
- **Hero** (CSS for the opening, `IntroDashboard.choreograph` for the scroll, `HeroDial`, `DotGrid`):
  letters slide in from alternate sides inside a tick dial (one arc per project, gold = `demo`); on scroll the dial
  lands on the 3D reactor's rim and hands over, then the name assembles from loose letters.
- **Headings** (`SectionHeading`): tick ruler whose playhead follows the scroll; letters rise.
- **Projects** (`printCard` + the holotable, see "3D stages"): a scan line prints the card and the
  metric counts up while the swarm beside it rebuilds into that project's data.
- **Skills** (`bringOnline` + `skills3d/`): the emblem locks together and lights, and the chips are
  thrown out of it into place. The flat icon that draws itself is the no-GPU fallback.
- **About** (`tellStory`): words light up with the scroll; a light runs down the certificates.
- **How I Think** (`grow` + `tree3d/`): the conduit locks together and ignites from the root, then a
  pulse loops and lights the models that have projects.
- **Contact** (`powerOn` + `contact3d/`): the reactor lights, its beam draws the terminal upward,
  then it types; `DotGrid interactive` rings on press and Copy email sends a pulse up the beam.

**Animation first (2026-12-27, user decision: "i only need that animation not the static first").**
Nobody may see a finished version that then starts to animate. How each part keeps to it:
- The server's HTML holds the hero's opening and its still version. The Tailwind variant `boot:`
  (`scripting: enabled` and no reduced motion) picks one before the first paint, so the opening is
  CSS keyframes ("The hero's opening" in `globals.css`: `[data-boot]`, `.boot-letter`, `.hd-tick`,
  `.hd-arc`, `.hd-hand`) and doesn't wait for React. `useMotionWish()` is "unknown" until hydration.
- `useStage().coming` means "the 3D will build itself here". Until it does, show something that
  waits and moves (`.holo-wait`, the spinning emblem ring, the bare conduit panel), never the
  picture or the flat drawing. Those are only for no GPU, a failed load and reduced motion, so
  every stage needs its `onFail`.
- Phones: `lib/pictures.ts` takes the picture apart and plays it: `swarm` (Projects), `lockTogether`
  (emblems, helmet), `ignite` (conduit, projector). Give it the file, not the `<img>`: Chrome
  decodes an `<img>` again on the page's own thread, which cost 80 ms in mid-scroll.
- To check, film the first seconds of a section frame by frame. A screenshot can't show it.

Rules: `useMotion(ref, fn)` with `fn` at module level. Markup is always the final state; only
the script hides things (`data-await`), and only below the fold. Entrances hand elements back
to CSS when done; loops run only on screen; reduced motion skips all of it. `m.split` /
`m.scramble` need elements whose only child is one string (they rewrite the DOM React owns).
Slide-ins from the right must stay within the 20px gutter or phones get sideways scroll.
`#contact` must stay a direct child of `<main>` (dialogs set `inert` on it).

## 3D stages (2026-12-25, user request: "make visuals look better with 3d integration … swarm it")
Every reading section now has one 3D piece of its own; the hero was left alone.
- **Projects: the holotable** (`components/holo/`). One canvas is sticky behind the list (right half
  only from `lg`). A single instanced swarm of 10,368 chamfered blocks rebuilds itself into each project's
  REAL data: RSNA = a chest X-ray in relief, Walmart = 45 stores x 143 weeks (gold = the 23
  forecast weeks), churn = 5,366 customers by tenure (gold = left), Transformer = its 4x4 causal
  masks (structure only, and the caption says so), scraper = 980 books (height = price, gold =
  five stars). Drag turns it, pointing at a block reads it out.
  - `public/projects/holo.json` is packed by `scripts/build-holo-data.py` (run by hand; sources in
    `public/projects/SOURCES.md`). `lib/holo.ts` turns it into five shapes of position + size per
    block; `swarm.ts` holds the flight and the lighting in one shader; `Platform.tsx` is the ring.
    Never swap in made-up data: the captions (`stage` in `lib/content.ts`) quote its counts and a
    test compares the two.
  - The page owns the layout: each project has a `[data-holo]` slot (beside the card from `lg`,
    above it on phones) and the camera shifts so the shape stands in it. Slots also take the
    pointer, because the canvas lies behind the text.
  - The sticky stage sits in an absolute wrapper. With a negative margin instead, it stays stuck
    past the section's end and Skills cuts through it.
  - `data-stage="off"` (no GPU, or the data failed to load) hides the slots.
- **Skills: four machined emblems** (`components/skills3d/`): a CNN pyramid (6x6 to 2x2 cells), a
  decision tree that lights one path, a drum stack, a terminal plate. One hidden WebGL canvas, one
  emblem in size, draws each in turn and copies it into the 2D canvas inside its card, so they
  scroll and tilt with the card. `kit.ts` has the shared metals and lathe parts.
- **How I Think: the conduit** (`components/tree3d/`): a vessel holding the root label, a splitter at
  the question and two gas tubes into the branch boxes. It measures the DOM (`data-root`,
  `data-hub`, the branch heads) and fits itself, so change the layout in `MLTree.tsx`, not in 3D.
  `signal.ts` is the shared state: the anime.js timeline in `MLTree.tsx` drives build, light and
  pulse. The SVG lines are the fallback until it has drawn. Its metals come from
  `reactor3d/parts.tsx`, so changing those changes both.
- **Contact: the projector** (`components/contact3d/`): the hero's reactor lying face up in a cradle,
  beaming the terminal. It reuses `reactor3d/`, so a change to the hero reactor shows here too.
- Shared: `three/useStage.ts` (mount two screens early, and once the visitor has left the hero the
  rest too, one at a time while the page rests; draw only on screen, and not at all without
  a real GPU) and `three/effort.ts` (one quality level for the whole page, lowered only when the
  GPU really can't keep up). Playwright runs without a GPU, so the browser tests cover the fallbacks: check the 3D
  itself in a browser that has one.
- **Speed rules (2026-12-26, the user said the site lagged; the causes were measured).**
  - three.js compiles a shader the first time it draws it, and the GPU finishes it only then; the
    page froze for 0.9 to 2.3 s a section. So every canvas ends with `<Warm composer={ref}
    onWarm={...}>` from `three/Warm.tsx`, with its `<Environment>` inside, and stays on
    `frameloop="never"` and out of sight until `onWarm`. Warm compiles in the
    background, then draws each kind of part once, unseen. Contact does that last step itself
    (`contact3d/firstDraws.ts`), because of its mirror.
  - Stages get ready one at a time, the nearest first (`three/turns.ts`), and for the first 2.5 s
    `useStage` keeps the page for the hero. Two at once hold each other and the page up.
  - Judge a first visit on the **production build** and with shaders the machine has never seen (add
    something unique to every shader source): macOS keeps compiled shaders, so a second load always
    looks fine, and dev checks every shader, so it always looks bad.
  - The user's MacBook Air has no fan, so a frame should cost about a third of its 16.7 ms, not two.
    What worked: a canvas only as big as its scene, dpr 1.75 (looks the same as 2; 1.5 is softer),
    shadows redrawn only when something moves, no more segments than the size on screen shows,
    parts that share a material joined (`contact3d/weld.ts`), `three/tuneMetal.ts` for lit metal
    (same picture; it also caps glints, which sparkle otherwise), and `three/Pace.tsx`, which draws
    30 frames a second while a scene only drifts. It goes by the clock, not by counting frames:
    phones run at 120, or at 30 to save the battery.
  - Phones and scrolling (second round, same day). Test with the GPU kept busy by another page and
    the live version in alternating runs: an idle M4 shows 60 for everything, and a warm one lies.
    - While the page scrolls, never size a canvas, open one, or get one ready off screen: each holds
      the page up to 200 ms on a busy GPU. Wait for `scrolling()` (`three/scrolling.ts`) to end.
    - Stages are `svh` or `lvh`, never `dvh`: the address bar moves in mid-scroll and rebuilt every
      buffer. Tests don't see it, because an emulated phone has no address bar.
    - A CSS variable that changes with the scroll goes on the elements that read it (`data-p`), not
      on a section: that restyled 800 elements a step.
    - In an animated SVG fade with `stroke-opacity`, not `opacity` on groups: the dial's 120
      see-through groups cost more than all the 3D.
    - No `backdrop-blur` on phones. Below lg the Projects canvas is one slot high and moves from
      slot to slot, instead of a full screen that follows the scroll.
  - **Phones get pictures (third round, same day: "Still lags").** Two causes were left. A scroll
    down the page opened 7 WebGL canvases and compiled about 118 shaders; and Safari (every iPhone
    browser) stops the page 60 to 100 ms whenever it is asked about the GPU (`fenceSync`), which
    Chrome never showed. So:
    - Phones and upright tablets (`(pointer: coarse) and (width < 64rem)`: `useStills()` in code,
      `stills:` in Tailwind) never load three.js on the way down. `Still.tsx` shows pictures of the
      real scenes from `public/stills`, and `PhoneReactor.tsx` flies the hero's reactor together
      from four of them. "Turn it in 3D" under a project loads the live one, in that slot only
      (`only` in `holo/HoloStage.tsx`). A browser test checks that no three.js arrives by itself.
    - After changing the reactor, an emblem, the holotable, the conduit or the projector, retake the
      pictures: `node scripts/make-stills.mjs` (or one group: `… reactor`). It needs a GPU.
    - Everywhere else nothing gets built while the page scrolls: `turns.ts`, `useStage` and
      `rested()` wait for 350 ms of stillness. Something that moves stands in until then.
    - Never wait for the GPU with a fence in Safari: `three/idle.ts` knows.
    - Test in Safari's engine too, and with the processor slowed 4 to 6 times. An M4 in Chrome shows
      60 fps for all of it.
  - Animations off screen still cost: `PauseOffScreen` rests the endless ones of every section that
    is out of view. When measuring with vsync off, keep one small element moving, or the browser's
    idle wait after a frame counts as cost.
  - The About helmet falls back to a still of itself (`public/models/mark3-helmet.webp`, same CC BY
    credit) without a GPU, and on phones.
  - 3D code loads through `dynamic(() => import(...).catch(...))`, so a failed download leaves the
    flat version instead of an empty space.
- A canvas with NEUTRAL tone mapping renders `#05080f` darker than the page. Use
  `args={[0.0156, 0.0165, 0.0189]}` for the background or its edges show.
- `lib/useHashLanding.ts` keeps links like /#projects on their section while the hero grows after
  load. The phone menu must not animate `height`: framer-motion then calls `scrollTo` and cancels
  the scroll to the tapped section (the menu was dead on the live site because of it).
- If a CSS edit doesn't show in dev, save the file again: Turbopack sometimes misses a write.
- `npm run build` often exits 1 the first time and can leave an old stylesheet in `out/`. Run it again
  until it exits 0 before you measure or test anything.

## Copy rules from the simulated visitor review (2026-12)
- Headline metrics lead with the number experts trust: precision next to recall, F1 over
  accuracy. Every project has a one-line `limit` on its card; reviewers rated the honesty
  about mistakes above everything else, so don't hide it.
- The RSNA demo scales to zero (29s and 39s cold starts, measured). `demoWait` in `lib/content.ts`
  says so beside every link to it; remove it only if the container is kept warm.
- Credit AI plainly: footer says "Designed & directed by … · Built with Claude Code", and the
  RSNA brief has a BUILD SPLIT row. Keep both true.
- Availability lives in `profile.openTo` (part-time, any start, remote or local: confirmed by
  the user 2026-12-17). Relocation is unknown. Ask, don't guess.

## Search and rights (2026-12-19, user request: be found, can't be copied)
- `lib/seo.ts` holds the title, description and the homepage's ProfilePage/Person JSON-LD
  (rendered by `app/page.tsx`, not the layout, so the 404 page doesn't claim to be the profile).
  The title targets real searches (name, "AI & Machine Learning Engineer Portfolio"); don't
  chase "best portfolio", which no personal site can rank for.
- A page that sets `openGraph` loses the inherited share image: give it `images`.
- `robots.ts` blocks AI-training crawlers only; search engines and AI search tools stay allowed.
- `LICENSE` is all rights reserved (third-party fonts/models keep theirs). Footer carries the
  © line. Don't add right-click or copy blocking: it stops no one and hurts visitors.

## Content source
All content in `lib/content.ts` is from the **real resume** (`public/NARAM_RESUME.pdf`,
the actual file). Key authoritative facts: name "Naramreddy Charan Kumar Reddy";
CGPA **8.98/10** (user-corrected 2026-07-02; earlier 8.89/8.7 mentions are stale);
Walmart **95.55% R² with LightGBM**
(user-supplied README 2026-07-07 — earlier "95.5% Random Forest" is stale; the
churn project's final numbers are 98.28% acc · **94.74% F1** · 91.58% recall,
XGBoost selected; the 98.76% PyTorch baseline had no validation split, so do not present it as beating XGBoost or as rejected on compute); skill groups = ML /
Deep Learning & GenAI / Data Intelligence / Engineering Core; certs (newest first) =
**Claude Code (DeepLearning.AI·Anthropic, Jul 2026)**, Stanford ML, IBM SQL,
Michigan Python, Google·Vanderbilt Prompt Eng — all with real VERIFY links.

## Open items / TODO
- (none — the site is LIVE at naramcharan.me, deployed from this repo's `main` via
  `.github/workflows/deploy.yml` → GitHub Pages. Every push to `main` redeploys.
  Note: the permission classifier blocks direct pushes to `main` and self-merges —
  ship changes via a feature branch + PR and let the user click merge.)

## Status
Built to address the "$10K checklist" (typography, restrained color, breathing
hierarchy, bespoke imagery, whisper-grade motion, designed mobile, a11y/semantics).
Build passes clean; verified in preview at desktop + mobile.

## Preview/verify notes
- Use `mcp__Claude_Preview__preview_*` (launch config: `.claude/launch.json`, name "jarvis").
- Quirk: a `location.reload()` via preview_eval can corrupt the screenshot canvas
  scaling — prefer a fresh `preview_start`, then `preview_resize`, then screenshot.
- Quirk: the preview tab is `visibilityState: "hidden"` → **rAF never fires**, so
  framer-motion styles/scroll scrubbing appear frozen in evals. Each
  `preview_screenshot` pumps a few frames: scroll via eval → screenshot (pump) →
  eval to read the now-updated styles. Don't mistake the freeze for broken code.
- Quirk (2026-07-03): preview screenshots go **solid black whenever the page is
  scrolled** — only scroll-0 captures work. Verify scrolled hero states in a real
  tab via `claude-in-chrome` instead: navigate to localhost:3000, scroll with
  `scrollTo({top, behavior:'instant'})` (html has smooth scroll-behavior, which
  never finishes in a hidden tab), and screenshot twice (captures pump rAF there
  too). After a reload that restores scroll, jiggle the scroll ±30px or the canvas
  ScrollTrigger never fires and the reactor renders at p=0.
- Quirk: editing HeroCanvas/Reactor3D under HMR often throws a bogus
  "Cannot read properties of null (reading 'alpha')" at `<Canvas>` — it's an HMR
  artifact; a fresh page load is always clean.
- Next.js 16 refuses two dev servers in the same dir; if another session holds the
  lock, kill its PID (shown in the error) before `preview_start`. launch.json has
  `autoPort: true`.

## Portfolio polish and security review (2026-10-11)

- Projects now lead RSNA → Walmart → churn → Transformer → scraper; cards are static reading surfaces with actual evidence. MiniDemo is a labelled book-pipeline schematic only.
- Each project includes Problem, My contribution, Approach, Results and Limitations in `lib/content.ts`. The real result images and captured RSNA interface have provenance in `public/projects/SOURCES.md`.
- Intro has a immediately available View Projects action and plain readable name; the 180vh reactor sequence is preserved. Skills uses plain-language navigation.
- `lib/useDialog.ts` shares focus containment, inert background isolation, Escape handling and restoration between project/resume dialogs. Contact supports mailto, clipboard and optional Gmail; reduced motion uses an SSR-safe external-store hook.
- Next.js/eslint-config-next are 16.4.0. `npm run build` now also runs `scripts/secure-export.mjs` to hash inline scripts and insert a CSP into static HTML. Do not deploy unprocessed `next build` output.
- Review findings and remaining lint-tooling/hosting-header limitations are in SECURITY.md. PR checks include Playwright browser tests; deployment gates check production dependencies.

## Visual polish — 12 October 2026
- Reading sections use static headings and skill emblems; remove page-wide scanlines, magnetic Resume hover and recurring status pings. Hero keeps one bloom pass and a 1.25 DPR cap, with rendering suspended offscreen.
- All five projects share a labelled preview frame. Walmart chart displays exact published validation metrics; original results remain linked. Learning/data pipelines are explicitly architecture illustrations.
- RSNA preview now shows a real stored radiograph after its numeric-ID frontend fix, deployed separately through RSNA PR #1. Evidence provenance is in public/projects/SOURCES.md.

## Holographic panels — 13 October 2026
- At the user's request ("a little futuristic", projects + skills), cards are wrapped in `components/HudPanel.tsx` with `.hud-*` styles in `app/globals.css`: HUD corner brackets (gold top-right), cyan→gold top edge, faint inner grid, pointer-following glow (CSS vars `--mx/--my`, no re-render), a ONE-SHOT scan sweep on first view (replays per hover), staggered reveal and chip stream-in. Nothing loops at rest; reduced motion disables reveal/sweep/spin.
- Reveal is applied only after mount and only to panels still below the fold (`data-reveal="pending"` → `"done"`), so SSR/no-JS content is always visible.
- Project cards: mono `MK-0x —— DOMAIN` row + static status LED (LIVE if demo, ONGOING for the learning project, else COMPLETE), PRIMARY METRIC readout, diamond bullets, tech chips; previews get reticle corners + faint scanlines (`.hud-reticle`). Skill cards: `SYS-0x · TAG` + ONLINE LED; emblem ring spins up on reveal, turns only while hovered. Card text, h3 order and button labels are unchanged (the Playwright spec depends on them).
