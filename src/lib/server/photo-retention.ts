// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { batchDb, db } from "@/db";
import { productScans, routines, shopMessages, simulations } from "@/db/schema";
import { deleteFile, deleteFileById, searchFiles, signedOriginalUrl, uploadPrivateFile } from "@/lib/server/imagekit";

/** How long the photos of a product scan are kept as taken. */
export const PHOTO_RETENTION_DAYS = 30;
/** The small copy that replaces the front photo: enough for every place the app and the report show it. */
const THUMB_TRANSFORM = "w-640,c-at_max,q-80,f-webp";
// The copy sits next to the original under its name plus this, so a retry can always tell the two apart.
const THUMB_SUFFIX = ".thumb.webp";

/** Scans whose photos are past their 30 days, oldest first. */
export async function scansToTrim(limit: number, now = new Date()) {
  const cutoff = new Date(now.getTime() - PHOTO_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({ id: productScans.id })
    .from(productScans)
    // A listing's scan holds the catalog's own image, never the user's: nothing to trim.
    .where(and(isNull(productScans.photosTrimmedAt), isNull(productScans.catalogProductId), lt(productScans.createdAt, cutoff)))
    .orderBy(productScans.createdAt)
    .limit(limit);
  return rows.map((r) => r.id);
}

/**
 * One scan past its 30 days: the label photo is deleted, and the front photo is replaced by a small
 * copy everywhere it's used (the scan, its simulations, its routine), then deleted with every version
 * ImageKit kept. The product's name, brand and analysis stay. Safe to retry at any point: the label
 * photo is shown nowhere, so it goes first; the original goes last, once nothing points to it.
 */
export async function trimScanPhotos(scanId: string) {
  const [scan] = await db
    .select({ userId: productScans.userId, front: productScans.frontImagePath, label: productScans.labelImagePath })
    .from(productScans)
    .where(eq(productScans.id, scanId));
  if (!scan) return "gone";
  if (!scan.front) {
    await db.update(productScans).set({ labelImagePath: null, photosTrimmedAt: new Date() }).where(eq(productScans.id, scanId));
    return "missing";
  }

  const original = scan.front.endsWith(THUMB_SUFFIX) ? scan.front.slice(0, -THUMB_SUFFIX.length) : scan.front;
  if (scan.label) await deleteFile(scan.label);

  if (scan.front === original) {
    const response = await fetch(signedOriginalUrl(original, THUMB_TRANSFORM), { signal: AbortSignal.timeout(30_000) });
    // The photo is already missing: there is nothing left to shrink.
    if (response.status === 404) {
      await db.update(productScans).set({ labelImagePath: null, photosTrimmedAt: new Date() }).where(eq(productScans.id, scanId));
      return "missing";
    }
    if (!response.ok) throw new Error(`ImageKit thumbnail download failed: ${response.status}`);
    const thumb = await uploadPrivateFile(`${original}${THUMB_SUFFIX}`, new Uint8Array(await response.arrayBuffer()));

    const [updated] = await batchDb.batch([
      batchDb
        .update(productScans)
        .set({ frontImagePath: thumb, labelImagePath: null, photosTrimmedAt: new Date(), updatedAt: new Date() })
        .where(eq(productScans.id, scanId))
        .returning({ id: productScans.id }),
      batchDb
        .update(simulations)
        .set({ productSnapshot: sql`jsonb_set(${simulations.productSnapshot}, '{imagePath}', to_jsonb(${thumb}::text))` })
        .where(and(eq(simulations.userId, scan.userId), sql`${simulations.productSnapshot}->>'imagePath' = ${original}`)),
      batchDb
        .update(routines)
        .set({ productImagePath: thumb })
        .where(and(eq(routines.userId, scan.userId), eq(routines.productImagePath, original))),
    ]);
    // The account was deleted meanwhile: its folder is gone, so the copy must not stay behind.
    if (updated.length === 0) {
      await deleteFile(thumb);
      return "gone";
    }
  } else {
    await db.update(productScans).set({ labelImagePath: null, photosTrimmedAt: new Date() }).where(eq(productScans.id, scanId));
  }
  await deleteFile(original);
  return "trimmed";
}

// ---- Orphaned uploads ---------------------------------------------------------------------------

/** A photo or a document uploaded for a chat (neem/users/<id>/chats/<file>). */
export const isChatUpload = (path: string) => /^neem\/users\/[^/]+\/chats\/[^/]+$/.test(path);
const inChat = async (paths: string[]) =>
  (await db.select({ path: sql<string>`${shopMessages.extra}->'file'->>'path'` }).from(shopMessages).where(inArray(sql`${shopMessages.extra}->'file'->>'path'`, paths))).map((row) => row.path);

/** A product photo the app uploaded (neem/users/<id>/scans/<file>), not a copy the server made. */
export const isScanUpload = (path: string) => /^neem\/users\/[^/]+\/scans\/[^/]+$/.test(path) && !path.endsWith(THUMB_SUFFIX);

// Photos at least a day old (an upload is read within seconds; a day leaves any slow retry its
// time) and at most a week: the nightly run sees each one several times, so a missed night is
// caught up, without listing every photo ever kept. The app names its uploads "product…"
// (simulation-client.ts), so faces and frames aren't listed at all; isScanUpload checks the folder.
const ORPHAN_QUERY = 'path : "/neem/users/" AND type = "file" AND (name : "product" OR name : "chat") AND createdAt < "1d" AND createdAt > "7d"';
const PAGE = 500;
const MAX_PAGES = 20;

/**
 * Product photos uploaded but never used: the scan was abandoned before it was read, or the photo
 * was refused (too large, not an image). Nothing points to them, so they would stay in ImageKit for
 * good; the same for what was picked in a chat and never sent. Checked against every place a photo can
 * be referenced (scans, simulations, routines, chats).
 */
export async function findOrphanUploads() {
  const orphans: { fileId: string; path: string }[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const files = await searchFiles(ORPHAN_QUERY, page * PAGE, PAGE);
    const uploads = files.filter((f) => isScanUpload(f.path) || isChatUpload(f.path));
    if (uploads.length > 0) {
      const paths = uploads.map((f) => f.path);
      const used = new Set<string>();
      const [scans, sims, routineRows, sent] = await Promise.all([
        db
          .select({ front: productScans.frontImagePath, label: productScans.labelImagePath })
          .from(productScans)
          .where(or(inArray(productScans.frontImagePath, paths), inArray(productScans.labelImagePath, paths))),
        db
          .select({ path: sql<string>`${simulations.productSnapshot}->>'imagePath'` })
          .from(simulations)
          .where(inArray(sql`${simulations.productSnapshot}->>'imagePath'`, paths)),
        db.select({ path: routines.productImagePath }).from(routines).where(inArray(routines.productImagePath, paths)),
        inChat(paths),
      ]);
      for (const path of sent) used.add(path);
      for (const row of scans) [row.front, row.label].forEach((p) => p && used.add(p));
      for (const row of [...sims, ...routineRows]) if (row.path) used.add(row.path);
      orphans.push(...uploads.filter((f) => !used.has(f.path)));
    }
    if (files.length < PAGE) break;
  }
  return orphans;
}

/** Deletes one orphaned upload, unless a scan started using it since it was found. */
export async function deleteOrphanUpload(file: { fileId: string; path: string }) {
  const [scan] = await db
    .select({ id: productScans.id })
    .from(productScans)
    .where(or(eq(productScans.frontImagePath, file.path), eq(productScans.labelImagePath, file.path)))
    .limit(1);
  if (scan || (await inChat([file.path])).length > 0) return false;
  await deleteFileById(file.fileId);
  return true;
}
