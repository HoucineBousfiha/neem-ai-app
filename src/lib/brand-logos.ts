// Brand logos for the product card, stored in ImageKit at neem/brand-logos/<slug>-v1.png
// (single-color forest artwork on transparent, trimmed, tinted at use for light and dark).
// Source files: design/logos-products/.

type BrandLogo = { slug: string; /** width ÷ height of the trimmed artwork */ aspect: number };

/** Logo slug → aspect ratio and the spellings a label (or a typed brand) may use, normalized. */
const LOGOS: { slug: string; aspect: number; names: string[] }[] = [
  { slug: "garnier", aspect: 2.89, names: ["garnier"] },
  { slug: "cerave", aspect: 3.91, names: ["cerave"] },
  { slug: "la-roche-posay", aspect: 2.93, names: ["larocheposay", "lrp"] },
  { slug: "the-ordinary", aspect: 2.62, names: ["theordinary", "ordinary"] },
  { slug: "neutrogena", aspect: 4.5, names: ["neutrogena"] },
  { slug: "nivea", aspect: 1, names: ["nivea"] },
  { slug: "eucerin", aspect: 2.46, names: ["eucerin"] },
  { slug: "bioderma", aspect: 4.62, names: ["bioderma"] },
  { slug: "vichy", aspect: 3.03, names: ["vichy"] },
  { slug: "avene", aspect: 2.33, names: ["avene", "eauthermaleavene"] },
  { slug: "cetaphil", aspect: 2.05, names: ["cetaphil"] },
  { slug: "clinique", aspect: 3.25, names: ["clinique"] },
  { slug: "paulas-choice", aspect: 2.46, names: ["paulaschoice", "paulachoice"] },
  { slug: "cosrx", aspect: 4.49, names: ["cosrx"] },
  { slug: "the-inkey-list", aspect: 3.18, names: ["theinkeylist", "inkeylist"] },
  { slug: "kiehls", aspect: 1.92, names: ["kiehls", "kiehl"] },
  { slug: "loreal-paris", aspect: 3.37, names: ["lorealparis", "loreal"] },
  { slug: "olay", aspect: 3.24, names: ["olay"] },
  { slug: "dove", aspect: 1.39, names: ["dove"] },
  { slug: "simple", aspect: 1.59, names: ["simple"] },
  { slug: "svr", aspect: 2.39, names: ["svr", "laboratoiressvr"] },
  { slug: "uriage", aspect: 2.59, names: ["uriage"] },
  { slug: "isdin", aspect: 5.15, names: ["isdin"] },
  { slug: "caudalie", aspect: 1.74, names: ["caudalie"] },
  { slug: "clarins", aspect: 7.77, names: ["clarins"] },
  { slug: "drunk-elephant", aspect: 1.89, names: ["drunkelephant"] },
  { slug: "laneige", aspect: 6, names: ["laneige"] },
  { slug: "skinceuticals", aspect: 2.55, names: ["skinceuticals"] },
  { slug: "a-derma", aspect: 1.88, names: ["aderma"] },
  { slug: "hada-labo", aspect: 1.89, names: ["hadalabo"] },
  { slug: "anua", aspect: 1.96, names: ["anua"] },
  { slug: "beauty-of-joseon", aspect: 1.33, names: ["beautyofjoseon", "joseon"] },
  { slug: "round-lab", aspect: 8.67, names: ["roundlab"] },
  { slug: "some-by-mi", aspect: 6.93, names: ["somebymi"] },
  { slug: "yves-rocher", aspect: 1.91, names: ["yvesrocher"] },
];

export const UNKNOWN_BRAND_LOGO: BrandLogo = { slug: "unknown-brand", aspect: 0.57 };

/** "L'Oréal Paris®" → "lorealparis": lower case, no accents, letters and digits only. */
function normalize(brand: string) {
  return brand
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * The logo for a brand as read from a label or typed by the user, or the unknown-brand bottle.
 * Matches the brand exactly, or as the start of a longer name ("Garnier SkinActive"); very short
 * names (SVR, LRP) only match exactly.
 */
export function brandLogo(brand: string | null | undefined): BrandLogo {
  const key = brand ? normalize(brand) : "";
  if (!key) return UNKNOWN_BRAND_LOGO;
  const found = LOGOS.find(({ names }) => names.some((n) => key === n || (n.length >= 4 && key.startsWith(n))));
  return found ? { slug: found.slug, aspect: found.aspect } : UNKNOWN_BRAND_LOGO;
}
