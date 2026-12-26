import type { AdminOrderStatus, AdminProductSimulation } from "@/lib/admin-api";

import type { Tone } from "./ui";

// The words for every state, the same in tables, panels, the search and the log.

export const ORDER_STATUS: Record<AdminOrderStatus, { label: string; tone: Tone }> = {
  placed: { label: "New", tone: "warn" },
  confirmed: { label: "Confirmed", tone: "neutral" },
  shipped: { label: "On its way", tone: "neutral" },
  delivered: { label: "Delivered", tone: "good" },
  cancelled: { label: "Cancelled", tone: "bad" },
  rejected: { label: "Declined", tone: "bad" },
  returned: { label: "Returned", tone: "bad" },
};

export const SHOP_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Not sent yet", tone: "neutral" },
  pending: { label: "To approve", tone: "warn" },
  approved: { label: "Live", tone: "good" },
  rejected: { label: "Sent back", tone: "bad" },
  suspended: { label: "Suspended", tone: "bad" },
};

const PRODUCT_STATUS: Record<string, string> = { published: "Published", hidden: "Hidden", pending_review: "To review" };

export const statusLabel = (status: string) =>
  ORDER_STATUS[status as AdminOrderStatus]?.label ?? SHOP_STATUS[status]?.label ?? PRODUCT_STATUS[status] ?? (status === "active" ? "" : status);

export const RETURN_LABELS: Record<string, string> = {
  requested: "Return asked",
  accepted: "Return accepted",
  refused: "Return refused",
  disputed: "In dispute",
  resolved_buyer: "Dispute: buyer won",
  resolved_shop: "Dispute: shop won",
  refunded: "Refunded",
};

export const SIMULATION: Record<AdminProductSimulation, { label: string; tone: Tone }> = {
  eligible: { label: "Yes", tone: "good" },
  ineligible: { label: "No", tone: "neutral" },
  proposed_yes: { label: "AI says yes", tone: "warn" },
  proposed_no: { label: "AI says no", tone: "warn" },
};

export const LANGUAGES: Record<string, string> = { en: "English", fr: "French", ar: "Arabic" };

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** The first language a text has, French first (Morocco's most shared written language). */
export const textOf = (text: Partial<Record<"en" | "fr" | "ar", string>>) => text.fr ?? text.en ?? text.ar ?? null;

// What the log calls each change (admin_actions.action).
const CHANGES: Record<string, string> = {
  "offer.hide": "Hid an offer",
  "offer.show": "Showed an offer again",
  "offer.edit": "Changed prices or stock",
  "offer.promotion_off": "Took an offer out of its promotion",
  "brand.edit": "Edited a brand",
  "category.edit": "Edited a category",
  "city.edit": "Edited a city",
  "order.move": "Moved an order",
  "order.edit_contact": "Edited delivery details",
  "shop.edit": "Edited a shop's details",
  "shop.approve": "Approved a shop",
  "shop.reject": "Sent a shop back",
  "shop.warn": "Warned a shop",
  "shop.hide_listings": "Hid a shop's listings",
  "shop.restore_listings": "Showed a shop's listings",
  "shop.suspend": "Suspended a shop",
  "shop.reinstate": "Reinstated a shop",
  "shop.verify": "Gave the Verified badge",
  "shop.verify_reject": "Refused a badge request",
  "product.publish": "Published a product",
  "product.reject": "Sent a product back",
  "product.edit": "Edited a product",
  "product.hide": "Hid a product",
  "product.show": "Showed a product again",
  "product.merge": "Merged a duplicate",
  "correction.apply": "Applied a correction",
  "correction.dismiss": "Dismissed a correction",
  "scan_report.keep": "Kept a reported analysis",
  "scan_report.stop": "Stopped sharing a scanned product",
  "scan_report.fixed": "Marked a reported product as fixed",
  "report.dismiss": "Dismissed a report",
  "report.handle": "Marked a report as handled",
  "report.remove": "Took down something reported",
  "report.keep": "Kept a reported analysis",
  "report.stop": "Stopped sharing a scanned product",
  "report.fixed": "Marked a reported product as fixed",
  "phone.block": "Blocked a phone number",
  "phone.unblock": "Unblocked a phone number",
  "review.hide": "Hid a review",
  "reviewer.block": "Stopped someone from writing reviews",
  "reviewer.unblock": "Let someone write reviews again",
  "review.show": "Showed a review again",
  "return.resolve_buyer": "Decided a dispute for the buyer",
  "return.resolve_shop": "Decided a dispute for the shop",
};
export const changeLabel = (action: string) => CHANGES[action] ?? action.replace(/[._]/g, " ");
