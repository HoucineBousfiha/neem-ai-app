import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { saveLines } from "@/lib/server/marketplace/bulk";
import { BULK_SAVE_BATCH, type BulkLine, type BulkSaved, priceProblem } from "@/shared/marketplace";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : Number.NaN);

/**
 * Saves part of a shop's list: `{ lines: [{ slug, variantId, price, compareAtPrice, stock }] }`,
 * amounts in centimes, each size once. Answers for each line; a line that is wrong refuses them all
 * (the page checks them first). Idempotent.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  if (!body || !Array.isArray(body.lines) || body.lines.length === 0 || body.lines.length > BULK_SAVE_BATCH) return error("invalid_list", 400);
  const lines = body.lines.map(
    (line: Record<string, unknown> | null): BulkLine => ({
      slug: typeof line?.slug === "string" ? line.slug : "",
      variantId: typeof line?.variantId === "string" ? line.variantId.toLowerCase() : "",
      price: num(line?.price),
      compareAtPrice: line?.compareAtPrice === null || line?.compareAtPrice === undefined ? null : num(line.compareAtPrice),
      stock: num(line?.stock),
    }),
  );
  if (lines.some((line: BulkLine) => !UUID.test(line.variantId) || priceProblem(line) !== null) || new Set(lines.map((line: BulkLine) => line.variantId)).size !== lines.length) return error("invalid_list", 400);
  const saved = await saveLines(userId, lines);
  if (saved === "no_shop") return error("no_shop", 404);
  if (saved === "suspended") return error("shop_suspended", 403);
  const response: BulkSaved = saved;
  return Response.json(response, { headers: noStore });
}
