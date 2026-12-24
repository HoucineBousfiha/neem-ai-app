// Server-only: import from API routes and Inngest functions, never from app screens.
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { events } from "@/db/schema";
import { reportServerError } from "@/lib/server/sentry";

/** Every event name, in funnel order. The app may only send those in CLIENT_EVENTS. */
export const EVENT_NAMES = [
  "signed_up",
  "skin_described",
  "product_scanned",
  "listing_simulated",
  "paywall_viewed",
  "simulation_started",
  "simulation_completed",
  "simulation_failed",
  "free_credit_used",
  "routine_saved",
  "plus_started",
  "plus_renewed",
  "plus_cancelled",
  "plus_ended",
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

/** What the app reports itself (POST /api/events), with the props it may attach. */
export const CLIENT_EVENTS: Partial<Record<EventName, readonly string[]>> = {
  paywall_viewed: ["step"],
};

export type EventProps = Record<string, string | number | boolean | null>;

/**
 * Records one event. `key` makes it count once however often a retried step writes it. Metrics
 * never get in the way: a failed write is reported to Sentry, not thrown.
 */
export async function trackEvent(userId: string | null, name: EventName, props: EventProps = {}, key?: string) {
  try {
    await db
      .insert(events)
      .values({ userId, name, props, key: key ?? null })
      .onConflictDoNothing();
  } catch (err) {
    await reportServerError(err, { area: "events", userId: userId ?? undefined, extra: { name } });
  }
}

/** Account deletion: the user's events stay counted but no longer point to anyone. */
export const unlinkUserEvents = (userId: string) => db.update(events).set({ userId: null }).where(eq(events.userId, userId));

/** The part of an email address after "@" (e.g. "gmail.com"), to spot throwaway-mail sign-ups. */
export function emailDomain(email: string | null) {
  const at = email?.lastIndexOf("@") ?? -1;
  return email && at > 0 ? email.slice(at + 1).trim().toLowerCase() || null : null;
}

/** RevenueCat webhook types that move the funnel, and the event each one records. */
export const BILLING_EVENTS: Partial<Record<string, EventName>> = {
  INITIAL_PURCHASE: "plus_started",
  RENEWAL: "plus_renewed",
  CANCELLATION: "plus_cancelled",
  EXPIRATION: "plus_ended",
};
