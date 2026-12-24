import { requireAdmin } from "@/lib/server/admin";
import { error, noStore } from "@/lib/server/http";
import { type AdminUser, adminUsers, isAdminUserTab } from "@/lib/server/marketplace/admin-users";

export type AdminUsersResponse = { users: AdminUser[] };

/** Accounts, read-only: `?tab=all|sellers|plus&q=` (q: email, name or Clerk id). */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const params = new URL(request.url).searchParams;
  const tab = params.get("tab") ?? "all";
  if (!isAdminUserTab(tab)) return error("invalid_tab", 400);
  return Response.json({ users: await adminUsers(tab, (params.get("q") ?? "").slice(0, 120)) } satisfies AdminUsersResponse, { headers: noStore });
}
