import { cron } from "inngest";

import { sweepDataCopies } from "@/lib/server/data-copy";
import { deleteOrphanUpload, findOrphanUploads, scansToTrim, trimScanPhotos } from "@/lib/server/photo-retention";
import { sweepRateLimits } from "@/lib/server/public-access";
import { sweepOldReads } from "@/lib/server/usage-limits";

import { inngest } from "../client";

// Scans handled per run; a backlog clears over the following nights.
const BATCH = 300;

/**
 * Every night: product photos older than 30 days are trimmed (the label photo deleted, the front
 * photo replaced by a small copy), as the Privacy Policy says. Each scan is its own step, so one
 * failure is retried alone and never holds back the others. Product photos uploaded but never used
 * (an abandoned or refused scan) are deleted after a day, and reading slots past their 24 hours
 * (usage-limits.ts) and the guest routes' rate-limit counters (public-access.ts) and old data-copy links are swept too.
 */
export const trimScanPhotosNightly = inngest.createFunction(
  {
    id: "trim-scan-photos",
    triggers: [cron("TZ=UTC 30 3 * * *")],
    concurrency: { limit: 1 },
  },
  async ({ step }) => {
    const ids = await step.run("find-scans", () => scansToTrim(BATCH));
    const outcomes: Record<string, number> = {};
    for (const id of ids) {
      const outcome = await step.run(`trim-${id}`, () => trimScanPhotos(id));
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    }
    const orphans = await step.run("find-orphan-uploads", () => findOrphanUploads());
    let orphansDeleted = 0;
    // A few per step: each is one ImageKit call, and a failed one is retried with its batch only.
    for (let i = 0; i < orphans.length; i += 25) {
      const batch = orphans.slice(i, i + 25);
      orphansDeleted += await step.run(`delete-orphans-${i}`, async () => {
        let deleted = 0;
        for (const file of batch) if (await deleteOrphanUpload(file)) deleted++;
        return deleted;
      });
    }
    const reads = await step.run("sweep-reads", () => sweepOldReads());
    const rateLimits = await step.run("sweep-rate-limits", () => sweepRateLimits());
    const dataCopies = await step.run("sweep-data-copies", () => sweepDataCopies());
    return { scans: ids.length, outcomes, orphans: orphansDeleted, reads, rateLimits, dataCopies };
  },
);
