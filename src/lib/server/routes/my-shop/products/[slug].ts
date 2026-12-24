import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore } from "@/lib/server/http";
import { type OfferDraft, readOfferDraft, saveOffer } from "@/lib/server/marketplace/my-products";
import { checkOfferForm, type OfferForm } from "@/shared/marketplace";

export type OfferDraftResponse = OfferDraft;

const SLUG = /^[a-z0-9-]{1,120}$/;

/** A product the shop can sell, with its offer on it (null before it sells it). */
export async function GET(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!SLUG.test(slug)) return error("not_found", 404);
  const draft = await readOfferDraft(userId, slug);
  if (draft === "no_shop") return error("no_shop", 404);
  if (!draft) return error("not_found", 404);
  const body: OfferDraftResponse = draft;
  return Response.json(body, { headers: noStore });
}

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : Number.NaN);

/**
 * Saves the shop's offer on a product, live at once (or paused): `{ status, note, variants: [{
 * variantId, sold, price, compareAtPrice, stock }], locale }`, amounts in centimes. Idempotent.
 */
export async function PUT(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!SLUG.test(slug)) return error("not_found", 404);
  const body = await jsonBody(request);
  if (!body || !Array.isArray(body.variants) || body.variants.length > 40) return error("invalid_offer", 400);
  const form: OfferForm = {
    status: body.status === "paused" ? "paused" : "live",
    note: typeof body.note === "string" ? body.note.slice(0, 400) : "",
    variants: body.variants.map((variant: Record<string, unknown> | null) => ({
      variantId: typeof variant?.variantId === "string" ? variant.variantId : "",
      sold: variant?.sold === true,
      price: num(variant?.price),
      compareAtPrice: variant?.compareAtPrice === null || variant?.compareAtPrice === undefined ? null : num(variant.compareAtPrice),
      stock: num(variant?.stock),
    })),
  };
  const ids = new Set(form.variants.map((variant) => variant.variantId));
  const { problems, clean } = checkOfferForm(form, ids);
  if (!clean) return error("invalid_offer", 400, { problems });

  const result = await saveOffer(userId, slug, clean, localeOf(body.locale));
  switch (result.status) {
    case "saved":
      return new Response(null, { status: 204 });
    case "no_shop":
    case "not_found":
      return error(result.status, 404);
    case "suspended":
      return error("shop_suspended", 403);
    case "hidden":
      return error("offer_hidden", 403);
    default:
      return error("invalid_offer", 400);
  }
}
