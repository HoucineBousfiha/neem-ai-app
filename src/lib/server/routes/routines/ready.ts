import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore } from "@/lib/server/http";
import { readyForRoutine, type ReadyProduct } from "@/lib/server/routine-products";

export type ReadyProductsResponse = { products: ReadyProduct[] };

/** The products delivered to the person that aren't in their routine yet, newest delivery first. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body: ReadyProductsResponse = { products: await readyForRoutine(userId) };
  return Response.json(body, { headers: noStore });
}
