import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { AssistantActionInput, AssistantActionKind, AssistantAttachment } from "@/lib/assistant-types";
import type { FaceFraming } from "@/lib/face-framing";
import type { ProductExtraction, Relevance } from "@/lib/product-analysis";
import type { ReferenceInventory } from "@/lib/reference-inventory";
import type { LabelDirections } from "@/lib/routine-schedule";
import type { SimulationPlan } from "@/lib/simulation-plan";
import type { ProfileConcern } from "@/lib/skin-profile";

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
    frontImagePath: text("front_image_path").notNull(),
    labelImagePath: text("label_image_path"),
    status: productScanStatus("status").notNull(),
    extraction: jsonb("extraction").$type<ProductExtraction>().notNull(),
    verified: boolean("verified").notNull().default(false),
    // The catalog row, for verified products.
    productId: uuid("product_id").references(() => products.id),
    relevance: jsonb("relevance").$type<Relevance>(),
    relevanceProfileId: uuid("relevance_profile_id").references(() => skinProfiles.id),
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
 * queued: created, waiting for the pipeline. planning: building the plan and summaries.
 * generating: Day 30/60/90 frames being edited. completed: every frame that isn't locked stored.
 * failed: stopped with at least one frame missing (finished frames are kept; retry redoes the rest).
 */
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
  /** The user's photo of it (private ImageKit path). */
  imagePath: string;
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
    productScanId: uuid("product_scan_id")
      .notNull()
      .references(() => productScans.id),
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
  | { kind: "simulation_failed"; simulationId: string; productName: string | null };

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
    // "upload": a signed photo upload, counted the same way (usage-limits.ts).
    kind: text("kind").$type<"product" | "skin" | "upload">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ai_reads_user_idx").on(table.userId, table.kind, table.createdAt)],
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
