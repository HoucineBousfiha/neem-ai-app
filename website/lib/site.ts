// Site-wide facts in one place, as published on the Terms, Privacy and Support pages (see LEGAL_REVIEW.md).

export const site = {
  name: "Neem",
  tagline: "AI Skincare Simulator",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://neemai.app",

  // Store listings; until the app is live, the badges scroll to the download section.
  appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL ?? "#download",
  playStoreUrl: process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? "#download",
};

/** The person behind Neem (About us; role and city per language in lib/i18n/dict). */
export const maker = {
  name: "Houcine Bousfiha",
  email: "neemai.app@gmail.com",
  github: "https://github.com/HoucineBousfiha",
  linkedin: "https://www.linkedin.com/in/houcine-bousfiha",
  photo: "neem/website/about/houcine-bousfiha-v1.png",
};

export const legal = {
  // ISO dates, written out in each language on the pages.
  lastUpdated: "2026-10-25",
  privacyUpdated: "2026-12-29", // the Privacy Policy alone
  effectiveDate: "2026-10-23",
  // An individual developer, the same as for PETTO.
  entityName: "Houcine Bousfiha",
  supportEmail: "neemai.app@gmail.com",
  privacyEmail: "neemai.app@gmail.com",
  minimumAge: "16", // keep in step with MINIMUM_AGE in the app (src/lib/legal.ts)
  // Per language: each reads inside a sentence of that language's page.
  entityAddress: { en: "Casablanca 20000, Morocco", fr: "Casablanca 20000, Maroc", ar: "الدار البيضاء 20000، المغرب" },
  governingLaw: { en: "Morocco", fr: "marocain", ar: "المملكة المغربية" },
  venue: { en: "Casablanca, Morocco", fr: "Casablanca (Maroc)", ar: "الدار البيضاء، المغرب" },
};

// Labels per language: nav.items in lib/i18n/dict.
export const nav = [
  { href: "/market", id: "shop" },
  { href: "/#how-it-works", id: "how-it-works" },
  { href: "/#features", id: "features" },
  { href: "/#routine", id: "routine" },
  { href: "/#pricing", id: "pricing" },
  { href: "/#faq", id: "faq" },
  { href: "/blog", id: "blog" },
] as const;
