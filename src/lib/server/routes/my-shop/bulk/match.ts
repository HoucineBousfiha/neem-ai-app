import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { matchRows } from "@/lib/server/marketplace/bulk";
import { BULK_MATCH_BATCH, type BulkMatches } from "@/shared/marketplace";

const str = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

/** The catalog products closest to each row of a shop's list: `{ rows: [{ brand, name }] }`. Changes nothing. */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  if (!body || !Array.isArray(body.rows) || body.rows.length === 0 || body.rows.length > BULK_MATCH_BATCH) return error("invalid_list", 400);
  const matches = await matchRows(
    userId,
    body.rows.map((row: Record<string, unknown> | null) => ({ brand: str(row?.brand, 80), name: str(row?.name, 160) })),
  );
  if (!matches) return error("no_shop", 404);
  const response: BulkMatches = matches;
  return Response.json(response, { headers: noStore });
}
