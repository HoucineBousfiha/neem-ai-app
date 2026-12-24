import type { Href } from "expo-router";

import type { ProductReviewsResponse } from "@/lib/server/routes/marketplace/products/[slug]/reviews";

import { useCatalog } from "./catalog";

export type ProductReviews = ProductReviewsResponse;
export type ProductReview = ProductReviews["reviews"][number];

export const reviewsPath = (slug: string, before?: string | null): `/api/${string}` =>
  `/api/marketplace/products/${encodeURIComponent(slug)}/reviews${before ? `?before=${encodeURIComponent(before)}` : ""}`;

/** A product's rating and latest reviews (kept for the session like the rest of the catalog). */
export const useProductReviews = (slug: string | undefined) => useCatalog<ProductReviews>(slug ? reviewsPath(slug) : null);

/** Every review of a product. */
export const productReviewsHref = (slug: string) => ({ pathname: "/reviews/[slug]", params: { slug } }) as unknown as Href;

/** The review sheet for one of the buyer's orders. */
export const reviewOrderHref = (ref: string) => ({ pathname: "/orders/review", params: { ref } }) as unknown as Href;
