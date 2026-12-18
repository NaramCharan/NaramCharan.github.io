import type { Metadata } from "next";
import ArmorExperience from "@/components/armor/ArmorExperience";
import { share } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Project Aegis — 3D Armor Assembly",
  description:
    "A scroll-driven 3D armor assembly: hundreds of plates locking into place, built by Naram Charan with React Three Fiber and GSAP ScrollTrigger.",
  alternates: { canonical: "/armor/" },
  openGraph: {
    ...share,
    type: "website",
    url: "/armor/",
    title: "Project Aegis — 3D Armor Assembly · Naram Charan",
    description: "Scroll to watch hundreds of armor plates lock into place, in the browser.",
    // Setting openGraph here drops the image inherited from app/opengraph-image.png.
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Naram Charan's portfolio: a JARVIS-style HUD around an arc reactor." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Project Aegis — 3D Armor Assembly · Naram Charan",
    description: "Scroll to watch hundreds of armor plates lock into place, in the browser.",
    images: ["/opengraph-image.png"],
  },
};

export default function ArmorPage() {
  return <ArmorExperience />;
}
