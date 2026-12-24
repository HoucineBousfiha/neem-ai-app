import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { markRefunded } from "@/lib/server/marketplace/returns";

import { ORDER_NUMBER } from "../../../../orders/[number]";
import { returnAnswer } from "../../../../orders/[number]/return";

/** The shop records the refund (or replacement) it owes on an accepted or won return. */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  return returnAnswer(await markRefunded(userId, number), "refunded");
}
