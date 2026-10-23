import { categories, getCategory } from "./categories";
import { headings, stripInline } from "./markdown";
import { post as acne } from "./posts/acne-prone-skin-routine";
import { post as acids } from "./posts/aha-bha-pha-exfoliation-guide";
import { post as faceModels } from "./posts/ai-face-models-skincare-privacy";
import { post as simulation } from "./posts/ai-skincare-simulation";
import { post as azelaic } from "./posts/azelaic-acid-guide";
import { post as aiAnalysis } from "./posts/can-ai-analyze-your-skin";
import { post as fineLines } from "./posts/fine-lines-wrinkles-prevention";
import { post as howLong } from "./posts/how-long-does-skincare-take-to-work";
import { post as choosing } from "./posts/how-to-choose-skincare-products";
import { post as skinType } from "./posts/how-to-find-your-skin-type";
import { post as patchTest } from "./posts/how-to-patch-test-skincare";
import { post as labels } from "./posts/how-to-read-skincare-ingredient-labels";
import { post as hyaluronic } from "./posts/hyaluronic-acid-guide";
import { post as pigmentation } from "./posts/hyperpigmentation-dark-spots";
import { post as minimalist } from "./posts/minimalist-skincare-routine";
import { post as niacinamide } from "./posts/niacinamide-guide";
import { post as retinol } from "./posts/retinol-for-beginners";
import { post as sensitive } from "./posts/sensitive-skin-care";
import { post as barrier } from "./posts/skin-barrier-repair";
import { post as purging } from "./posts/skin-purging-vs-breakout";
import { post as hotClimate } from "./posts/skincare-hot-sunny-climate";
import { post as notToMix } from "./posts/skincare-ingredients-not-to-mix";
import { post as men } from "./posts/skincare-routine-for-men";
import { post as routineOrder } from "./posts/skincare-routine-order";
import { post as sunscreen } from "./posts/sunscreen-guide-spf";
import { post as vitaminC } from "./posts/vitamin-c-serum-guide";
import type { CategoryId, Post, PostSummary } from "./types";

export { categories, getCategory, headings };
export type { CategoryId, Post, PostSummary };

/** Editorial order: the index lists posts in this order (newest first once dates differ). */
const POSTS: Post[] = [
  simulation,
  howLong,
  pigmentation,
  sunscreen,
  niacinamide,
  retinol,
  routineOrder,
  skinType,
  aiAnalysis,
  acne,
  vitaminC,
  barrier,
  choosing,
  acids,
  labels,
  faceModels,
  minimalist,
  men,
  azelaic,
  hyaluronic,
  notToMix,
  purging,
  sensitive,
  fineLines,
  patchTest,
  hotClimate,
];

export const posts = POSTS.map((p, i) => ({ p, i }))
  .sort((a, b) => b.p.published.localeCompare(a.p.published) || a.i - b.i)
  .map(({ p }) => p);

const WORDS_PER_MINUTE = 220;

export function readingMinutes(post: Post) {
  const words = stripInline(post.body).split(/\s+/).filter((w) => /\w/.test(w)).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function summarize(post: Post): PostSummary {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { body, faq, takeaways, ...rest } = post;
  return { ...rest, readingMinutes: readingMinutes(post) };
}

export function getPost(slug: string) {
  return posts.find((p) => p.slug === slug);
}

export function postsIn(category: CategoryId) {
  return posts.filter((p) => p.category === category);
}

/** Same topic first, then the most tags in common. */
export function relatedPosts(post: Post, count = 3) {
  const score = (other: Post) =>
    (other.category === post.category ? 10 : 0) + other.tags.filter((t) => post.tags.includes(t)).length;
  return posts
    .filter((p) => p.slug !== post.slug)
    .map((p) => ({ p, s: score(p) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, count)
    .map(({ p }) => p);
}

export const BLOG_TITLE = "The Neem Journal";
export const BLOG_DESCRIPTION =
  "Evidence-based skincare guides: ingredients, routines, skin concerns, sun care and how AI is changing the way we choose products.";
export const BLOG_AUTHOR = { name: "Neem Editorial", url: "/about" };
