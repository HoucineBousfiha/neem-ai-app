import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { disputeReturn } from "@/lib/server/marketplace/returns";

import { ORDER_NUMBER } from "../../[number]";
import { returnAnswer } from "../return";

/** The signed-in buyer asks Neem to decide their return (refused, or unanswered for 3 days). 409 `not_allowed` otherwise. */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const number = params.number ?? "";
  if (!ORDER_NUMBER.test(number)) return error("not_found", 404);
  return returnAnswer(await disputeReturn({ userId, number }), "disputed");
}
