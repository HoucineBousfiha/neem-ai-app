import { isUuid } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { createPromotion, shopPromotions } from "@/lib/server/marketplace/promotions";
import { moroccoDay, type PromotionForm, promotionProblem, type ShopPromotions } from "@/shared/marketplace";

export type ShopPromotionsResponse = ShopPromotions;

/** The shop's promotions: running, planned and the latest ended; 404 without a shop. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await shopPromotions(userId);
  if (!body) return error("no_shop", 404);
  return Response.json(body satisfies ShopPromotionsResponse, { headers: noStore });
}

/**
 * Starts or plans one: `{ id, percent, from, to, products }`, whole days in Morocco, products by slug.
 * `id` is the caller's own, so a retry makes nothing twice. 409 `taken` with the products already in
 * another promotion.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  const id = typeof body?.id === "string" ? body.id.toLowerCase() : "";
  const products: unknown[] = Array.isArray(body?.products) ? body.products : [];
  if (!isUuid(id) || !products.every((slug) => typeof slug === "string")) return error("invalid_promotion", 400);
  const form: PromotionForm = {
    percent: typeof body?.percent === "number" ? body.percent : Number.NaN,
    from: typeof body?.from === "string" ? body.from : "",
    to: typeof body?.to === "string" ? body.to : "",
    products: products as string[],
  };
  const problem = promotionProblem(form, moroccoDay(new Date()));
  if (problem) return error(`invalid_${problem}`, 400);
  const result = await createPromotion(userId, id, form);
  if (result.status === "no_shop") return error("no_shop", 404);
  if (result.status === "suspended") return error("shop_suspended", 403);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "taken") return Response.json({ error: "taken", products: result.products }, { status: 409 });
  return Response.json({ ok: true }, { status: 201 });
}
