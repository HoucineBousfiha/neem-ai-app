import { parseProfileEdit } from "@/lib/skin-profile";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { editSkinProfile, getSkinProfile } from "@/lib/server/skin-profiles";

/** One of the user's skin profiles (someone else's looks exactly like a missing one). */
export async function GET(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const profile = await getSkinProfile(userId, id);
  if (!profile) return error("not_found", 404);
  return Response.json(profile, { headers: noStore });
}

/** Review on the profile screen: change one concern's severity, or remove it. */
export async function PATCH(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const edit = parseProfileEdit(await jsonBody(request));
  if (!edit) return error("invalid_edit", 400);

  const result = await editSkinProfile(userId, id, edit);
  if ("error" in result) {
    const status = { not_found: 404, locked: 409, plus_required: 403, invalid_edit: 422 }[result.error];
    return error(result.error, status);
  }
  return Response.json(result.profile, { headers: noStore });
}
