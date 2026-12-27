import { error, noStore } from "@/lib/server/http";
import { productsForCode, type TryProduct } from "@/lib/server/marketplace/to-try";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";
import { readTryCode } from "@/shared/marketplace/try-code";

export type TryCodeResponse = { products: TryProduct[] };

/** `?code=`: the product a code from the website stands for. Public: a product page is too. */
export async function GET(request: Request) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const code = readTryCode(new URL(request.url).searchParams.get("code") ?? "");
    if (!code) return error("invalid_code", 400);
    const products = await productsForCode(code);
    if (products.length === 0) return error("not_found", 404);
    const body: TryCodeResponse = { products };
    return Response.json(body, { headers: noStore });
  });
}
