import { contact, education, profile } from "@/lib/content";

/**
 * What search engines and link previews see. Written for the searches that can
 * actually find this site: the name, the role, and the projects.
 */
export const SITE = contact.site;
export const TITLE = `${profile.name} | AI & Machine Learning Engineer Portfolio`;
export const DESCRIPTION =
  "Naram Charan's AI & ML portfolio: chest X-ray pneumonia detection, Walmart sales forecasting, churn prediction and a transformer built from scratch.";

/** Shared by every page's link preview; a page that sets its own openGraph replaces it whole. */
export const share = {
  siteName: profile.name,
  locale: "en_IN",
} as const;

/** The homepage as a profile page, for Google: who this is, and where else they are. */
export function profileJsonLd(modified: Date) {
  const person = `${SITE}/#person`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProfilePage",
        "@id": `${SITE}/#page`,
        url: `${SITE}/`,
        name: TITLE,
        description: DESCRIPTION,
        inLanguage: "en",
        dateModified: modified.toISOString(),
        mainEntity: { "@id": person },
        isPartOf: { "@id": `${SITE}/#website` },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE}/#website`,
        url: `${SITE}/`,
        name: profile.name,
        inLanguage: "en",
        copyrightHolder: { "@id": person },
        copyrightYear: 2026,
      },
      {
        "@type": "Person",
        "@id": person,
        name: profile.name,
        alternateName: profile.fullName,
        url: `${SITE}/`,
        image: `${SITE}/portrait.jpg`,
        description: DESCRIPTION,
        email: `mailto:${contact.email}`,
        jobTitle: profile.role,
        sameAs: [contact.github, contact.linkedin],
        alumniOf: { "@type": "CollegeOrUniversity", name: education.school },
        knowsAbout: ["Machine Learning", "Deep Learning", "Computer Vision", "Data Engineering", "PyTorch", "XGBoost"],
        address: { "@type": "PostalAddress", addressLocality: "Gurugram", addressCountry: "IN" },
      },
    ],
  };
}
