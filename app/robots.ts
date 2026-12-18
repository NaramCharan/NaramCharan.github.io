import type { MetadataRoute } from "next";

// Static-export friendly robots.txt (emitted at build time).
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      // Crawlers that collect pages to train AI models. Search engines, and the
      // AI search tools that link back here, are not on this list.
      {
        userAgent: ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "Applebot-Extended", "Bytespider", "meta-externalagent"],
        disallow: "/",
      },
    ],
    sitemap: "https://naramcharan.me/sitemap.xml",
  };
}
