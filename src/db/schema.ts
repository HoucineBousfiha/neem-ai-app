import { boolean, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
