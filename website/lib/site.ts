// Site-wide facts in one place. Values in [brackets] are not confirmed yet: they appear as written
// on the Terms and Privacy pages until replaced (see LEGAL_REVIEW.md).

export const site = {
  name: "Neem",
  tagline: "AI Skincare Simulator",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://neem.app",

  // Store listings; until the app is live, the badges scroll to the download section.
  appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL ?? "#download",
  playStoreUrl: process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? "#download",
};

/** The person behind Neem (About us; role and city per language in lib/i18n/dict). */
export const maker = {
  name: "Houcine Bousfiha",
  email: "bousfihahoucine9@gmail.com",
  github: "https://github.com/HoucineBousfiha",
  linkedin: "https://www.linkedin.com/in/houcine-bousfiha",
  photo: "neem/website/about/houcine-bousfiha-v1.png",
};

export const legal = {
  // ISO date, written out in each language on the pages.
  lastUpdated: "2026-10-23",
  effectiveDate: "[Effective date]",
  entityName: "[Legal entity name]",
  entityAddress: "[Registered address]",
  supportEmail: "[support@your-domain.com]",
  privacyEmail: "[privacy@your-domain.com]",
  minimumAge: "16", // keep in step with MINIMUM_AGE in the app (src/lib/legal.ts)
  governingLaw: "[Country / State]",
  venue: "[City, Country]",
  dataHostingRegion: "[Region of the Neon database and Expo hosting]",
};

// Labels per language: nav.items in lib/i18n/dict.
export const nav = [
  { href: "/#how-it-works", id: "how-it-works" },
  { href: "/#features", id: "features" },
  { href: "/#routine", id: "routine" },
  { href: "/#pricing", id: "pricing" },
  { href: "/#faq", id: "faq" },
  { href: "/blog", id: "blog" },
] as const;
