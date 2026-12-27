import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { areaParam } from "@/lib/server/marketplace/catalog";
import { scanListing } from "@/lib/server/marketplace/scan-match";
import { findScan } from "@/lib/server/product-scans";

/**
 * The marketplace listing one of the user's scans reads as ("Available from N shops"), for the
 * cities the buyer looks at (`city`); `listing` is null when none matches. A scan made from a listing has its own way
 * back to it, so it matches nothing here.
 */
export async function GET(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const scan = await findScan(userId, id);
  if (!scan) return error("not_found", 404);
  const listing = scan.catalogProductId || !scan.extraction ? null : await scanListing(scan.extraction, areaParam(request));
  return Response.json({ listing }, { headers: noStore });
}

export type ScanListingResponse = { listing: Awaited<ReturnType<typeof scanListing>> };
