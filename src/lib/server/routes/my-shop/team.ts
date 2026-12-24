import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { createInvite, type Team, type TeamInvite, teamOf } from "@/lib/server/marketplace/team";

export type TeamResponse = Team;
export type CreateInviteResponse = { token: string; invite: TeamInvite };

/** The shop's team, for its owner: members and the invitation links still waiting. 403 for staff. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const result = await teamOf(userId);
  if (result.status !== "ok") return error("not_owner", 403);
  return Response.json(result.value satisfies TeamResponse, { headers: noStore });
}

/** A new invitation link for staff (the token comes back once). 409 `team_full` or `suspended`. */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const result = await createInvite(userId);
  if (result.status === "not_owner") return error("not_owner", 403);
  if (result.status === "full") return error("team_full", 409);
  if (result.status === "suspended") return error("suspended", 409);
  if (result.status !== "ok") return error("not_found", 404);
  return Response.json(result.value satisfies CreateInviteResponse, { status: 201, headers: noStore });
}
