import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { profile } from "@/lib/content";
import { DESCRIPTION, SITE, TITLE, share } from "@/lib/seo";

// Chosen pairing — NOT Inter/Roboto. Space Grotesk (technical display)
// carries headlines; Sora (humanist grotesk) handles body; JetBrains Mono
// is reserved for HUD readouts and code.
//
// Self-hosted (app/fonts/, latin variable woff2 from @fontsource-variable,
// SIL OFL 1.1 — licences alongside) rather than next/font/google: the Google
// fetch at build time failed the Pages deploy twice in one day.
const display = localFont({
  src: "./fonts/space-grotesk-latin-wght-normal.woff2",
  variable: "--font-display",
  weight: "300 700",
  display: "swap",
});

const body = localFont({
  src: "./fonts/sora-latin-wght-normal.woff2",
  variable: "--font-body",
  weight: "100 800",
  display: "swap",
});

const mono = localFont({
  src: "./fonts/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-mono-face",
  weight: "100 800",
  display: "swap",
});

// Mobile browser chrome matches the OLED navy; declares the page dark-only.
export const viewport: Viewport = {
  themeColor: "#05080f",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: { default: TITLE, template: `%s · ${profile.name}` },
  description: DESCRIPTION,
  applicationName: profile.name,
  authors: [{ name: profile.name, url: SITE }],
  creator: profile.name,
  referrer: "strict-origin-when-cross-origin",
  metadataBase: new URL(SITE),
  openGraph: { ...share, type: "profile", firstName: "Naram", lastName: "Charan", username: "NaramCharan", title: TITLE, description: DESCRIPTION, url: "/" },
  // og/twitter images come from the app/opengraph-image.png file convention.
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
    >
      <body className="min-h-dvh selection:text-white">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded focus:bg-cyan focus:px-4 focus:py-2 focus:text-bg"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
