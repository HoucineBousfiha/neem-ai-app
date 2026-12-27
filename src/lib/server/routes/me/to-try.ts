import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore } from "@/lib/server/http";
import { productsToTry, type WaitingProduct } from "@/lib/server/marketplace/to-try";

export type ToTryResponse = { products: WaitingProduct[] };

/** The products kept on the website that wait to be simulated in the app, newest first. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body: ToTryResponse = { products: await productsToTry(userId) };
  return Response.json(body, { headers: noStore });
}
