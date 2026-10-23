import type { Category, CategoryId } from "./types";

export const categories: Category[] = [
  {
    id: "ai-skincare",
    label: "AI & Skincare",
    short: "How AI previews, analyses and personalizes skincare",
    description:
      "How artificial intelligence is changing skincare: simulations that preview results before you buy, AI skin analysis and its limits, ingredient reading and privacy-first design.",
    cover: "neem/auth/auth-bg.png",
  },
  {
    id: "ingredients",
    label: "Ingredients",
    short: "Actives explained: what they do, how to use them",
    description:
      "Evidence-based guides to the skincare ingredients that matter: niacinamide, retinol, vitamin C, acids, ceramides and more, with concentrations, timelines and what not to mix.",
    cover: "neem/products/sample-niacinamide-serum-v1.jpg",
  },
  {
    id: "routines",
    label: "Routines",
    short: "Build a routine that works and that you keep",
    description:
      "Step-by-step skincare routines for every skin type and lifestyle: the right order to apply products, minimalist routines, routines for men, and how long to wait for results.",
    cover: "neem/routine/edit-routine-bg-v1.png",
  },
  {
    id: "skin-concerns",
    label: "Skin concerns",
    short: "Acne, dark spots, sensitivity, fine lines",
    description:
      "Practical guides to common skin concerns: acne, hyperpigmentation, sensitivity, a damaged skin barrier, purging and fine lines. What causes them and what helps.",
    cover: "neem/face-models/skincare_model_woman_02.png",
  },
  {
    id: "sun-care",
    label: "Sun care",
    short: "SPF, UV and skincare for sunny climates",
    description:
      "Everything about sun protection: how SPF and PA ratings work, how much sunscreen to apply, mineral versus chemical filters, and caring for skin in hot, sunny climates.",
    cover: "neem/paywall/paywall-plans-bg-v1.png",
  },
  {
    id: "skin-basics",
    label: "Skin basics",
    short: "Know your skin type and how skin works",
    description:
      "The foundations of skincare: how to find your skin type, how the skin barrier works, how to read an ingredient label and how to test new products safely.",
    cover: "neem/home/today-card-bg-v1.png",
  },
];

export function getCategory(id: CategoryId): Category {
  return categories.find((c) => c.id === id)!;
}
