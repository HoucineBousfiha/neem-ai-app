import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { submitVerification } from "@/lib/server/marketplace/verification";
import { checkVerification } from "@/shared/marketplace";

/**
 * The shop's owner asks for the Verified badge: `{ document, number, documentFileId, idFileId }`
 * (the photos are the owner's private uploads). Sending again while one is in review is a success.
 * 403 `not_owner` for staff or no shop; 409 `not_allowed` once verified or while suspended.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const check = checkVerification(await jsonBody(request));
  if (!check.ok) return error(`invalid_${check.problem}`, 400);
  const result = await submitVerification(userId, check.input);
  if (result.status === "not_owner") return error("not_owner", 403);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  if (result.status === "bad_photo") return error(`invalid_${result.which === "id" ? "id" : "document"}_photo`, 400);
  return Response.json({ ok: true, repeat: result.repeat }, { status: result.repeat ? 200 : 201 });
}
