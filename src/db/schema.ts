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
  uuid,
} from "drizzle-orm/pg-core";

import type { LabelDirections } from "@/lib/routine-schedule";

export const gender = pgEnum("gender", ["female", "male"]);

/** Synthetic faces users pick from; images live in ImageKit. */
export const faceModels = pgTable("face_models", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  gender: gender("gender").notNull(),
  skinTone: text("skin_tone"),
  // ImageKit path, e.g. "neem/face-models/women-01.png"
  baseImagePath: text("base_image_path").notNull(),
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
    // The saved simulation this routine came from. Simulations aren't stored yet (the flow is
    // UI-only), so this stays null; it becomes a foreign key when the simulations table exists.
    simulationId: uuid("simulation_id"),
    morning: boolean("morning").notNull(),
    evening: boolean("evening").notNull(),
    frequency: routineFrequency("frequency").notNull(),
    // Date.getDay() numbers for the custom frequency.
    weekdays: smallint("weekdays").array().notNull().default(sql`'{}'::smallint[]`),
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
