// Copied from src/shared/marketplace/verification.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The Verified badge (PLAN.md 7.2): a shop's owner sends a photo of one business document (ICE
// certificate, trade register extract or auto-entrepreneur card) with its number, and a photo of
// their ID. They are kept private, only admins see them; an admin approves (the badge shows) or
// turns them down with a note, and the owner can send again. Pure.

export const BUSINESS_DOCUMENTS = ["ice", "rc", "auto_entrepreneur"] as const;
export type BusinessDocument = (typeof BUSINESS_DOCUMENTS)[number];

export const isBusinessDocument = (value: unknown): value is BusinessDocument => BUSINESS_DOCUMENTS.includes(value as BusinessDocument);

/** Where a shop's badge request stands, for its owner. */
export type VerificationState = "none" | "pending" | "approved" | "rejected";

/** The ICE (identifiant commun de l'entreprise) is 15 digits. */
export const ICE_LENGTH = 15;
export const DOCUMENT_NUMBER_MAX = 20;
export const VERIFICATION_NOTE_MAX = 300;

/** A document number as typed: spaces, dots and dashes removed, letters upper-cased. */
export const cleanDocumentNumber = (value: string) => value.replace(/[\s.\-/]/g, "").toUpperCase();

/** Whether a number looks right for its document: 15 digits for an ICE, 1 to 20 letters and digits otherwise. */
export function documentNumberOk(document: BusinessDocument, value: string) {
  const number = cleanDocumentNumber(value);
  if (document === "ice") return new RegExp(`^\\d{${ICE_LENGTH}}$`).test(number);
  return /^[A-Z0-9]{1,20}$/.test(number);
}

export type VerificationInput = { document: BusinessDocument; number: string; documentFileId: string; idFileId: string };

export type VerificationCheck =
  | { ok: true; input: VerificationInput }
  | { ok: false; problem: "document" | "number" | "document_photo" | "id_photo" };

const fileId = (value: unknown) => (typeof value === "string" && /^[A-Za-z0-9_-]{4,64}$/.test(value) ? value : null);

/** Checks a badge request: the kind of business document, its number, and both uploaded photos (ImageKit file ids). */
export function checkVerification(body: unknown): VerificationCheck {
  const value = (body ?? {}) as { document?: unknown; number?: unknown; documentFileId?: unknown; idFileId?: unknown };
  if (!isBusinessDocument(value.document)) return { ok: false, problem: "document" };
  if (typeof value.number !== "string" || !documentNumberOk(value.document, value.number)) return { ok: false, problem: "number" };
  const documentFileId = fileId(value.documentFileId);
  if (!documentFileId) return { ok: false, problem: "document_photo" };
  const idFileId = fileId(value.idFileId);
  if (!idFileId) return { ok: false, problem: "id_photo" };
  return { ok: true, input: { document: value.document, number: cleanDocumentNumber(value.number), documentFileId, idFileId } };
}
