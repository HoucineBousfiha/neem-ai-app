import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";
import { type AdminScanReport, adminScanReports } from "@/lib/server/scan-reports";

export type AdminScanReportsResponse = { reports: AdminScanReport[] };

/** Reported product analyses waiting for a check, oldest first. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  return Response.json({ reports: await adminScanReports() } satisfies AdminScanReportsResponse, { headers: noStore });
}
