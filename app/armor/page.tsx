import type { Metadata } from "next";

// The suit that lived here was removed (2026-12-26). GitHub Pages can't send
// redirects, so this page takes old links and bookmarks to the homepage.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function MovedPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-6 text-center text-text-muted">
      <meta httpEquiv="refresh" content="0;url=/" />
      <p>
        This page has moved.{" "}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load, like the redirect */}
        <a href="/" className="text-cyan underline underline-offset-4">Go to the portfolio</a>
      </p>
    </main>
  );
}
