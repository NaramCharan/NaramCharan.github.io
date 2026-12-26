import type { Metadata } from "next";
import IntroDashboard from "@/components/IntroDashboard";
import Navbar from "@/components/Navbar";
import PauseOffScreen from "@/components/PauseOffScreen";
import DossierHologram from "@/components/DossierHologram";
import Projects from "@/components/Projects";
import Skills from "@/components/Skills";
import HowIThink from "@/components/HowIThink";
import About from "@/components/About";
import Contact from "@/components/Contact";
import { profileJsonLd } from "@/lib/seo";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <>
      {/* Who this page is about, for search engines. Built at export time. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(profileJsonLd(new Date())).replace(/</g, "\\u003c") }}
      />
      <Navbar />
      <main id="main" className="relative">
        <IntroDashboard />
        <Projects />
        <Skills />
        <About />
        <HowIThink />
        <Contact />
      </main>
      <PauseOffScreen />
      {/* Projected by the navbar's RESUME button */}
      <DossierHologram />
    </>
  );
}
