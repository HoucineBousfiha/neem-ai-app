import { isAdmin } from "@/lib/server/admin";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore } from "@/lib/server/http";

export type AdminMeResponse = { admin: boolean };

/** Whether the signed-in account is a Neem admin: the website shows its admin area only then. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body: AdminMeResponse = { admin: await isAdmin(userId) };
  return Response.json(body, { headers: noStore });
}
