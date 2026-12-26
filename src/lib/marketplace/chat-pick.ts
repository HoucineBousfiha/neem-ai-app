import { type Href, router } from "expo-router";

import { type ChatProduct, type ChatSide, type ChatWish, shopProductsSearch } from "@/shared/marketplace";

// The two sheets a chat opens (PLAN.md 7.12): the shop's products (src/app/chat-product.tsx) and what
// a buyer is looking for (src/app/chat-wish.tsx). The chat opens them with a request, they answer it.
export type ChatProductRequest = {
  side: ChatSide;
  /** Whose products. */
  shop: string;
  /** Only what can be tried on a face, to invite the buyer to. */
  tryOn?: boolean;
  /** Only what is made for this. */
  wish?: ChatWish | null;
  onPick: (product: ChatProduct, simulate: boolean) => void;
};
let productRequest: ChatProductRequest | null = null;
let wishRequest: ((wish: ChatWish) => void) | null = null;

export function pickChatProduct(request: ChatProductRequest) {
  productRequest = request;
  router.push("/chat-product" as Href);
}
export const chatProductRequest = () => productRequest;

export function askWish(onSend: (wish: ChatWish) => void) {
  wishRequest = onSend;
  router.push("/chat-wish" as Href);
}
export const chatWishRequest = () => wishRequest;

/** The search that finds a shop's products: with words, for a wish, or only those to try. */
export const shopProductsPath = (...search: Parameters<typeof shopProductsSearch>) => `/api/${shopProductsSearch(...search)}` as const;
