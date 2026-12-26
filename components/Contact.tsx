"use client";

import { useRef, useState } from "react";
import { animate, stagger } from "animejs";
import { contact, education, profile } from "@/lib/content";
import { ignite, pictureIn } from "@/lib/pictures";
import { useMotion, type Motion } from "@/lib/useMotion";
import HoloStage from "./contact3d/HoloStage";
import { BEAM_ARRIVES } from "./contact3d/show";
import DotGrid from "./DotGrid";
import SectionHeading from "./SectionHeading";

// Optional shortcut for visitors who use Gmail.
const gmailCompose = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(contact.email)}`;

const links = [
  { label: "Email", value: contact.email, href: `mailto:${contact.email}`, cmd: "open --mail" },
  { label: "GitHub", value: "github.com/NaramCharan", href: contact.github, cmd: "git remote" },
  { label: "LinkedIn", value: "in/naramcharan", href: contact.linkedin, cmd: "connect --pro" },
];

/** The dot field: in below the last section, gone before the reactor. */
const FIELD = [0.22, 0.4, 0.57] as const;

/**
 * The reactor under the terminal throws it up as a hologram: once its beam
 * arrives, the light runs along the lower edge and draws the panel upward.
 * Then it types its own commands and decodes each answer. Every link is
 * usable within three seconds.
 */
function powerOn(m: Motion) {
  const { root } = m;
  const terminal = root.querySelector<HTMLElement>("[data-terminal]");
  const footer = root.querySelector<HTMLElement>("[data-signoff]");

  m.onEnter(
    terminal,
    () => {
      const at = root.querySelector("[data-projector]") ? BEAM_ARRIVES : 0;
      const commands = m.all("[data-cmd]").map((el) => m.split(el, { chars: true }));
      const typing = { opacity: [0, 1], duration: 1, ease: "linear" };
      const answers = m.all("[data-answer]");
      answers.forEach((el) => m.scramble(el, { delay: at + 1050, override: "", revealRate: 70 }));
      m.all("[data-value]").forEach((el, i) => m.scramble(el, { delay: at + 1600 + i * 130, revealRate: 55 }));
      m.entrance(
        (tl) => {
          tl.add(
            terminal!,
            {
              clipPath: [
                { from: "inset(99.2% 50% 0% 50%)", to: "inset(99.2% 0% 0% 0%)", duration: 280, ease: "outQuad" },
                { to: "inset(0% 0% 0% 0%)", duration: 620, ease: "outExpo" },
              ],
            },
            at,
          )
            .add(terminal!, { filter: ["brightness(2.6)", "brightness(1)"], duration: 900, ease: "outQuad" }, at)
            .add(m.all("[data-lamp]"), { scale: [0, 1], duration: 500, ease: "outBack(3)", delay: stagger(90) }, at + 450)
            .add(commands[0].chars, { ...typing, delay: stagger(42) }, at + 700)
            .add(answers, { opacity: [0, 1], duration: 1 }, at + 1060)
            .add(commands[1].chars, { ...typing, delay: stagger(22) }, at + 1250)
            .add(m.all("[data-row]"), { opacity: [0, 1], x: [-26, 0], duration: 650, delay: stagger(130) }, at + 1600)
            .add(m.all("[data-actions]"), { opacity: [0, 1], y: [10, 0], duration: 600 }, at + 2000)
            .add(m.all("[data-prompt]"), { opacity: [0, 1], duration: 200 }, at + 2300);
        },
        () => commands.forEach((c) => c.join()),
      );
    },
    0.6,
  );

  // On a phone the projector is a picture: its light climbs from the reactor to the panel.
  const beam = root.querySelector("[data-beam]");
  const photo = pictureIn(beam);
  if (photo) m.onEnter(beam, () => ignite(m, photo, "up"), 0.5);

  m.whileVisible(terminal, () => [
    animate(m.all("[data-cursor]"), { opacity: [1, 1, 0, 0], duration: 1100, ease: "steps(1)", loop: true }),
  ]);

  m.onEnter(footer, () => m.scramble(footer, { from: "center", revealRate: 50 }), 0.5);
}

export default function Contact() {
  const ref = useRef<HTMLElement>(null);
  useMotion(ref, powerOn);
  const [copyStatus, setCopyStatus] = useState("");
  const presses = useRef(0); // the projector sends a pulse for each
  async function copyEmail() {
    presses.current += 1;
    try {
      await navigator.clipboard.writeText(contact.email);
      setCopyStatus("Email copied.");
    } catch {
      setCopyStatus("Copy unavailable. Select the email address above to copy it.");
    }
  }
  return (
    // The section itself must stay a direct child of main: dialogs make it inert.
    <section
      id="contact"
      ref={ref}
      className="relative isolate scroll-mt-4 overflow-hidden bg-bg sm:scroll-mt-0"
    >
      {/* Press anywhere here, buttons included, and the field rings from that spot. */}
      <DotGrid interactive every={6400} fade={FIELD} />
      <div className="relative mx-auto max-w-6xl px-5 pt-16 pb-8 sm:px-6 sm:pt-28 sm:pb-10">
        <SectionHeading
          index="05"
          title="Contact"
          subtitle="Channels are open. Reach out for internships, collaborations, or to talk shop about ML."
        />

        <div data-terminal className="overflow-hidden rounded-xl border border-line bg-surface/90 shadow-[0_0_40px_-12px_rgba(34,211,238,0.3)]">
          {/* Terminal title bar */}
          <div className="flex items-center gap-2 border-b border-line bg-bg-2/80 px-4 py-2.5">
            <span data-lamp className="h-2.5 w-2.5 rounded-full bg-danger/80" />
            <span data-lamp className="h-2.5 w-2.5 rounded-full bg-gold/80" />
            <span data-lamp className="h-2.5 w-2.5 rounded-full bg-cyan/80" />
            <span className="ml-2 mono text-[11px] tracking-wide text-text-muted">
              jarvis@naramcharan:~$ contact
            </span>
          </div>

          {/* Terminal body */}
          <div className="space-y-1.5 p-5 sm:p-6">
            <p data-cmd className="mono text-sm text-cyan/80">$ whoami</p>
            <p className="mono min-h-5 text-sm">
              <span data-answer className="text-text">{profile.fullName}</span>
              <span data-answer className="text-text-muted">{` — ${profile.role}`}</span>
            </p>
            <p className="mono min-h-5 text-sm">
              <span data-answer className="text-text-muted">
                {`${profile.location} · ${profile.openTo} · Graduating ${education.graduation.replace("Expected ", "")}`}
              </span>
            </p>
            <p data-cmd className="mono pt-2 text-sm text-cyan/80">$ list --channels</p>

            <ul className="divide-y divide-line/60 pt-1">
              {links.map((l) => (
                <li key={l.label} data-row>
                  <a
                    href={l.href}
                    target={l.href.startsWith("http") ? "_blank" : undefined}
                    rel={l.href.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="group flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-3 transition-colors duration-200 hover:bg-cyan/5"
                  >
                    <span className="mono w-28 shrink-0 whitespace-nowrap text-xs tracking-wide text-gold/90">
                      {l.cmd}
                    </span>
                    <span className="text-sm font-medium text-text group-hover:text-cyan-bright">
                      {l.label}
                    </span>
                    <span data-value className="break-all text-sm text-text-muted">{l.value}</span>
                    <span className="mono ml-auto text-xs text-cyan opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      →
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <div data-actions className="flex flex-wrap items-center gap-3 pt-3">
              <button type="button" onClick={copyEmail} className="min-h-11 rounded-md border border-cyan/40 px-4 text-sm text-cyan-bright">Copy email</button>
              <a href={gmailCompose} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm text-text-muted underline decoration-dotted underline-offset-4">Open in Gmail ↗</a>
              <span role="status" className="text-sm text-text-muted max-sm:min-h-5 max-sm:basis-full">{copyStatus}</span>
            </div>
            <p data-prompt className="mono flex items-center pt-3 text-sm text-cyan/80">
              $ <span data-cursor className="ml-1 inline-block h-4 w-2 bg-cyan/60" />
            </p>
          </div>
        </div>

        <HoloStage presses={presses} />

        <p data-signoff className="mt-6 text-center mono text-[11px] tracking-[0.25em] text-text-muted">
          {`DESIGNED & DIRECTED BY ${profile.name.toUpperCase()} · BUILT WITH CLAUDE CODE`}
        </p>
        <p className="mt-3 text-center text-[11px] text-text-dim">
          © 2026 {profile.name}. All rights reserved: design, code and content may not be reused without permission.
        </p>
        {/* CC-BY-4.0 attribution for the 3D helmet in the Origin Story. */}
        <p className="mt-3 text-center text-[11px] text-text-dim">
          Helmet model:{" "}
          <a href="https://sketchfab.com/3d-models/ironman-mark-iii-helmet-free-71a03274781145699ac9f88d03609c43" target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-cyan">
            &ldquo;Ironman Mark III Helmet *free*&rdquo;
          </a>{" "}
          by{" "}
          <a href="https://sketchfab.com/Jesterz86" target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-cyan">
            Demonic Arts
          </a>
          , licensed{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-cyan">
            CC BY 4.0
          </a>
          ; textures resized and compressed.
        </p>
      </div>
    </section>
  );
}
