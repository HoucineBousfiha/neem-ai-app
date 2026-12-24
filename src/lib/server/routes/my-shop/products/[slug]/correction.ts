import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore } from "@/lib/server/http";
import { type CorrectionDraft, correctionDraft, submitCorrection } from "@/lib/server/marketplace/corrections";

export type CorrectionDraftResponse = CorrectionDraft;

const SLUG = /^[a-z0-9-]{1,120}$/;

/** What a published product says now, to suggest a fix to it, and the shop's suggestion waiting, if any. */
export async function GET(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!SLUG.test(slug)) return error("not_found", 404);
  const draft = await correctionDraft(userId, slug);
  if (draft === "no_shop") return error("no_shop", 404);
  if (!draft) return error("not_found", 404);
  return Response.json(draft satisfies CorrectionDraftResponse, { headers: noStore });
}

/**
 * Suggests a correction: `{ fields, name, categoryId, description, ingredients, note, locale }`
 * (shared/marketplace/corrections.ts), the description in `locale`. Sending again
 * replaces the shop's open suggestion. 400 `invalid_correction` with the problems; 429 `too_many`.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const slug = params.slug ?? "";
  if (!SLUG.test(slug)) return error("not_found", 404);
  const body = await jsonBody(request);
  if (!body) return error("invalid_correction", 400);
  const result = await submitCorrection(userId, slug, body, localeOf(body.locale));
  if (result.status === "no_shop") return error("no_shop", 404);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "too_many") return error("too_many", 429);
  if (result.status === "invalid") return Response.json({ error: "invalid_correction", problems: result.problems }, { status: 400 });
  return Response.json({ ok: true });
}
