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
  indicator, cyan EXPLORE ARMOR link (→ /armor/, "ARMOR" under 640px) + gold RESUME button. Wired in `app/page.tsx`.
- `IntroDashboard.tsx` — **the hero**: pinned `h-[320vh]` track + sticky `h-dvh`
  stage. The 3D reactor is `reactor3d/HeroCanvas` (WebGL, absolute inset-0). A GSAP
  timeline scrubbed on the same `#top` track drives the **DOM overlays** in lockstep:
  **A 0–28%** the full-screen specs with the identity block on the left lens (2026-07-03 recruiter-first pass: "Welcome to
  the world," is a small eyebrow; NAME at headline scale + readable role line with
  gold OPEN TO INTERNSHIPS + "LET'S DIVE IN", all in flow so nothing overlaps;
  drifts out on scroll); **B 28–74%** the 3D assembly (owned by the canvas) +
  streaming code columns; **C 74–100%** status → name → SPECIALIZING IN → tagline
  "types" on (clip-path wipe + caret, caret hidden outside its 0.85–0.96 window) →
  CTAs (View Projects + a gold "Project Aegis 3D" link to /armor; segment A also has a
  small tabIndex=-1 "PROJECT AEGIS — WATCH THE FULL BUILD" link under the chips, since
  that block is aria-hidden); 2 HUD panels stagger in — `HeroHud.tsx` (anime.js, 2026-10): PROJECTS BUILT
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
  cyan/gold; it lives only on /armor, linked from the hero. Track is back to 180vh, the
  welcome block is centred (fades at 0.15), and there is no opening lock-on overlay.
  Don't add more 3D to the hero without asking. The helmet DOES appear once on the
  homepage — in the Origin Story (see `About.tsx`), at the user's request, since the
  story opens with "a man in a suit of armor".
- **Helmet model** (2026-10): `public/models/mark3-helmet.glb` is "Ironman Mark III
  Helmet *free*" by Demonic Arts (Sketchfab, **CC-BY-4.0** — attribution REQUIRED; it
  sits in the Contact footer and bottom-right of /armor). Optimised from the 18 MB
  download with gltf-transform (resize 1024, WebP q85, meshopt) to ~0.59 MB; drei's
  bundled meshopt decoder loads it (`useGLTF(url, false, true)` — no Draco CDN).
  `armor/HelmetGLB.tsx` normalises it to BODY.height and splits its five nodes
  (Back_low, Middle_low, Bottom_low, Front_low, Glas_low) into <Part/>s; the single
  shared material is cloned and its emissiveIntensity drives the eye glow.
- **Suit model** (2026-10): `public/models/iron-man-suit.glb` is "Iron Man" by Grant
  Riley (Sketchfab, **CC-BY-NC-4.0 — non-commercial only, attribution REQUIRED**; credit
  sits bottom-right of /armor). Optimised from 12 MB → 3.6 MB (2048 WebP, meshopt). It
  ships as three arbitrary 65k-vertex chunks, so `armor/SuitGLB.tsx` recovers the
  ~670 armor plates at load (weld by position → union-find on triangles), assigns each
  a scroll window / fly-in vector / spin by body region (legs → torso → arms shoulder-
  to-hand → helmet), writes them as vertex attributes (aCenter, aOffset, aAxis, aWin)
  and a vertex-shader patch (onBeforeCompile) animates every plate from one `uP`
  uniform — 3 draw calls, no per-plate JS. Emissive (eyes + reactor) ignites at 0.78.
- `/armor` — **Project Aegis** (2026-10): standalone scroll-driven 3D **full-suit**
  assembly (the Mark III helmet model is used only in the Origin Story now).
  `components/armor/`: `timeline.ts` (SCENES legs/torso/arms/helmet/online + Catmull-
  Rom camera keys that follow the build upward, close on the helmet at ~0.66–0.8, then
  pull back to a full-body front shot; BODY = 2.04 tall × 0.94 wide), `ArmorScene.tsx`
  (damped progress, hemisphere + key/fill/rim lights, lightformers, particles; bloom
  threshold 1.5 so only emissives glow — reflected highlights on the gold faceplate
  used to bloom white; the suit's KHR specular is tamed to 0.55), `ArmorExperience.tsx`
  (900vh pinned track, ScrollTrigger → `--p`, CSS-only captions). `Part.tsx` /
  `HelmetGLB.tsx` remain for the Origin Story helmet.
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
  Rendering: 4x MSAA in the composer, DPR up to 2, shadows, Bloom threshold 1 (only light
  sources exceed 1), NEUTRAL tone mapping. `WatchFrameRate` lowers DPR only on sustained
  slowness (drei's PerformanceMonitor dropped it on load hitches). Holds 60fps at 2880x1800
  on an M4. Dev-only `window.__pin` pins progress. `ArcReactorStatic.tsx` is the same machine,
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
  beside `OriginHelmet` (→ `armor/OriginHelmetCanvas`, next/dynamic): the Mark III helmet
  assembles on scroll — its own figure is the ScrollTrigger (bottom 92% → center 45%: starts only once fully in view), so
  it works beside the story (desktop) or above it (phone); renders only while on screen
  (IntersectionObserver → frameloop); reduced motion = assembled. Row 2: education +
  certifications.
- `Contact.tsx` — terminal-style contact panel (email, GitHub, LinkedIn — no phone/WhatsApp, removed for privacy).
- `HudFrame.tsx` — fixed decorative corner brackets overlay.

## Motion system (2026-12, user request: "make the animation more", anime.js, inspired by animejs.com)
Supersedes the "calm motion" / CSS card reveal notes further down. One signature move per
section, so don't reuse one section's move in another:
- **Hero** (`reactor3d/Specs.tsx`, `IntroDashboard.choreograph`): opens on the E.D.I.T.H.
  glasses. Modelled on how they look on screen (the user asked for this specifically): soft-square
  blue lenses, chunky even black rims, thin straight bar just above them, wire arms with teardrop
  tips, gold nose pads. Not aviators, no light strips. **You are wearing them**
  (user request: "whole screen, like an illusion"): the frame comes down over the view and fills
  the screen, identity on the left lens, the reactor's blueprint hanging behind the right one. On
  scroll you go through the right lens and the parts lock onto the blueprint. Screens narrower
  than 11:10 look through a single lens. `lib/lensLayout.ts` is the one source for where the
  lenses sit: the 3D frame and the DOM text both read it, then Specs moves the text with the glass
  (`--lens-x/y/k`). The text block is a size container, so it drops chips, then the greeting, on
  short screens. `Blueprint` masks itself per fragment against the live lens shape (`LensView`).
  Keep the frame still at rest so the text stays readable. Don't go back to small glasses above
  the name, or to the tick dial + dot waves (too close to animejs.com for the user).
- **Headings** (`SectionHeading`): tick ruler whose playhead follows the scroll; letters rise.
- **Projects** (`printCard`): a scan line prints the card, metric counts up, and each preview
  clears in its own order (`CLEAR` in Projects.tsx). Hover rings through the preview cells.
- **Skills** (`bringOnline`): icon draws itself, chips are thrown out of it into place.
- **About** (`tellStory`): words light up with the scroll; a light runs down the certificates.
- **How I Think** (`grow`): tree grows, then a signal loops and lights models with projects.
- **Contact** (`powerOn`): terminal powers on and types; `DotGrid interactive` rings on press.

Rules: `useMotion(ref, fn)` with `fn` at module level. Markup is always the final state; only
the script hides things (`data-await`), and only below the fold. Entrances hand elements back
to CSS when done; loops run only on screen; reduced motion skips all of it. `m.split` /
`m.scramble` need elements whose only child is one string (they rewrite the DOM React owns).
Slide-ins from the right must stay within the 20px gutter or phones get sideways scroll.
`#contact` must stay a direct child of `<main>` (dialogs set `inert` on it).

## Copy rules from the simulated visitor review (2026-12)
- Headline metrics lead with the number experts trust: precision next to recall, F1 over
  accuracy. Every project has a one-line `limit` on its card; reviewers rated the honesty
  about mistakes above everything else, so don't hide it.
- The RSNA demo scales to zero (29s cold start, measured). The note beside Live Demo says
  so; remove it only if the container is kept warm.
- Credit AI plainly: footer says "Designed & directed by … · Built with Claude Code", and the
  RSNA brief has a BUILD SPLIT row. Keep both true.
- Availability lives in `profile.openTo` (part-time, any start, remote or local: confirmed by
  the user 2026-12-17). Relocation is unknown. Ask, don't guess.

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
