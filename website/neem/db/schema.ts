// Copied from src/db/schema.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
import { sql } from "drizzle-orm";
import {
  bigserial,
  type AnyPgColumn,
  bigint,
  customType,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  pgView,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { AssistantActionInput, AssistantActionKind, AssistantAttachment } from "../lib/assistant-types.ts";
import type { FaceFraming } from "../lib/face-framing.ts";
import type { ProductExtraction, ProductReportIssue, Relevance } from "../lib/product-analysis.ts";
import type { ReferenceInventory } from "../lib/reference-inventory.ts";
import type { LabelDirections } from "../lib/routine-schedule.ts";
import type { SimulationPlan } from "../lib/simulation-plan.ts";
import type { ProfileConcern } from "../lib/skin-profile.ts";
import type { LocalizedText } from "../shared/marketplace/localized.ts";
import type { BuyerUpdate, ShopUpdate } from "../shared/marketplace/order-status.ts";
import type { ChatAnswer, ChatAsk, ChatSending, ChatSide, ChatWish } from "../shared/marketplace/chat.ts";
import type { ReportDecision, ReportIssue, ReportKind } from "../shared/marketplace/reports.ts";

export const gender = pgEnum("gender", ["female", "male"]);

/**
 * Synthetic faces users pick from; images live in ImageKit. The base image is the immutable Day 0
 * of every simulation on that face: it is only ever read, never edited or replaced. To change a
 * face, add a new model (new slug and path) and deactivate the old one.
 */
export const faceModels = pgTable("face_models", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  gender: gender("gender").notNull(),
  skinTone: text("skin_tone"),
  // ImageKit path, e.g. "neem/face-models/women-01.png"
  baseImagePath: text("base_image_path").notNull(),
  // Where the head and the facial skin are in the base image; null until measured (such a face can't be simulated).
  framing: jsonb("framing").$type<FaceFraming>(),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * pending: the sign-up hasn't been checked yet (no credit). granted: this account got the one
 * free credit. ineligible: one of its emails already received a free credit on another account.
 */
export const freeCreditStatus = pgEnum("free_credit_status", ["pending", "granted", "ineligible"]);

export const users = pgTable("users", {
  // Clerk user id (e.g. "user_2abc...")
  id: text("id").primaryKey(),
  email: text("email"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  imageUrl: text("image_url"),
  locale: text("locale"),
  // Granted by the sync-clerk-user Inngest function once the email is known to be unused.
  freeCredits: integer("free_credits").notNull().default(0),
  freeCreditStatus: freeCreditStatus("free_credit_status").notNull().default("pending"),
  freeCreditDecidedAt: timestamp("free_credit_decided_at", { withTimezone: true }),
  // Set once, when the user saves the free simulation: the onboarding flow never opens again,
  // whatever happens to their plan later (Plus starting, expiring, renewing).
  freeSimulationCompletedAt: timestamp("free_simulation_completed_at", { withTimezone: true }),
  // Face picked on the choose-model screen.
  faceModelId: uuid("face_model_id").references(() => faceModels.id),
  // The city they buy from, the same on the phone and the website (PLAN.md 7.13). Null until they pick one.
  cityId: text("city_id").references((): AnyPgColumn => cities.id, { onDelete: "set null" }),
  // The cities whose products they look at besides that one (PLAN.md 7.17): ids, or "all"; null for none.
  shownCities: text("shown_cities").array(),
  // When the user acknowledged, once, that simulations are AI illustrations and not medical advice
  // (asked before their first simulation).
  disclaimerAcceptedAt: timestamp("disclaimer_accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

/**
 * One row per email address that ever received a free credit, keyed by a hash of the normalized
 * address. Rows survive account deletion, so deleting and re-creating an account with the same
 * email never earns a second credit.
 */
export const freeCreditClaims = pgTable("free_credit_claims", {
  emailHash: text("email_hash").primaryKey(),
  // No foreign key: the claim outlives the user row's personal data.
  userId: text("user_id").notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type FaceModel = typeof faceModels.$inferSelect;

/**
 * Neem Plus, mirrored from RevenueCat (the source of truth). Written by the RevenueCat webhook
 * (through Inngest) and by /api/billing/sync right after a purchase or restore; always refreshed
 * from RevenueCat's REST API, never from what the app claims.
 */
export const entitlements = pgTable("entitlements", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id),
  isPro: boolean("is_pro").notNull().default(false),
  // Store product of the latest purchase (e.g. "neem_plus_yearly"), from the webhook.
  productId: text("product_id"),
  // "yearly" | "monthly", derived from the product's duration.
  period: text("period"),
  // Null with isPro means no expiry (e.g. a lifetime grant from the RevenueCat dashboard).
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  // APP_STORE, PLAY_STORE, TEST_STORE… and SANDBOX or PRODUCTION, for support and analytics.
  store: text("store"),
  environment: text("environment"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Entitlement = typeof entitlements.$inferSelect;

/**
 * Shared product catalog. Product analysis (PLAN.md M3) writes it; until then it stays empty and
 * routines carry their own product details. `usageDirections` is set only when the label's
 * directions were verified, so it decides whether "follow the label" can be scheduled.
 */
export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  normalizedKey: text("normalized_key").notNull().unique(),
  brand: text("brand"),
  name: text("name").notNull(),
  category: text("category"),
  // ImageKit path of the product photo.
  imagePath: text("image_path"),
  usageDirections: jsonb("usage_directions").$type<LabelDirections>(),
  // The marketplace product this scanned product is, when matched: its shops' offers show after a scan.
  catalogProductId: uuid("catalog_product_id").references(() => catalogProducts.id, { onDelete: "set null" }),
  // flagged: someone reported its analysis, nobody else gets it until an admin has checked it.
  // off: the admin stopped sharing it (scan-reports.ts).
  sharing: text("sharing").$type<"on" | "flagged" | "off">().notNull().default("on"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const routineFrequency = pgEnum("routine_frequency", ["label", "daily", "custom"]);
export const routineStatus = pgEnum("routine_status", ["active", "paused"]);
export const routineSlot = pgEnum("routine_slot", ["morning", "evening"]);

/**
 * How a user uses one product: times of day, frequency, reminder. One routine per product per user
 * (`productKey`), so setting up the same product again edits it. Written only by the save-routine
 * Inngest function. Separate from the simulation's 90-day timeline: a routine has no end date.
 */
export const routines = pgTable(
  "routines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    // The analyzed product when there is one; the details below are a copy for display.
    productId: uuid("product_id").references(() => products.id),
    // Identifies the product within the user's routines (the catalog key, or brand + name).
    productKey: text("product_key").notNull(),
    productName: text("product_name").notNull(),
    productBrand: text("product_brand"),
    productCategory: text("product_category"),
    productImagePath: text("product_image_path"),
    // The marketplace product, delivered to them, this routine is for (PLAN.md 7.15). Null on routines from before.
    catalogProductId: uuid("catalog_product_id").references((): AnyPgColumn => catalogProducts.id, { onDelete: "set null" }),
    // The saved simulation this routine came from, when it was set up from one.
    simulationId: uuid("simulation_id").references(() => simulations.id),
    morning: boolean("morning").notNull(),
    evening: boolean("evening").notNull(),
    frequency: routineFrequency("frequency").notNull(),
    // Date.getDay() numbers for the custom frequency.
    weekdays: smallint("weekdays").array().notNull().default(sql`'{}'::smallint[]`),
    // The product's usage plan when the routine was set up (the AI's, from the product analysis):
    // what the "label" frequency schedules. Null on routines saved before plans existed.
    usagePlan: jsonb("usage_plan").$type<LabelDirections>(),
    // Push reminder times for the morning and the evening task (minutes after local midnight, in
    // each device's time zone), or null for none. Sent by the send-routine-reminders Inngest function.
    morningReminder: smallint("morning_reminder_minutes"),
    eveningReminder: smallint("evening_reminder_minutes"),
    status: routineStatus("status").notNull().default("active"),
    // The user's local calendar day the routine starts, and the first day without tasks while paused.
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    pausedOn: date("paused_on", { mode: "string" }),
    // The app request that last wrote this row: the app polls for it to confirm a save.
    lastRequestId: uuid("last_request_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("routines_user_product_unique").on(table.userId, table.productKey)],
);

/**
 * One row per completed task (routine, day, time of day): the primary key makes repeated taps and
 * retries harmless. Rows outlive schedule changes, so editing a routine never erases its history.
 */
export const routineCompletions = pgTable(
  "routine_completions",
  {
    routineId: uuid("routine_id")
      .notNull()
      .references(() => routines.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    date: date("date", { mode: "string" }).notNull(),
    slot: routineSlot("slot").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.routineId, table.date, table.slot] }),
    index("routine_completions_user_date_idx").on(table.userId, table.date),
  ],
);

export type Product = typeof products.$inferSelect;
export type Routine = typeof routines.$inferSelect;

export const devicePlatform = pgEnum("device_platform", ["ios", "android"]);

/**
 * Devices that receive routine reminders: one Firebase Cloud Messaging token each, with the
 * device's app language and time zone, so a reminder arrives in that language at local time.
 * A token belongs to whoever signed in on the device last; signing out removes it.
 */
export const pushDevices = pgTable(
  "push_devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    token: text("token").notNull().unique(),
    platform: devicePlatform("platform").notNull(),
    locale: text("locale").notNull(),
    timeZone: text("time_zone").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("push_devices_user_idx").on(table.userId)],
);

/**
 * One row per reminder sent (routine, device, local day, reminder time): the reminder sender never
 * sends the same reminder twice, even when a run is retried, while a new time set later that day
 * still gets its reminder. `sentAt` stays null until FCM accepted it.
 */
export const reminderDeliveries = pgTable(
  "reminder_deliveries",
  {
    routineId: uuid("routine_id")
      .notNull()
      .references(() => routines.id),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => pushDevices.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    // The reminder time it was sent for (minutes after local midnight).
    minutes: smallint("minutes").notNull().default(0),
    claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.routineId, table.deviceId, table.date, table.minutes] })],
);

export type PushDevice = typeof pushDevices.$inferSelect;

/**
 * A skin profile: the user's description and chips, read into concerns (severity, score, areas).
 * The user can edit it on the profile screen; `confirmedAt` is set when they move on to the
 * product scan, and from then on the row is frozen so simulations built on it stay reproducible.
 */
export const skinProfiles = pgTable(
  "skin_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    // The face picked when the profile was made (shown on the profile screen).
    faceModelId: uuid("face_model_id").references(() => faceModels.id),
    rawDescription: text("raw_description").notNull().default(""),
    selectedConcerns: text("selected_concerns").array().notNull().default(sql`'{}'::text[]`),
    locale: text("locale").notNull(),
    concerns: jsonb("concerns").$type<ProfileConcern[]>().notNull(),
    // "ai" when a model read the description; "chips" when only chips were picked (no model call).
    source: text("source").notNull(),
    model: text("model"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("skin_profiles_user_idx").on(table.userId, table.createdAt)],
);

export const productScanStatus = pgEnum("product_scan_status", ["identified", "partial", "unreadable", "not_skincare"]);

/**
 * One product photo (and optional ingredient-label photo) and what was read from it. `requestId`
 * makes the app's upload-and-analyze call idempotent. Relevance is cached for the last profile it
 * was computed against, so going back and forth never pays for it twice.
 */
export const productScans = pgTable(
  "product_scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    requestId: uuid("request_id").notNull(),
    // Private ImageKit paths under neem/users/<userId>/scans (the front one a small copy after 30 days).
    // A scan made from a marketplace listing (catalogProductId) has no photo of the user's: the
    // catalog's own public image when it has one, else null.
    frontImagePath: text("front_image_path"),
    labelImagePath: text("label_image_path"),
    status: productScanStatus("status").notNull(),
    extraction: jsonb("extraction").$type<ProductExtraction>().notNull(),
    verified: boolean("verified").notNull().default(false),
    // The catalog row, for verified products.
    productId: uuid("product_id").references(() => products.id),
    relevance: jsonb("relevance").$type<Relevance>(),
    relevanceProfileId: uuid("relevance_profile_id").references(() => skinProfiles.id),
    // Simulate on a listing (PLAN.md 7.2): the marketplace product this scan was made from, with
    // no camera and no label reading; its facts come from the catalog.
    catalogProductId: uuid("catalog_product_id").references((): AnyPgColumn => catalogProducts.id, { onDelete: "set null" }),
    model: text("model"),
    // Set once the photos are past the 30 days they're kept: the label photo deleted, the front
    // photo replaced by a small copy (see photo-retention.ts).
    photosTrimmedAt: timestamp("photos_trimmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("product_scans_user_request_unique").on(table.userId, table.requestId)],
);

/**
 * "Report a problem with this analysis" on a product other people can get too: a shared scanned
 * product (`productId`) or a marketplace one (`catalogProductId`). `reading` is what the person saw.
 * kept: an admin found it right. stopped: no longer shared. fixed: the marketplace product was
 * corrected. When the account is deleted the report stays, without the person or their words.
 */
export const productScanReports = pgTable(
  "product_scan_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    scanId: uuid("scan_id").references(() => productScans.id, { onDelete: "set null" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "cascade" }),
    catalogProductId: uuid("catalog_product_id").references((): AnyPgColumn => catalogProducts.id, { onDelete: "cascade" }),
    issue: text("issue").$type<ProductReportIssue>().notNull(),
    note: text("note"),
    reading: jsonb("reading").$type<ProductExtraction>().notNull(),
    status: text("status").$type<"open" | "kept" | "stopped" | "fixed">().notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [unique("product_scan_reports_user_scan_unique").on(table.userId, table.scanId), index("product_scan_reports_status_idx").on(table.status, table.createdAt)],
);

/**
 * Everything people report (PLAN.md 7.11), kept next to the feedback Sentry gets: marketplace pages,
 * reviews, AI results, and problems with Neem itself (`general`). `seen` is what was reported, copied
 * by the server at that moment. `scanReportId`: a reading other people get too, held back until it is
 * decided. When the account is deleted the report stays, without the person, their words or their content.
 */
export const contentReports = pgTable(
  "content_reports",
  {
    // Made by the sender, so a retry is the same report.
    id: uuid("id").primaryKey(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    // A visitor without an account, by their device's random id (never shown).
    guestId: text("guest_id"),
    kind: text("kind").$type<ReportKind>().notNull(),
    // The id of what was reported; null for `general`. No foreign key: it may be deleted since.
    subjectId: uuid("subject_id"),
    issue: text("issue").$type<ReportIssue>().notNull(),
    note: text("note"),
    seen: jsonb("seen").$type<ReportedContent>().notNull(),
    scanReportId: uuid("scan_report_id").references(() => productScanReports.id, { onDelete: "set null" }),
    locale: text("locale").notNull(),
    platform: text("platform").$type<"ios" | "android" | "web">().notNull(),
    appVersion: text("app_version"),
    // Its `report.id` tag in Sentry (the latest one sent about the same thing).
    sentryRef: uuid("sentry_ref"),
    status: text("status").$type<"open" | "upheld" | "dismissed">().notNull().default("open"),
    decision: text("decision").$type<ReportDecision>(),
    decisionNote: text("decision_note"),
    decidedBy: text("decided_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => [
    // One waiting report per person and thing: sending again replaces it.
    uniqueIndex("content_reports_user_open_unique").on(table.kind, table.subjectId, table.userId).where(sql`${table.status} = 'open'`),
    uniqueIndex("content_reports_guest_open_unique").on(table.kind, table.subjectId, table.guestId).where(sql`${table.status} = 'open'`),
    index("content_reports_status_idx").on(table.status, table.createdAt),
    index("content_reports_subject_idx").on(table.kind, table.subjectId),
  ],
);

/** What was reported, as the person saw it. */
export type ReportedContent = {
  title?: string | null;
  /** The brand, or who wrote the review. */
  by?: string | null;
  text?: string | null;
  /** An ImageKit path: public for a product, private for a simulation. */
  image?: string | null;
  rating?: number;
  day?: number;
  reading?: Pick<ProductExtraction, "brand" | "name" | "category" | "ingredients" | "claims"> & { actives: string[] };
};

/**
 * queued: created, waiting for the pipeline. planning: building the plan and summaries.
 * generating: Day 30/60/90 frames being edited. completed: every frame that isn't locked stored.
 * failed: stopped with at least one frame missing (finished frames are kept; retry redoes the rest).
 */
export const simulationSource = pgEnum("simulation_source", ["scan", "listing"]);

export const simulationStatus = pgEnum("simulation_status", ["queued", "planning", "generating", "completed", "failed"]);

/** What a simulation keeps of its product: the facts the app shows, frozen at the start. */
export type ProductSnapshot = {
  productId: string | null;
  name: string | null;
  brand: string | null;
  category: string | null;
  verified: boolean;
  /** Fields not confirmed by the label (see product-analysis unverifiedFields). */
  unverified: string[];
  /** The user's photo of it (private ImageKit path), the catalog's image (a listing), or none. */
  imagePath: string | null;
};

/**
 * One simulation: a face, a confirmed skin profile and a scanned product. Day 0 is the face model's
 * base image, recorded here as it was when the simulation started (never a copy, never edited).
 */
export const simulations = pgTable(
  "simulations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    // The app's request: repeated taps and retries of "Continue" return the same simulation.
    requestId: uuid("request_id").notNull(),
    faceModelId: uuid("face_model_id")
      .notNull()
      .references(() => faceModels.id),
    // The face model's own photo, as it was when the simulation started. Never modified.
    referenceImagePath: text("reference_image_path").notNull(),
    // The user's Day 0: the face model edited to show the confirmed skin profile (a private file),
    // or the reference itself when that edit wasn't possible. Null until that step has run.
    dayZeroImagePath: text("day_zero_image_path"),
    dayZeroCheck: jsonb("day_zero_check").$type<Record<string, unknown>>(),
    skinProfileId: uuid("skin_profile_id")
      .notNull()
      .references(() => skinProfiles.id),
    // The scan it was started from. (Becomes nullable in P1, when Simulate on a listing starts
    // simulations from catalogProductId without a scan: PLAN.md 7.6.)
    productScanId: uuid("product_scan_id")
      .notNull()
      .references(() => productScans.id),
    // scan: the user's photo of a product. listing: Simulate on a marketplace product (PLAN.md 7.2).
    source: simulationSource("source").notNull().default("scan"),
    catalogProductId: uuid("catalog_product_id").references(() => catalogProducts.id, { onDelete: "set null" }),
    status: simulationStatus("status").notNull().default("queued"),
    // The product as it was when the simulation started, so later corrections of the scan never
    // change this result. Null on simulations made before it was recorded (they read the scan).
    productSnapshot: jsonb("product_snapshot").$type<ProductSnapshot>(),
    // The relevance the plan was built from (the scan's own copy is re-worked out per profile).
    relevance: jsonb("relevance").$type<Relevance>(),
    plan: jsonb("plan").$type<SimulationPlan>(),
    // One line per day ("day0"…"day90") in the locale the simulation was made in.
    summaries: jsonb("summaries").$type<Record<"day0" | "day30" | "day60" | "day90", string>>(),
    locale: text("locale").notNull(),
    // Started with the free credit: at most one such simulation is open (queued → completed) at a time.
    usedFreeCredit: boolean("used_free_credit").notNull().default(false),
    // "Notify me when it's ready" on the preparing screen: a push goes out when it completes (then cleared).
    notifyWhenReady: boolean("notify_when_ready").notNull().default(false),
    imageModel: text("image_model").notNull(),
    imageQuality: text("image_quality").notNull(),
    imageSize: text("image_size").notNull(),
    textModel: text("text_model").notNull(),
    errorCode: text("error_code"),
    savedAt: timestamp("saved_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    // The flow's last step (routine setup) is behind the user: its routine saved, or skipped. Until
    // then, opening the simulation goes on to that step; after, History shows the timeline only.
    routineStepAt: timestamp("routine_step_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("simulations_user_request_unique").on(table.userId, table.requestId),
    index("simulations_user_idx").on(table.userId, table.createdAt),
    // At most one simulation in progress per user: concurrent "Continue" taps can't start two.
    uniqueIndex("simulations_one_active_per_user")
      .on(table.userId)
      .where(sql`status in ('queued', 'planning', 'generating')`),
  ],
);

/**
 * locked: not generated, because the free simulation shows Day 0 and Day 90 only (Day 30 and 60
 * are part of Neem Plus). Subscribing unlocks it: it becomes pending and is generated like any other.
 */
export const frameStatus = pgEnum("frame_status", ["pending", "generating", "completed", "failed", "locked"]);

/**
 * The generated frames of a simulation (Day 30, 60, 90), each edited from the Day 0 reference with
 * its own plan. A frame that completed is never generated again; retry only touches the others.
 * The free simulation's Day 30 and 60 start locked.
 */
export const simulationFrames = pgTable(
  "simulation_frames",
  {
    simulationId: uuid("simulation_id")
      .notNull()
      .references(() => simulations.id, { onDelete: "cascade" }),
    day: smallint("day").notNull(),
    status: frameStatus("status").notNull().default("pending"),
    // Private ImageKit path under neem/users/<userId>/simulations/<simulationId>.
    imagePath: text("image_path"),
    // Paid image generations for this frame, across runs and retries (capped).
    attempts: smallint("attempts").notNull().default(0),
    errorCode: text("error_code"),
    // The frame check's verdict and the provider's token usage, for QA and cost tracking.
    check: jsonb("check").$type<Record<string, unknown>>(),
    usage: jsonb("usage").$type<Record<string, unknown>>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.simulationId, table.day] })],
);

export type SkinProfileRow = typeof skinProfiles.$inferSelect;
export type ProductScan = typeof productScans.$inferSelect;
export type Simulation = typeof simulations.$inferSelect;
export type SimulationFrame = typeof simulationFrames.$inferSelect;

/**
 * What a face reference photo shows, area by area (read once by a vision model, then reused by
 * every simulation on that photo). Keyed by the immutable ImageKit path; not personal data.
 */
export const referenceInventories = pgTable("reference_inventories", {
  imagePath: text("image_path").primaryKey(),
  inventory: jsonb("inventory").$type<ReferenceInventory>().notNull(),
  model: text("model").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The user's skin on a face model: the face photo edited once to show a skin profile's concerns.
 * Keyed by the photo and the concerns, so the profile screen and the simulation's Day 0 share one
 * paid edit, and going back to an earlier profile state reuses it.
 */
export const personalizedFaces = pgTable(
  "personalized_faces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    // sha256 of the face photo's path and the concerns (see personalized-faces.ts).
    key: text("key").notNull(),
    referenceImagePath: text("reference_image_path").notNull(),
    concerns: jsonb("concerns").$type<ProfileConcern[]>().notNull(),
    // pending → ready | failed; superseded when the profile changed before it was made.
    status: text("status").$type<"pending" | "ready" | "failed" | "superseded">().notNull().default("pending"),
    imagePath: text("image_path"),
    // The edit's latest partial image while it is being made (unchecked: shown only while pending).
    previewPath: text("preview_path"),
    check: jsonb("check").$type<Record<string, unknown>>(),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // By key alone: an identical face and profile another user already has is reused (copied).
  (table) => [unique("personalized_faces_user_key_unique").on(table.userId, table.key), index("personalized_faces_key_idx").on(table.key)],
);

export type PersonalizedFace = typeof personalizedFaces.$inferSelect;

// ---- Neem Assistant (Neem Plus) ---------------------------------------------------------------------

/**
 * One conversation with the Neem Assistant. The app shows the user's latest open one; "Clear
 * conversation" deletes it, or archives it when it was saved. Conversation text is memory only: the assistant always reads the
 * user's profile, products, routines and simulations from their own tables, never from old messages.
 */
export const assistantConversations = pgTable(
  "assistant_conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    // "Save conversation": kept in Saved conversations, even once the user moves on (cleared from the
    // screen). Unsaved conversations are deleted when cleared.
    savedAt: timestamp("saved_at", { withTimezone: true }),
    // The user's first message, shortened: the conversation's name in the saved list.
    title: text("title"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("assistant_conversations_user_idx").on(table.userId, table.createdAt)],
);

export const assistantRole = pgEnum("assistant_role", ["user", "assistant"]);

/**
 * One message. A user message carries the app's `requestId`, so a resent message is answered once;
 * the reply points back to it (`replyTo`). Attachments are references only (an action, a
 * simulation, a product, a scan prompt), filled in from their own tables each time they're read.
 */
export const assistantMessages = pgTable(
  "assistant_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    role: assistantRole("role").notNull(),
    content: text("content").notNull(),
    requestId: uuid("request_id"),
    replyTo: uuid("reply_to"),
    attachments: jsonb("attachments").$type<AssistantAttachment[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("assistant_messages_conversation_idx").on(table.conversationId, table.createdAt),
    index("assistant_messages_user_idx").on(table.userId, table.createdAt),
    unique("assistant_messages_user_request_unique").on(table.userId, table.requestId),
    unique("assistant_messages_reply_unique").on(table.replyTo),
  ],
);

export const assistantActionStatus = pgEnum("assistant_action_status", [
  "proposed",
  "running",
  "completed",
  "failed",
  "cancelled",
  "expired",
]);

/**
 * Something the assistant offered to do (start a simulation, pause or resume a routine, tick a
 * task). Nothing happens until the user confirms it on its card; the confirmation runs the app's
 * own code path, with the action's id as its request id, so a repeated confirmation never does it twice.
 */
export const assistantActions = pgTable(
  "assistant_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    // The assistant message that offered it (no foreign key: the action is stored first).
    messageId: uuid("message_id").notNull(),
    kind: text("kind").$type<AssistantActionKind>().notNull(),
    input: jsonb("input").$type<AssistantActionInput>().notNull(),
    status: assistantActionStatus("status").notNull().default("proposed"),
    // What it led to, e.g. { simulationId } (no foreign key: deleting a simulation keeps the record).
    result: jsonb("result").$type<{ simulationId?: string }>(),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("assistant_actions_user_idx").on(table.userId, table.createdAt), index("assistant_actions_message_idx").on(table.messageId)],
);

export type AssistantConversation = typeof assistantConversations.$inferSelect;
export type AssistantMessage = typeof assistantMessages.$inferSelect;
export type AssistantAction = typeof assistantActions.$inferSelect;

// ---- Notification inbox --------------------------------------------------------------------------------

export type InboxNotificationData =
  | { kind: "routine_reminder"; routineId: string; date: string; slot: "morning" | "evening"; productName: string }
  | { kind: "simulation_ready"; simulationId: string; productName: string | null }
  | { kind: "simulation_failed"; simulationId: string; productName: string | null }
  | { kind: "shop_order"; orderNumber: string; total: number }
  // A buyer's order moved (shared/marketplace/order-status.ts, BuyerUpdate).
  | { kind: "order_update"; orderNumber: string; update: BuyerUpdate; shopName: string; total: number }
  // One of a shop's orders closed without the shop, or a return on it (ShopUpdate).
  | { kind: "shop_order_closed"; orderNumber: string; update: ShopUpdate }
  // An admin decided on the shop's Verified badge request (shared/marketplace/verification.ts).
  | { kind: "shop_verification"; status: "approved" | "rejected" }
  // An admin approved, rejected, suspended or reinstated the owner's shop (marketplace/admin-shops.ts).
  | { kind: "shop_status"; status: "approved" | "rejected" | "suspended" | "reinstated" }
  // Someone joined the owner's team, or a staff member was removed from a shop (marketplace/team.ts).
  | { kind: "shop_team"; event: "joined" | "removed"; shopName: string; memberName: string | null }
  // An admin published a product the shop added to the catalog, or sent it back (marketplace/admin-products.ts).
  | { kind: "product_review"; status: "published" | "rejected"; productName: string; slug: string }
  // An admin applied or dismissed the shop's suggested correction to a product (marketplace/corrections.ts).
  | { kind: "product_correction"; status: "applied" | "dismissed"; productName: string; slug: string; note: string | null }
  // A message waits in a chat: `chat` is the shop's slug for a buyer, the chat's id for a shop's team.
  | { kind: "chat"; side: ChatSide; chat: string; name: string | null };

/**
 * The in-app notification inbox: one row per notification the user was sent (a routine reminder,
 * "your simulation is ready"), whatever number of devices it reached. Facts only: the app writes
 * the text in its current language. `key` keeps a retried send from adding it twice.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    key: text("key").notNull(),
    data: jsonb("data").$type<InboxNotificationData>().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("notifications_user_key_unique").on(table.userId, table.key),
    index("notifications_user_idx").on(table.userId, table.createdAt),
  ],
);

export type InboxNotification = typeof notifications.$inferSelect;

/**
 * Funnel and abuse metrics, written by the server at each step it can vouch for (sign-up, skin
 * described, product scanned, simulation started and finished, routine saved, Plus started and
 * ended) and by the app for what only it sees (the paywall shown). `key` keeps a retried step from
 * counting twice. Not linked to `users`: deleting an account clears `user_id` and keeps the counts.
 * Never holds personal data (no email, no text the user wrote).
 */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id"),
    name: text("name").notNull(),
    props: jsonb("props").$type<Record<string, string | number | boolean | null>>().notNull().default({}),
    key: text("key").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("events_name_idx").on(table.name, table.createdAt), index("events_user_idx").on(table.userId)],
);

/**
 * One paid AI reading the user asked for directly (a product photo, a label photo, a typed product
 * name, a skin description) or one photo upload, counted against a rolling 24-hour limit (see
 * usage-limits.ts). A
 * reading that fails gives its slot back. Deleted with the account.
 */
export const aiReads = pgTable(
  "ai_reads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    // "listing": a shop's product photos read by the AI. "upload": a signed photo upload. Counted the same way (usage-limits.ts).
    kind: text("kind").$type<"product" | "skin" | "listing" | "upload">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ai_reads_user_idx").on(table.userId, table.kind, table.createdAt)],
);

/**
 * "Request a copy of my data": a private link sent by email (data-copy.ts). Only the token's hash
 * is stored; nothing is prepared or kept, the data is read when the link is opened.
 */
export const dataCopies = pgTable(
  "data_copies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    locale: text("locale").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("data_copies_user_idx").on(table.userId, table.createdAt)],
);

/**
 * Settings that change without a deploy: switches that pause the paid AI features and the daily
 * limits (see app-config-values.ts for the keys and their defaults). One row per key; a missing
 * row or an invalid value keeps the default. Edited with `npm run config`.
 */
export const appConfig = pgTable("app_config", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * What the AI cost each day (Morocco's days), per task and model: every OpenAI call adds to its row
 * (ai-costs.ts). Today's total against `dailyAiBudget` decides whether simulations are paused. Kept:
 * a few rows a day, no user in them.
 */
export const aiCosts = pgTable(
  "ai_costs",
  {
    day: date("day").notNull(),
    task: text("task").notNull(),
    model: text("model").notNull(),
    calls: integer("calls").notNull().default(0),
    /** Millionths of a US dollar. */
    costMicros: bigint("cost_micros", { mode: "number" }).notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.day, table.task, table.model] })],
);

/** The days the budget was reached. One row a day, so its alert is sent once. */
export const aiBudgetDays = pgTable("ai_budget_days", {
  day: date("day").primaryKey(),
  budgetUsd: integer("budget_usd").notNull(),
  reachedAt: timestamp("reached_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── Marketplace (PLAN.md 7.4) ───────────────────────────────────────────────────────────────────
// Money is integer centimes (MAD only); text shown to buyers in several languages is LocalizedText.
// Rules that move data between these tables (cart split, order moves, returns) live in
// src/shared/marketplace, never here.

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ─── Places and taxonomy (seeded by scripts/seed-marketplace.mts) ───────────────────────────────

/** Moroccan cities a shop can deliver to and a buyer can pick on Home. */
export const cities = pgTable(
  "cities",
  {
    id: text("id").primaryKey(), // the slug, e.g. "casablanca": stable in URLs and on devices
    names: jsonb("names").$type<LocalizedText>().notNull(),
    region: text("region"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  (table) => [index("cities_order_idx").on(table.sortOrder)],
);

export const brandStatus = pgEnum("brand_status", ["active", "hidden"]);

export const brands = pgTable("brands", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  // Public ImageKit path.
  logoPath: text("logo_path"),
  status: brandStatus("status").notNull().default("active"),
  createdAt: createdAt(),
});

export const categories = pgTable(
  "categories",
  {
    id: text("id").primaryKey(), // the slug, e.g. "serums"
    parentId: text("parent_id"),
    names: jsonb("names").$type<LocalizedText>().notNull(),
    // An icon name the app and the website both know (see category icons in the app).
    icon: text("icon"),
    sortOrder: integer("sort_order").notNull().default(0),
    // Products in it may be proposed for simulation (topical skincare, not makeup or tools).
    skincare: boolean("skincare").notNull().default(true),
    active: boolean("active").notNull().default(true),
  },
  (table) => [index("categories_parent_idx").on(table.parentId, table.sortOrder)],
);

// ─── The shared catalog: one row per real product, owned by Neem admins ─────────────────────────

/**
 * pending_review: a shop created it; only that shop sees it until an admin publishes it.
 * published: buyers see it. rejected: an admin refused it. hidden: taken down after publishing.
 */
export const catalogProductStatus = pgEnum("catalog_product_status", ["pending_review", "published", "rejected", "hidden"]);

/** AI proposes (proposed_*); an admin confirms (eligible / ineligible). Only `eligible` shows Simulate. */
export const simulationEligibility = pgEnum("simulation_eligibility", ["proposed_yes", "proposed_no", "eligible", "ineligible"]);

/** Where a fact about a product comes from; AI never invents it (PLAN.md 7.2). */
export type FactSource = "label" | "brand" | "seller" | "admin";

export type ProductIngredients = {
  /** INCI names, in label order. */
  inci: string[];
  source: FactSource;
};

export type ProductUsage = { text: LocalizedText; source: FactSource };

/** An image of the product: a public ImageKit path, in display order. */
export type ProductImage = { path: string; width?: number; height?: number };

/** Postgres full-text vector (catalog search). */
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const catalogProducts = pgTable(
  "catalog_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id),
    name: text("name").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
    description: jsonb("description").$type<LocalizedText>().notNull().default({}),
    benefits: jsonb("benefits").$type<LocalizedText[]>().notNull().default([]),
    ingredients: jsonb("ingredients").$type<ProductIngredients>(),
    // Skin concerns it's meant for (the same values as skin profiles), when the source supports it.
    concerns: text("concerns").array().notNull().default(sql`'{}'::text[]`),
    attributes: jsonb("attributes").$type<Record<string, string | number | boolean>>().notNull().default({}),
    usage: jsonb("usage").$type<ProductUsage>(),
    images: jsonb("images").$type<ProductImage[]>().notNull().default([]),
    status: catalogProductStatus("status").notNull().default("pending_review"),
    simulation: simulationEligibility("simulation").notNull().default("proposed_no"),
    // What the simulation engine needs beyond the product facts (filled when simulation is confirmed).
    simulationConfig: jsonb("simulation_config").$type<Record<string, unknown>>(),
    // The shop whose listing created it (sees it while pending); null when an admin created it.
    createdByShopId: uuid("created_by_shop_id"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    // Search (PLAN.md 7.2): name, brand, category, concerns and ingredients, lower-cased and without
    // accents, kept up to date by a trigger (migration 0031); a full-text vector and trigram index over it.
    searchText: text("search_text").notNull().default(""),
    searchVector: tsvector("search_vector").generatedAlwaysAs(sql`to_tsvector('simple', search_text)`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("catalog_products_search_idx").using("gin", table.searchVector),
    index("catalog_products_search_trgm_idx").using("gin", sql`${table.searchText} gin_trgm_ops`),
    index("catalog_products_status_idx").on(table.status, table.categoryId),
    index("catalog_products_brand_idx").on(table.brandId),
    // One product per brand and name, so a second shop's listing matches instead of duplicating.
    uniqueIndex("catalog_products_brand_name_unique").on(table.brandId, sql`lower(${table.name})`),
  ],
);

/** Sizes or formulas of a product (30 ml, 60 ml). Every product has at least one. */
export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => catalogProducts.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    sizeValue: integer("size_value"),
    sizeUnit: text("size_unit"), // ml, g, pcs
    barcode: text("barcode"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  (table) => [unique("product_variants_product_label_unique").on(table.productId, table.label)],
);

/** A shop's suggested correction to shared product data; an admin applies or dismisses it. */
export const productCorrections = pgTable("product_corrections", {
  id: uuid("id").primaryKey().defaultRandom(),
  productId: uuid("product_id")
    .notNull()
    .references(() => catalogProducts.id, { onDelete: "cascade" }),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shops.id, { onDelete: "cascade" }),
  userId: text("user_id"),
  changes: jsonb("changes").$type<Record<string, unknown>>().notNull(),
  note: text("note"),
  status: text("status").$type<"open" | "applied" | "dismissed">().notNull().default("open"),
  createdAt: createdAt(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

// ─── Shops ──────────────────────────────────────────────────────────────────────────────────────

/**
 * draft: being filled in. pending: sent for approval. approved: selling. rejected: refused (can
 * edit and send again). suspended: taken off the marketplace by an admin.
 */
export const shopStatus = pgEnum("shop_status", ["draft", "pending", "approved", "rejected", "suspended"]);

export const shops = pgTable(
  "shops",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    // Public ImageKit paths.
    logoPath: text("logo_path"),
    coverPath: text("cover_path"),
    bio: jsonb("bio").$type<LocalizedText>().notNull().default({}),
    cityId: text("city_id").references(() => cities.id),
    // E.164 (+212…), see shared/marketplace/phone.ts.
    phone: text("phone"),
    whatsapp: text("whatsapp"),
    instagram: text("instagram"),
    status: shopStatus("status").notNull().default("draft"),
    // The "Verified" badge: business documents checked by an admin (shop_verifications).
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    // Listings taken off the marketplace by an admin, while the shop itself stays.
    listingsHiddenAt: timestamp("listings_hidden_at", { withTimezone: true }),
    ratingAvg: integer("rating_avg"), // ×100 (4.8 ★ = 480); null until the first review
    ratingCount: integer("rating_count").notNull().default(0),
    // The shop accepted Neem's return policy (needed to send the shop for approval).
    returnPolicyAcceptedAt: timestamp("return_policy_accepted_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("shops_status_idx").on(table.status)],
);

export const shopRole = pgEnum("shop_role", ["owner", "staff"]);

/** Who runs a shop. An account belongs to at most one shop (PLAN.md 7.2); a shop has one owner. */
export const shopMembers = pgTable(
  "shop_members",
  {
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: shopRole("role").notNull(),
    invitedBy: text("invited_by"),
    // The morning email about what the shop has to do (PLAN.md 7.14): each member's own choice.
    dailyEmail: boolean("daily_email").notNull().default(true),
    joinedAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.shopId, table.userId] }),
    uniqueIndex("shop_members_one_shop_per_user").on(table.userId),
    uniqueIndex("shop_members_one_owner").on(table.shopId).where(sql`role = 'owner'`),
  ],
);

/** An invitation link to join a shop's team. Only the token's hash is stored. */
export const shopInvites = pgTable("shop_invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shops.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  role: shopRole("role").notNull().default("staff"),
  createdBy: text("created_by").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedBy: text("used_by"),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const verificationStatus = pgEnum("verification_status", ["pending", "approved", "rejected"]);

/** Business documents sent for the Verified badge; private ImageKit paths, seen only by admins. */
export const shopVerifications = pgTable(
  "shop_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    documents: jsonb("documents").$type<{ kind: "ice" | "rc" | "auto_entrepreneur" | "id"; path: string; number?: string }[]>().notNull(),
    status: verificationStatus("status").notNull().default("pending"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    note: text("note"),
    createdAt: createdAt(),
  },
  (table) => [index("shop_verifications_shop_idx").on(table.shopId, table.createdAt)],
);

/** The cities a shop delivers to, with its fee for each (PLAN.md 7.2). */
export const shopDeliveryZones = pgTable(
  "shop_delivery_zones",
  {
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    cityId: text("city_id")
      .notNull()
      .references(() => cities.id),
    fee: integer("fee").notNull(),
    freeOver: integer("free_over"),
    etaDays: smallint("eta_days"),
  },
  (table) => [primaryKey({ columns: [table.shopId, table.cityId] }), check("shop_delivery_zones_fee_check", sql`${table.fee} >= 0`)],
);

export const shopActionKind = pgEnum("shop_action_kind", ["warning", "listings_hidden", "listings_restored", "suspended", "reinstated"]);

/** Enforcement record: what admins did to a shop and why (returns policy, counterfeits, …). */
export const shopActions = pgTable(
  "shop_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    kind: shopActionKind("kind").notNull(),
    reason: text("reason").notNull(),
    adminId: text("admin_id").notNull(),
    returnRequestId: uuid("return_request_id"),
    createdAt: createdAt(),
  },
  (table) => [index("shop_actions_shop_idx").on(table.shopId, table.createdAt)],
);

// ─── Offers: a shop's price and stock for a catalog product ─────────────────────────────────────

export const offerStatus = pgEnum("offer_status", ["live", "paused", "hidden"]);

/** One per shop and product. `hidden`: taken down by an admin (the shop can't relist it). */
export const offers = pgTable(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => catalogProducts.id),
    status: offerStatus("status").notNull().default("live"),
    // The shop's own words about its offer (e.g. "Pharmacy stock, expiry 2028").
    note: jsonb("note").$type<LocalizedText>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [unique("offers_shop_product_unique").on(table.shopId, table.productId), index("offers_product_idx").on(table.productId, table.status)],
);

/** Price and stock per variant. `reserved`: units held by open orders (placed → shipped). */
export const offerVariants = pgTable(
  "offer_variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id),
    price: integer("price").notNull(),
    // The former price, shown struck through during a promotion.
    compareAtPrice: integer("compare_at_price"),
    stock: integer("stock").notNull().default(0),
    reserved: integer("reserved").notNull().default(0),
    active: boolean("active").notNull().default(true),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique("offer_variants_offer_variant_unique").on(table.offerId, table.variantId),
    check("offer_variants_price_check", sql`${table.price} > 0`),
    check("offer_variants_stock_check", sql`${table.stock} >= 0 and ${table.reserved} >= 0 and ${table.reserved} <= ${table.stock}`),
  ],
);

/**
 * A shop's promotion (PLAN.md 7.6): a percentage off some of its products, from Morocco's midnight
 * to midnight. Nothing starts or ends it: buyers' prices are read through `offerVariantsNow`.
 */
export const promotions = pgTable(
  "promotions",
  {
    // Made by the device, so sending the same one twice makes one.
    id: uuid("id").primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    percent: smallint("percent").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    // Ended early (or cancelled before it began).
    stoppedAt: timestamp("stopped_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index("promotions_shop_idx").on(table.shopId, table.endsAt),
    check("promotions_percent_check", sql`${table.percent} between 5 and 70`),
    check("promotions_days_check", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

export const promotionOffers = pgTable(
  "promotion_offers",
  {
    promotionId: uuid("promotion_id")
      .notNull()
      .references(() => promotions.id, { onDelete: "cascade" }),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.promotionId, table.offerId] }), index("promotion_offers_offer_idx").on(table.offerId)],
);

/**
 * Prices a shop had before (written by a trigger), so a promotion strikes through its lowest price of
 * the last 30 days, never one raised just before it.
 */
export const offerPriceHistory = pgTable(
  "offer_price_history",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    offerVariantId: uuid("offer_variant_id")
      .notNull()
      .references(() => offerVariants.id, { onDelete: "cascade" }),
    price: integer("price").notNull(),
    since: timestamp("since", { withTimezone: true }).notNull(),
    until: timestamp("until", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("offer_price_history_variant_idx").on(table.offerVariantId, table.until)],
);

/**
 * `offer_variants` as buyers see it now: the promotion's price while one runs. Every price shown or
 * charged to a buyer is read here (migration 0042); shops and admins edit `offerVariants`.
 */
export const offerVariantsNow = pgView("offer_variants_now", {
  id: uuid("id").notNull(),
  offerId: uuid("offer_id").notNull(),
  variantId: uuid("variant_id").notNull(),
  price: integer("price").notNull(),
  compareAtPrice: integer("compare_at_price"),
  stock: integer("stock").notNull(),
  reserved: integer("reserved").notNull(),
  active: boolean("active").notNull(),
  /** The running promotion's last day in Morocco. */
  promoUntil: date("promo_until"),
}).existing();

// ─── Carts, checkouts and orders ────────────────────────────────────────────────────────────────

/**
 * A signed-in buyer's cart (a guest's lives on the device and is priced through the public cart
 * route; it merges into this one at sign-in). Prices are never stored: the server reprices.
 */
export const cartItems = pgTable(
  "cart_items",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    offerVariantId: uuid("offer_variant_id")
      .notNull()
      .references(() => offerVariants.id, { onDelete: "cascade" }),
    quantity: smallint("quantity").notNull(),
    addedAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.offerVariantId] })],
);

/** One "Place order" tap: the contact and address, split into one order per shop. */
export const checkouts = pgTable(
  "checkouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // The signed-in buyer, or null for a guest (identified by `guestId`, a random id on the device).
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    guestId: text("guest_id"),
    // The tap's id: retries of the same tap return the same orders.
    requestId: uuid("request_id").notNull().unique(),
    contactName: text("contact_name").notNull(),
    phone: text("phone").notNull(), // E.164
    cityId: text("city_id")
      .notNull()
      .references(() => cities.id),
    address: text("address").notNull(),
    note: text("note"),
    locale: text("locale").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("checkouts_user_idx").on(table.userId), index("checkouts_phone_idx").on(table.phone)],
);

export const orderStatus = pgEnum("order_status", ["placed", "confirmed", "shipped", "delivered", "cancelled", "rejected", "returned"]);
export const orderActor = pgEnum("order_actor", ["buyer", "shop", "admin", "system"]);

/** One shop's part of a checkout. Contact details are copied from the checkout for the shop's records. */
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Short, human number for phone calls ("NM-7K3Q9P").
    number: text("number").notNull().unique(),
    checkoutId: uuid("checkout_id")
      .notNull()
      .references(() => checkouts.id),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    // A guest follows the order with a private link; only the token's SHA-256 is stored.
    guestTokenHash: text("guest_token_hash").unique(),
    status: orderStatus("status").notNull().default("placed"),
    subtotal: integer("subtotal").notNull(),
    deliveryFee: integer("delivery_fee").notNull(),
    total: integer("total").notNull(),
    contactName: text("contact_name").notNull(),
    phone: text("phone").notNull(),
    cityId: text("city_id")
      .notNull()
      .references(() => cities.id),
    address: text("address").notNull(),
    cancelReason: text("cancel_reason"),
    placedAt: createdAt(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("orders_shop_idx").on(table.shopId, table.status, table.placedAt),
    index("orders_user_idx").on(table.userId, table.placedAt),
    index("orders_phone_idx").on(table.phone),
    // The 48-hour auto-cancel scans placed orders by age.
    index("orders_placed_idx").on(table.placedAt).where(sql`status = 'placed'`),
  ],
);

/** What was ordered, frozen as it was (later catalog or price edits never change an order). */
export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    offerVariantId: uuid("offer_variant_id").references(() => offerVariants.id, { onDelete: "set null" }),
    productId: uuid("product_id").references(() => catalogProducts.id, { onDelete: "set null" }),
    snapshot: jsonb("snapshot").$type<{ name: string; brand: string; variant: string; imagePath: string | null }>().notNull(),
    unitPrice: integer("unit_price").notNull(),
    quantity: smallint("quantity").notNull(),
  },
  (table) => [index("order_items_order_idx").on(table.orderId), index("order_items_product_idx").on(table.productId)],
);

/** Every status change, for the order's timeline and as the audit trail. */
export const orderEvents = pgTable(
  "order_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: orderStatus("status").notNull(),
    actor: orderActor("actor").notNull(),
    actorId: text("actor_id"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (table) => [index("order_events_order_idx").on(table.orderId, table.createdAt)],
);

export const returnStatus = pgEnum("return_status", ["requested", "accepted", "refused", "disputed", "resolved_buyer", "resolved_shop", "refunded"]);

/** A return under Neem's policy (shared/marketplace/returns.ts), up to a dispute an admin decides. */
export const returnRequests = pgTable(
  "return_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    items: jsonb("items").$type<{ orderItemId: string; quantity: number }[]>().notNull(),
    reason: text("reason").notNull(),
    details: text("details"),
    // Private ImageKit paths.
    photos: jsonb("photos").$type<string[]>().notNull().default([]),
    status: returnStatus("status").notNull().default("requested"),
    shopNote: text("shop_note"),
    adminNote: text("admin_note"),
    decidedBy: text("decided_by"),
    requestedAt: createdAt(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    disputedAt: timestamp("disputed_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
  },
  (table) => [
    index("return_requests_order_idx").on(table.orderId),
    index("return_requests_open_idx").on(table.status).where(sql`status in ('requested', 'disputed')`),
  ],
);

// ─── Reviews, favorites, history ────────────────────────────────────────────────────────────────

export const reviewStatus = pgEnum("review_status", ["visible", "hidden"]);

/** One review per delivered order line ("verified purchase" by construction). */
export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderItemId: uuid("order_item_id")
      .notNull()
      .unique()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => catalogProducts.id, { onDelete: "cascade" }),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    productRating: smallint("product_rating").notNull(),
    shopRating: smallint("shop_rating").notNull(),
    text: text("text"),
    locale: text("locale").notNull(),
    status: reviewStatus("status").notNull().default("visible"),
    createdAt: createdAt(),
  },
  (table) => [
    index("reviews_product_idx").on(table.productId, table.createdAt),
    index("reviews_shop_idx").on(table.shopId),
    check("reviews_rating_check", sql`${table.productRating} between 1 and 5 and ${table.shopRating} between 1 and 5`),
  ],
);

export const favorites = pgTable(
  "favorites",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => catalogProducts.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.productId] })],
);

/**
 * Products a person asked to see on themselves from the website (PLAN.md 7.15), waiting in the app
 * until they simulate them or put them aside.
 */
export const productsToTry = pgTable(
  "products_to_try",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => catalogProducts.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.productId] })],
);

/** Signed-in buyers' recently viewed products (guests keep theirs on the device). */
export const recentlyViewed = pgTable(
  "recently_viewed",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => catalogProducts.id, { onDelete: "cascade" }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.productId] }), index("recently_viewed_user_idx").on(table.userId, table.viewedAt)],
);

/** Shops a signed-in buyer visited, for their browsing history (guests keep theirs on the device). */
export const viewedShops = pgTable(
  "viewed_shops",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.shopId] }), index("viewed_shops_user_idx").on(table.userId, table.viewedAt)],
);

/** Shops a buyer follows (PLAN.md 7.6): their new products show in the buyer's Favorites. */
export const followedShops = pgTable(
  "followed_shops",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.shopId] }), index("followed_shops_shop_idx").on(table.shopId)],
);

/**
 * A buyer's conversation with a shop (PLAN.md 7.12): one per pair, begun by the buyer and answered by
 * anyone in the shop's team. Goes with the buyer's account or the shop.
 */
export const shopChats = pgTable(
  "shop_chats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // The team reads as one.
    buyerReadAt: timestamp("buyer_read_at", { withTimezone: true }),
    shopReadAt: timestamp("shop_read_at", { withTimezone: true }),
    // Each side can stop the other from writing, on its own.
    buyerBlockedAt: timestamp("buyer_blocked_at", { withTimezone: true }),
    shopBlockedAt: timestamp("shop_blocked_at", { withTimezone: true }),
    lastAt: timestamp("last_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (table) => [unique("shop_chats_pair_unique").on(table.userId, table.shopId), index("shop_chats_shop_idx").on(table.shopId, table.lastAt)],
);

/** Kept beside a message: a buyer's city, the question tapped, a true answer as it was then, a wish, or a file. */
export type ChatExtra = {
  city?: string;
  ask?: ChatAsk;
  answer?: ChatAnswer;
  wish?: ChatWish;
  file?: { path: string; name: string; size: number; width: number; height: number } | null;
};

export const shopMessages = pgTable(
  "shop_messages",
  {
    // Made by the sender, so a retry is the same message.
    id: uuid("id").primaryKey(),
    chatId: uuid("chat_id")
      .notNull()
      .references(() => shopChats.id, { onDelete: "cascade" }),
    from: text("sent_from").$type<ChatSide>().notNull(),
    // Who typed it (a member of the team, for the shop): for limits, never shown.
    senderId: text("sender_id").references(() => users.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    // What it brings besides words, and what goes with that (ChatExtra).
    kind: text("kind").$type<ChatSending["kind"]>().notNull().default("text"),
    extra: jsonb("extra").$type<ChatExtra>(),
    productId: uuid("product_id").references(() => catalogProducts.id, { onDelete: "set null" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    // An admin took it down after a report.
    removedAt: timestamp("removed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [index("shop_messages_chat_idx").on(table.chatId, table.createdAt), index("shop_messages_sender_idx").on(table.senderId, table.createdAt)],
);

/** Natural-language searches already read by the AI: the filters it found, reused for everyone. */
export const searchQueries = pgTable("search_queries", {
  normalized: text("normalized").primaryKey(),
  filters: jsonb("filters").$type<Record<string, unknown>>().notNull(),
  hits: integer("hits").notNull().default(1),
  createdAt: createdAt(),
});

// ─── Neem admins and the public routes' rate limits ─────────────────────────────────────────────

/** Neem's own team. Granted with `npm run admin -- grant <email>`; every admin action is logged. */
export const admins = pgTable("admins", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  grantedBy: text("granted_by"),
  // When access was granted.
  createdAt: createdAt(),
});

export const adminActions = pgTable(
  "admin_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminId: text("admin_id").notNull(),
    action: text("action").notNull(), // e.g. "shop.approve", "product.publish"
    subjectType: text("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (table) => [index("admin_actions_subject_idx").on(table.subjectType, table.subjectId), index("admin_actions_admin_idx").on(table.adminId, table.createdAt)],
);

/**
 * Numbers an admin stopped from ordering (PLAN.md 7.6, guest-order safety). A row stays once
 * unblocked, so the activity log can still name it; one block at a time per number.
 */
export const blockedPhones = pgTable(
  "blocked_phones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(), // E.164
    reason: text("reason").notNull(),
    blockedBy: text("blocked_by").notNull(),
    createdAt: createdAt(),
    unblockedAt: timestamp("unblocked_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("blocked_phones_phone_idx").on(table.phone).where(sql`unblocked_at is null`)],
);

/**
 * People an admin stopped from writing reviews (PLAN.md 7.11): the account, when there is one, and the
 * number of the order they reviewed, so a guest order or a second account doesn't get around it. They
 * can still order. A row stays once unblocked.
 */
export const reviewBlocks = pgTable(
  "review_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    phone: text("phone").notNull(), // E.164
    reason: text("reason").notNull(),
    blockedBy: text("blocked_by").notNull(),
    createdAt: createdAt(),
    unblockedAt: timestamp("unblocked_at", { withTimezone: true }),
  },
  (table) => [index("review_blocks_phone_idx").on(table.phone).where(sql`unblocked_at is null`), index("review_blocks_user_idx").on(table.userId).where(sql`unblocked_at is null`)],
);

/**
 * Fixed-window counters for routes anyone can call (guest checkout, cart pricing): one row per
 * route, caller and window. Swept by the nightly cleanup. The caller is a hash (never a raw IP).
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] }), index("rate_limits_window_idx").on(table.windowStart)],
);

/**
 * What just changed, for the live server (PLAN.md 7.10): written by triggers (migration 0038) in the
 * same transaction as the change, taken and deleted by `realtime/`, which tells whoever may know.
 * A topic is "<room>|<what>" (src/shared/live.ts) and never holds data. Rows nobody takes are swept
 * by the trigger itself.
 */
export const liveEvents = pgTable(
  "live_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    topic: text("topic").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("live_events_created_idx").on(table.createdAt)],
);

export type City = typeof cities.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Brand = typeof brands.$inferSelect;
export type CatalogProduct = typeof catalogProducts.$inferSelect;
export type ProductVariant = typeof productVariants.$inferSelect;
export type Shop = typeof shops.$inferSelect;
export type Offer = typeof offers.$inferSelect;
export type OfferVariant = typeof offerVariants.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
