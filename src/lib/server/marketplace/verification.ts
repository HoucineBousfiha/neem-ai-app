// Server-only: the Verified badge (PLAN.md 7.2). The shop's owner sends a business document and
// their ID; both photos are checked to be the owner's own private uploads, then copied into a
// private folder of the owner's account (deleted with it) that only admins' signed URLs open. An
// admin approves (the shop's verified_at is set and the badge shows) or turns them down with a note.
// The owner hears the outcome in their inbox.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logAdminAction } from "@/lib/server/admin";
import { deleteFile, downloadImage, signedImageUrl, signedOriginalUrl, uploadPrivateFile, userFolder } from "@/lib/server/imagekit";
import { recordNotification } from "@/lib/server/notifications";
import { ownedUpload } from "@/lib/server/product-scans";
import type { BusinessDocument, VerificationInput, VerificationState } from "@/shared/marketplace";

export type MyVerification = {
  state: VerificationState;
  /** Why an admin turned the last request down. */
  note: string | null;
  submittedAt: string | null;
};

type DocumentEntry = { kind: BusinessDocument | "id"; path: string; number?: string };

const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());

/** Where the shop's badge request stands: verified, the last request's status, or none. */
export async function shopVerification(shopId: string, verified: boolean): Promise<MyVerification> {
  const { rows } = await db.execute<{ status: "pending" | "approved" | "rejected"; note: string | null; created_at: Date | string }>(sql`
    select status, note, created_at from shop_verifications where shop_id = ${shopId}::uuid order by created_at desc limit 1`);
  const last = rows[0];
  if (verified) return { state: "approved", note: null, submittedAt: iso(last?.created_at ?? null) };
  if (!last) return { state: "none", note: null, submittedAt: null };
  // Approved once but the badge was taken away since: a new request is needed.
  const state: VerificationState = last.status === "approved" ? "none" : last.status;
  return { state, note: last.status === "rejected" ? last.note : null, submittedAt: iso(last.created_at) };
}

export type SubmitResult = { status: "sent"; repeat: boolean } | { status: "not_owner" } | { status: "not_allowed" } | { status: "bad_photo"; which: "document" | "id" };

/**
 * The owner sends the badge request. Sending while one is in review returns that one (a retry);
 * a verified or suspended shop can't send. The photos must be the owner's own fresh uploads.
 */
export async function submitVerification(userId: string, input: VerificationInput): Promise<SubmitResult> {
  const { rows } = await db.execute<{ id: string; status: string; verified_at: Date | string | null; role: "owner" | "staff" }>(sql`
    select s.id, s.status, s.verified_at, m.role from shop_members m join shops s on s.id = m.shop_id where m.user_id = ${userId} limit 1`);
  const shop = rows[0];
  if (!shop || shop.role !== "owner") return { status: "not_owner" };
  if (shop.verified_at !== null || shop.status === "suspended") return { status: "not_allowed" };
  const { rows: pending } = await db.execute<{ id: string }>(sql`
    select id from shop_verifications where shop_id = ${shop.id}::uuid and status = 'pending' limit 1`);
  if (pending[0]) return { status: "sent", repeat: true };

  const [documentPath, idPath] = await Promise.all([ownedUpload(userId, input.documentFileId), ownedUpload(userId, input.idFileId)]);
  if (!documentPath) return { status: "bad_photo", which: "document" };
  if (!idPath) return { status: "bad_photo", which: "id" };
  const folder = `${userFolder(userId)}/verification`;
  const [documentCopy, idCopy] = await Promise.all([keepPrivately(documentPath, folder), keepPrivately(idPath, folder)]);
  const documents: DocumentEntry[] = [
    { kind: input.document, path: documentCopy, number: input.number },
    { kind: "id", path: idCopy },
  ];
  await db.execute(sql`
    insert into shop_verifications (shop_id, documents) values (${shop.id}::uuid, ${JSON.stringify(documents)}::jsonb)`);
  return { status: "sent", repeat: false };
}

/**
 * Moves an upload out of the scans folder (whose unused photos are cleaned up nightly) into the
 * account's private verification folder. ImageKit's plan allows no copies or moves (they count as
 * file versions), so the bytes are read back and uploaded again, then the upload is deleted.
 */
async function keepPrivately(path: string, folder: string) {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const kept = await uploadPrivateFile(`${folder}/${name}`, await downloadImage(signedOriginalUrl(path)));
  await deleteFile(path).catch(() => undefined);
  return kept;
}

export type PendingVerification = {
  id: string;
  shop: { slug: string; name: string; status: string };
  submittedAt: string;
  /** Each document with a short-lived signed URL (private files). */
  documents: { kind: DocumentEntry["kind"]; number: string | null; url: string }[];
};

/** Requests waiting for an admin, oldest first. */
export async function pendingVerifications(): Promise<PendingVerification[]> {
  const { rows } = await db.execute<{ id: string; slug: string; name: string; status: string; documents: DocumentEntry[]; created_at: Date | string }>(sql`
    select v.id, s.slug, s.name, s.status, v.documents, v.created_at
    from shop_verifications v join shops s on s.id = v.shop_id
    where v.status = 'pending' order by v.created_at asc limit 100`);
  return rows.map((row) => ({
    id: row.id,
    shop: { slug: row.slug, name: row.name, status: row.status },
    submittedAt: iso(row.created_at)!,
    documents: row.documents.map((document) => ({ kind: document.kind, number: document.number ?? null, url: signedImageUrl(document.path, 1600) })),
  }));
}

export type ReviewResult = { status: "reviewed"; repeat: boolean } | { status: "not_found" } | { status: "not_allowed" };

/**
 * An admin approves a request (the shop gets its badge) or turns it down with a note (the owner
 * sees it and can send again). Deciding the same way again is a success.
 */
export async function reviewVerification(adminId: string, id: string, decision: "approved" | "rejected", note: string | null): Promise<ReviewResult> {
  const result = await db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ status: "pending" | "approved" | "rejected"; shop_id: string }>(sql`
      select status, shop_id from shop_verifications where id = ${id}::uuid for update`);
    const request = rows[0];
    if (!request) return { status: "not_found" } as const;
    if (request.status === decision) return { status: "reviewed", repeat: true, shopId: request.shop_id } as const;
    if (request.status !== "pending") return { status: "not_allowed" } as const;
    await tx.execute(sql`
      update shop_verifications set status = ${decision}, note = ${note}, reviewed_by = ${adminId}, reviewed_at = now() where id = ${id}::uuid`);
    if (decision === "approved") await tx.execute(sql`update shops set verified_at = now(), updated_at = now() where id = ${request.shop_id}::uuid`);
    return { status: "reviewed", repeat: false, shopId: request.shop_id } as const;
  });
  if (result.status !== "reviewed") return result;
  if (!result.repeat) {
    await logAdminAction(adminId, decision === "approved" ? "shop.verify" : "shop.verify_reject", { type: "shop_verification", id }, note ? { note } : {});
    const { rows: owners } = await db.execute<{ user_id: string }>(sql`
      select user_id from shop_members where shop_id = ${result.shopId}::uuid and role = 'owner'`);
    for (const owner of owners) await recordNotification(owner.user_id, `shop-verification:${id}:${decision}`, { kind: "shop_verification", status: decision });
  }
  return { status: "reviewed", repeat: result.repeat };
}
