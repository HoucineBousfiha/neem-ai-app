import { imageKitUrl } from "@/lib/imagekit";

type Day = 0 | 30 | 60 | 90;
export type Frame = { day: Day; status: "completed" | "pending" | "generating" | "failed" | "locked"; imagePath: string | null; url: string | null; thumbUrl: string | null };

/** What the pages read of a simulation (SimulationDto in the app's src/lib/server/simulations.ts). */
export type Simulation = {
  id: string;
  status: "queued" | "planning" | "generating" | "completed" | "failed";
  createdAt: string;
  savedAt: string | null;
  frames: Frame[];
  profile: { concern: string; score: number }[];
  product: { name: string | null; brand: string | null; category: string | null; imageUrl: string | null };
  listing: { slug: string } | null;
  summaries: Record<`day${Day}`, string> | null;
  locale: string;
};

/** Private photos come signed at their size; the face model's own is public. */
export const frameUrl = (frame: Frame | undefined, size: "full" | "thumb") => (!frame ? null : frame.imagePath ? imageKitUrl(frame.imagePath, { width: size === "full" ? 1100 : 400 }) : size === "full" ? frame.url : frame.thumbUrl);

/** Words read off a pack often come all in capitals: shown in title case, as the app does. */
const readable = (text: string | null) =>
  text && /[A-Z]/.test(text) && text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase()) : text;
export const productTitle = (simulation: Simulation) => readable(simulation.product.name ?? simulation.product.brand);
export const productBrand = (simulation: Simulation) => readable(simulation.product.name ? simulation.product.brand : null);

/** What it was made for, strongest first. */
export const mainConcerns = (simulation: Simulation) => [...simulation.profile].sort((a, b) => b.score - a.score).slice(0, 3);
