// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { products, productScans, type ProductScan, type SkinProfileRow } from "@/db/schema";
import {
  isVerified,
  normalizedProductKey,
  overallScore,
  parseProductExtraction,
  parseRelevance,
  type ProductExtraction,
  type Relevance,
  unverifiedFields,
  type UnverifiedField,
} from "@/lib/product-analysis";
import { isUuid } from "@/lib/routine-schedule";
import { FOCUS_SOURCE, focusOf, focusRelevance, type SimulationFocus } from "@/lib/simulation-focus";
import { concernNames, focusWords } from "@/lib/server/focus-words";
import { trackEvent } from "@/lib/server/events";
import { fileDetails, signedImageUrl, signedOriginalUrl, userFolder } from "@/lib/server/imagekit";
import { type InputContent, structuredResponse } from "@/lib/server/openai";
import { stopwatch } from "@/lib/server/timing";
import { paidRead } from "@/lib/server/usage-limits";
import {
  type Locale,
  manualProductInstructions,
  PRODUCT_EXTRACTION_SCHEMA,
  productExtractionInstructions,
  RELEVANCE_SCHEMA,
  relevanceInput,
  relevanceInstructions,
} from "@/lib/server/simulation-prompts";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export type ProductScanDto = {
  id: string;
  status: ProductScan["status"];
  product: ProductExtraction;
  verified: boolean;
  unverified: UnverifiedField[];
  hasLabelPhoto: boolean;
  /** Signed, resized photo URL; null for a listing without images. */
  imageUrl: string | null;
  /** What its simulation is about (PLAN.md 7.15); null: describe the skin first. */
  focus: SimulationFocus | null;
  /** The marketplace product it was made from. */
  fromCatalog: boolean;
  /** Present when computed for `relevanceProfileId`. */
  relevance: Relevance | null;
  relevanceProfileId: string | null;
};

export function scanDto(row: ProductScan, imageWidth: number): ProductScanDto {
  return {
    id: row.id,
    status: row.status,
    product: row.extraction,
    verified: row.verified,
    unverified: unverifiedFields(row.extraction),
    hasLabelPhoto: row.labelImagePath !== null,
    imageUrl: row.frontImagePath ? signedImageUrl(row.frontImagePath, imageWidth) : null,
    focus: canSimulate(row) ? focusOf(row.extraction) : null,
    fromCatalog: row.catalogProductId !== null && row.extraction.source === "catalog",
    relevance: row.relevance,
    relevanceProfileId: row.relevanceProfileId,
  };
}

export async function findScan(userId: string, id: unknown) {
  if (!isUuid(id)) return null;
  const [row] = await db.select().from(productScans).where(and(eq(productScans.id, id), eq(productScans.userId, userId)));
  return row ?? null;
}

/**
 * The stored path of a photo the app just uploaded, after checking it is an image in the user's
 * own scans folder (the upload signature doesn't bind the folder, so this is where it's enforced).
 */
export async function ownedUpload(userId: string, fileId: unknown) {
  if (typeof fileId !== "string") return null;
  const file = await fileDetails(fileId);
  if (!file) return null;
  if (!file.path.startsWith(`${userFolder(userId)}/scans/`)) return null;
  if (file.fileType !== "image" || file.size > MAX_UPLOAD_BYTES) return null;
  return file.path;
}

/** The vision model reads the label photos (sent as short-lived signed, resized URLs). */
async function readLabel(paths: string[], locale: Locale) {
  const content: InputContent[] = [
    { type: "input_text", text: paths.length > 1 ? "Photo 1: front of the product. Photo 2: the label or ingredient list." : "Photo of the product." },
    ...paths.map((path): InputContent => ({ type: "input_image", image_url: signedOriginalUrl(path, "w-1600,q-85,f-jpg"), detail: "high" })),
  ];
  const timing = stopwatch("product_label", { photos: paths.length });
  const answer = await timing.stage("analyze", () =>
    structuredResponse({
      name: "product_label",
      instructions: productExtractionInstructions(locale),
      content,
      schema: PRODUCT_EXTRACTION_SCHEMA,
    }),
  );
  timing.done();
  return { extraction: parseProductExtraction(answer.json, "photo"), model: answer.model };
}

/**
 * Verified products join the shared catalog (brand, name, category; never the user's photo). Null
 * while the shared one is reported or no longer shared: this scan then stands on its own reading.
 */
async function catalogProduct(extraction: ProductExtraction) {
  if (!isVerified(extraction) || !extraction.name) return null;
  const [row] = await db
    .insert(products)
    .values({
      normalizedKey: normalizedProductKey(extraction.brand, extraction.name),
      brand: extraction.brand,
      name: extraction.name,
      category: extraction.category,
    })
    .onConflictDoUpdate({
      target: products.normalizedKey,
      // Keep the catalog's first verified reading; only fill in a missing category.
      set: { category: sql`coalesce(${products.category}, excluded.category)` },
    })
    .returning({ id: products.id, sharing: products.sharing });
  return row.sharing === "on" ? row.id : null;
}

type ScanResult =
  | { scan: ProductScan }
  | { error: "invalid_upload" | "analysis_failed" }
  // Too many readings in 24 hours (when the next one frees up), or readings are paused.
  | { error: "read_limit" | "ai_paused"; nextAt: string | null };

/**
 * Upload-and-analyze for a new product photo. `requestId` makes it idempotent: the same request
 * returns the scan it already made, without reading the label again.
 */
export async function createScan(
  userId: string,
  input: { requestId: string; fileId: unknown; locale: Locale },
): Promise<ScanResult> {
  const [existing] = await db
    .select()
    .from(productScans)
    .where(and(eq(productScans.userId, userId), eq(productScans.requestId, input.requestId)));
  if (existing) return { scan: existing };

  const path = await ownedUpload(userId, input.fileId);
  if (!path) return { error: "invalid_upload" };

  const read = await paidRead(userId, "product", () => readLabel([path], input.locale));
  if ("blocked" in read) return { error: read.blocked, nextAt: read.nextAt ?? null };
  const { extraction, model } = read.value;
  if (!extraction) return { error: "analysis_failed" };
  const productId = await catalogProduct(extraction);

  const [row] = await db
    .insert(productScans)
    .values({
      userId,
      requestId: input.requestId,
      frontImagePath: path,
      status: extraction.status,
      extraction,
      verified: isVerified(extraction),
      productId,
      model,
    })
    .onConflictDoNothing({ target: [productScans.userId, productScans.requestId] })
    .returning();
  // A concurrent duplicate of this request won: return its row.
  if (!row) {
    const [winner] = await db
      .select()
      .from(productScans)
      .where(and(eq(productScans.userId, userId), eq(productScans.requestId, input.requestId)));
    return { scan: winner };
  }
  await trackEvent(userId, "product_scanned", { status: row.status, verified: row.verified }, `product_scanned:${row.id}`);
  return { scan: row };
}

/** Recovery: add a photo of the ingredient list and read both photos again. */
export async function addLabelPhoto(scan: ProductScan, fileId: unknown, locale: Locale): Promise<ScanResult> {
  const path = await ownedUpload(scan.userId, fileId);
  // A listing's scan has no photo of the user's to read with it (and needs no label photo).
  if (!path || !scan.frontImagePath || scan.catalogProductId) return { error: "invalid_upload" };
  const front = scan.frontImagePath;
  const read = await paidRead(scan.userId, "product", () => readLabel([front, path], locale));
  if ("blocked" in read) return { error: read.blocked, nextAt: read.nextAt ?? null };
  const { extraction, model } = read.value;
  if (!extraction) return { error: "analysis_failed" };
  const productId = await catalogProduct(extraction);
  const [row] = await db
    .update(productScans)
    .set({
      labelImagePath: path,
      status: extraction.status,
      extraction,
      verified: isVerified(extraction),
      productId,
      model,
      // The product facts changed, so relevance must be worked out again.
      relevance: null,
      relevanceProfileId: null,
      updatedAt: new Date(),
    })
    .where(eq(productScans.id, scan.id))
    .returning();
  return { scan: row };
}

/**
 * Recovery when the photo can't be read: the user types the brand and name. Only the name is
 * known (source "manual"): no ingredients or claims are invented, so the simulation stays conservative.
 */
export async function enterManually(
  scan: ProductScan,
  input: { brand: string | null; name: string },
  locale: Locale,
): Promise<ScanResult> {
  const read = await paidRead(scan.userId, "product", () =>
    structuredResponse({
      name: "product_manual",
      instructions: manualProductInstructions(locale),
      content: [{ type: "input_text", text: JSON.stringify({ brand: input.brand, name: input.name }) }],
      schema: PRODUCT_EXTRACTION_SCHEMA,
    }),
  );
  if ("blocked" in read) return { error: read.blocked, nextAt: read.nextAt ?? null };
  const answer = read.value;
  const parsed = parseProductExtraction(answer.json, "manual");
  // Whatever the model returned, the typed name stands, and nothing from a label is claimed.
  const extraction: ProductExtraction = {
    status: "partial",
    brand: input.brand,
    name: input.name,
    category: parsed?.category ?? null,
    size: null,
    ingredients: [],
    actives: [],
    claims: [],
    confidence: "low",
    source: "manual",
    // The AI's plan for this kind of product (no label was read), or its category's.
    usage: parsed?.usage ?? null,
  };
  const [row] = await db
    .update(productScans)
    .set({
      status: "partial",
      extraction,
      verified: false,
      productId: null,
      model: answer.model,
      relevance: null,
      relevanceProfileId: null,
      updatedAt: new Date(),
    })
    .where(eq(productScans.id, scan.id))
    .returning();
  return { scan: row };
}

export const canSimulate = (scan: ProductScan) =>
  (scan.status === "identified" || scan.status === "partial") && !!(scan.extraction.name || scan.extraction.brand);

/**
 * How relevant the product is to the profile. Cached on the scan for the last profile it was
 * computed for, so opening the analysis and relevance screens again costs nothing.
 */
export async function ensureRelevance(scan: ProductScan, profile: SkinProfileRow, locale: Locale) {
  // Cached per profile and language (its notes are written in the user's language).
  if (scan.relevance && scan.relevanceProfileId === profile.id && scan.relevance.locale === locale) return scan;
  // Answers about this very product: how it relates to them follows from its facts, in code.
  if (profile.source === FOCUS_SOURCE) {
    const relevance = { ...focusRelevance(scan.extraction, profile.concerns, focusWords(locale), concernNames(locale), overallScore), locale };
    const [row] = await db.update(productScans).set({ relevance, relevanceProfileId: profile.id, updatedAt: new Date() }).where(eq(productScans.id, scan.id)).returning();
    return row;
  }
  const timing = stopwatch("relevance", { scanId: scan.id });
  const answer = await timing.stage("analyze", () =>
    structuredResponse({
      name: "relevance",
      instructions: relevanceInstructions(locale),
      content: [{ type: "input_text", text: relevanceInput(scan.extraction, profile.concerns) }],
      schema: RELEVANCE_SCHEMA,
    }),
  );
  timing.done();
  const parsed = parseRelevance(answer.json, scan.extraction, profile.concerns);
  if (!parsed) throw new Error("Relevance answer could not be validated");
  const relevance = { ...parsed, locale };
  const [row] = await db
    .update(productScans)
    .set({ relevance, relevanceProfileId: profile.id, updatedAt: new Date() })
    .where(eq(productScans.id, scan.id))
    .returning();
  return row;
}
