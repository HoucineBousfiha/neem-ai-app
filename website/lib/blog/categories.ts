import type { Category, CategoryId } from "./types";

// Labels and introductions per language: blog.categories in lib/i18n/dict.

export const categories: Category[] = [
  { id: "ai-skincare", cover: "neem/auth/auth-bg.png" },
  { id: "ingredients", cover: "neem/products/sample-niacinamide-serum-v1.jpg" },
  { id: "routines", cover: "neem/routine/edit-routine-bg-v1.png" },
  { id: "skin-concerns", cover: "neem/face-models/skincare_model_woman_02.png" },
  { id: "sun-care", cover: "neem/paywall/paywall-plans-bg-v1.png" },
  { id: "skin-basics", cover: "neem/home/today-card-bg-v1.png" },
];

export function getCategory(id: CategoryId): Category {
  return categories.find((c) => c.id === id)!;
}
