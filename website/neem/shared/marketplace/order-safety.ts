// Copied from src/shared/marketplace/order-safety.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Guest-order safety (PLAN.md 7.6): fake cash-on-delivery orders cost shops a parcel and hold their
// stock. Three guards, none of which asks an honest buyer for anything: a number can only have so
// many orders waiting for a shop's call, a shop is told to call first when a number has a bad
// record, and an admin (never a rule on its own) can stop a number from ordering. Pure.

/** Checkouts still waiting for a shop to confirm, for one phone number or one buyer. */
export const MAX_WAITING_CHECKOUTS = { guest: 3, member: 6 } as const;

export const tooManyWaiting = (waiting: number, member: boolean) => waiting >= (member ? MAX_WAITING_CHECKOUTS.member : MAX_WAITING_CHECKOUTS.guest);

/** How far back a number's record goes: people change numbers, and mistakes age. */
export const RECORD_DAYS = 180;
/** One missed call is nobody's bad record. */
export const RECORD_MIN_BAD = 2;

/** The shop's reasons that count against a number. The 48-hour limit never does: the shop didn't call. */
export const BAD_RECORD_REASONS = ["unreachable", "fake_order"] as const;

/** Checkouts (not orders: a cart split between five shops is one) that ended badly, and those delivered. */
export type PhoneRecord = { bad: number; delivered: number };

/** Whether a shop should speak to the buyer before preparing anything. */
export const needsCare = ({ bad, delivered }: PhoneRecord) => bad >= RECORD_MIN_BAD && bad > delivered;

export const BLOCK_REASON_MAX = 300;
