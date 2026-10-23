export type CategoryId = "ai-skincare" | "ingredients" | "routines" | "skin-concerns" | "sun-care" | "skin-basics";

export type Category = {
  id: CategoryId;
  label: string;
  /** One line for chips and cards. */
  short: string;
  /** The topic page's introduction (also its meta description). */
  description: string;
  cover: string;
};

export type Post = {
  slug: string;
  title: string;
  /** The <title> when the headline is too long for search results (about 60 characters). */
  seoTitle?: string;
  /** Meta description and the dek under the headline (about 150 characters). */
  description: string;
  category: CategoryId;
  tags: string[];
  /** ISO dates. */
  published: string;
  updated?: string;
  cover: { src: string; alt: string; position?: string };
  /** "In short": three to five sentences a skimmer can act on. */
  takeaways: string[];
  /**
   * The article in a small Markdown dialect (lib/blog/markdown.tsx): ## and ### headings, paragraphs,
   * - and 1. lists, > quotes, > [!tip|note|warning] callouts, | tables |, images on their own line
   * (two or more in a row make a gallery), ::compare for the Day 0 / Day 90 slider, and ::demo for the animated "How Neem works" tour.
   */
  body: string;
  faq: { q: string; a: string }[];
  featured?: boolean;
};

/** What the index and cards need: everything but the body. */
export type PostSummary = Omit<Post, "body" | "faq" | "takeaways"> & { readingMinutes: number };
