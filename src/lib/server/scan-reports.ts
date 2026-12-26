// Server-only: "Report a problem with this analysis" on a product other people can get too (PLAN.md,
// risk 9). A shared scanned product is held back at once: other people's scans and routines go by
// their own reading until an admin has checked it. A marketplace product stays as it is (Neem
// reviewed its facts, and one report must not take a shop's product out): it waits for the admin, in
// the Reports tab with everything else people report (content-reports.ts).

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ProductScan } from "@/db/schema";
import type { ProductReportIssue } from "@/lib/product-analysis";
import { logAdminAction } from "@/lib/server/admin";

/** Records the report, once per person and scan (sending again replaces the message while it waits, never the product it is about). Its id, or null: nothing shared to check, or decided already. */
export async function reportScan(scan: ProductScan, report: { issue: ProductReportIssue; note: string | null }) {
  if (!scan.productId && !scan.catalogProductId) return null;
  const { rows } = await db.execute<{ id: string }>(sql`
    with report as (
      insert into product_scan_reports (user_id, scan_id, product_id, catalog_product_id, issue, note, reading)
      values (${scan.userId}, ${scan.id}::uuid, ${scan.productId}::uuid, ${scan.catalogProductId}::uuid, ${report.issue}, ${report.note}, ${JSON.stringify(scan.extraction)}::jsonb)
      on conflict (user_id, scan_id) do update set issue = excluded.issue, note = excluded.note
        where product_scan_reports.status = 'open'
      returning id, product_id
    ), held as (
      update products set sharing = 'flagged' where id in (select product_id from report) and sharing = 'on'
    )
    select id from report`);
  return rows[0]?.id ?? null;
}

/** keep: the analysis is right. stop: a scanned product is no longer shared. fixed: a marketplace product was corrected. */
export type ScanReportAction = "keep" | "stop" | "fixed";
const STATUS = { keep: "kept", stop: "stopped", fixed: "fixed" } as const;

/** Decides a report, and with it every other open one about the same product. Deciding the same way twice is a success. */
export async function resolveScanReport(adminId: string, reportId: string, action: ScanReportAction): Promise<"done" | "not_found" | "not_allowed"> {
  const result = await db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ status: string; product_id: string | null; catalog_product_id: string | null }>(sql`
      select status, product_id, catalog_product_id from product_scan_reports where id = ${reportId}::uuid for update`);
    const report = rows[0];
    if (!report) return { status: "not_found" as const };
    if (report.status === STATUS[action]) return { status: "repeat" as const };
    // "Stop sharing" is for scanned products, "Mark as fixed" for marketplace ones.
    if (report.status !== "open" || (action === "stop" && !report.product_id) || (action === "fixed" && !report.catalog_product_id)) return { status: "not_allowed" as const };
    await tx.execute(sql`
      update product_scan_reports set status = ${STATUS[action]}, resolved_at = now()
      where status = 'open' and (product_id = ${report.product_id}::uuid or catalog_product_id = ${report.catalog_product_id}::uuid)`);
    if (report.product_id) await tx.execute(sql`update products set sharing = ${action === "keep" ? "on" : "off"} where id = ${report.product_id}::uuid`);
    return { status: "done" as const, productId: report.product_id ?? report.catalog_product_id };
  });
  if (result.status === "repeat") return "done";
  if (result.status !== "done") return result.status;
  await logAdminAction(adminId, `scan_report.${action}`, { type: "product_scan_report", id: reportId }, { productId: result.productId });
  return "done";
}
