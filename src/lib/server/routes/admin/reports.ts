import { requireAdmin } from "@/lib/server/admin";
import { type AdminReport, adminReports } from "@/lib/server/content-reports";
import { error, noStore } from "@/lib/server/http";

export type AdminReportsResponse = { reports: AdminReport[] };

/** What people reported: `?tab=open|decided`. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const tab = new URL(request.url).searchParams.get("tab") ?? "open";
  if (tab !== "open" && tab !== "decided") return error("invalid_tab", 400);
  return Response.json({ reports: await adminReports(tab) } satisfies AdminReportsResponse, { headers: noStore });
}
