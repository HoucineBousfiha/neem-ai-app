// Copied from src/shared/marketplace/shop-form.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Opening a shop (PLAN.md 7.2): what a shop sends for approval and the checks on it, shared by the
// app's form and the Expo API so both refuse the same things. Pure.

import type { DeliveryZone } from "./delivery.ts";
import { type Centimes, isCentimes } from "./money.ts";
import { normalizeMoroccanPhone } from "./phone.ts";

export const SHOP_NAME_MIN = 2;
export const SHOP_NAME_MAX = 60;
export const SHOP_BIO_MAX = 300;
/** A shop delivers to at most this many cities (Morocco's main cities fit well within it). */
export const MAX_DELIVERY_ZONES = 40;
/** The most a delivery fee or a free-delivery threshold can be, to catch typos (500 MAD, 5 000 MAD). */
export const MAX_DELIVERY_FEE: Centimes = 50_000;
export const MAX_FREE_OVER: Centimes = 500_000;
export const MAX_ETA_DAYS = 14;

export type ShopForm = {
  name: string;
  cityId: string;
  /** As typed or in E.164; checked with normalizeMoroccanPhone. */
  phone: string;
  /** Null when WhatsApp is the same number as the phone. */
  whatsapp: string | null;
  /** "@handle", "handle" or a profile link; "" for none. */
  instagram: string;
  bio: string;
  zones: DeliveryZone[];
  returnPolicyAccepted: boolean;
};

export type ShopFormField = "name" | "city" | "phone" | "whatsapp" | "instagram" | "bio" | "zones" | "returnPolicy";

/** The same form, cleaned: numbers in E.164, the Instagram handle alone, trimmed text. */
export type CleanShopForm = Omit<ShopForm, "phone" | "whatsapp" | "instagram"> & { phone: string; whatsapp: string; instagram: string | null };

const INSTAGRAM_HANDLE = /^[a-z0-9._]{1,30}$/;

/** "@neem.skin", "instagram.com/neem.skin/" → "neem.skin"; "" → null; anything else → undefined. */
export function normalizeInstagram(input: string): string | null | undefined {
  const value = input
    .trim()
    .toLowerCase()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
  if (value === "") return null;
  return INSTAGRAM_HANDLE.test(value) ? value : undefined;
}

const tidy = (text: string) => text.trim().replace(/\s+/g, " ");

const zoneProblem = (zone: DeliveryZone) =>
  !isCentimes(zone.fee) ||
  zone.fee > MAX_DELIVERY_FEE ||
  (zone.freeOver !== null && (!isCentimes(zone.freeOver) || zone.freeOver <= 0 || zone.freeOver > MAX_FREE_OVER)) ||
  (zone.etaDays !== null && (!Number.isInteger(zone.etaDays) || zone.etaDays < 1 || zone.etaDays > MAX_ETA_DAYS));

/**
 * The fields to fix, each with a reason code (empty when the shop can be sent), and the cleaned form
 * when there are none. `cities` lists the city ids a shop can choose.
 */
export function checkShopForm(
  form: ShopForm,
  cities: ReadonlySet<string>,
): { problems: Partial<Record<ShopFormField, string>>; clean: CleanShopForm | null } {
  const problems: Partial<Record<ShopFormField, string>> = {};
  const name = tidy(form.name);
  if (name.length < SHOP_NAME_MIN) problems.name = "too_short";
  else if (name.length > SHOP_NAME_MAX) problems.name = "too_long";
  if (!cities.has(form.cityId)) problems.city = "missing";
  const phone = normalizeMoroccanPhone(form.phone);
  if (!phone) problems.phone = "invalid";
  const whatsapp = form.whatsapp === null ? phone : normalizeMoroccanPhone(form.whatsapp);
  if (form.whatsapp !== null && !whatsapp) problems.whatsapp = "invalid";
  const instagram = normalizeInstagram(form.instagram);
  if (instagram === undefined) problems.instagram = "invalid";
  const bio = form.bio.trim();
  if (bio.length > SHOP_BIO_MAX) problems.bio = "too_long";

  const seen = new Set<string>();
  if (form.zones.length === 0) problems.zones = "missing";
  else if (form.zones.length > MAX_DELIVERY_ZONES) problems.zones = "too_many";
  else if (form.zones.some((zone) => !cities.has(zone.cityId) || seen.size === seen.add(zone.cityId).size)) problems.zones = "city";
  else if (form.zones.some(zoneProblem)) problems.zones = "fee";
  if (!form.returnPolicyAccepted) problems.returnPolicy = "missing";

  if (Object.keys(problems).length > 0) return { problems, clean: null };
  return {
    problems,
    clean: { ...form, name, bio, phone: phone!, whatsapp: whatsapp!, instagram: instagram ?? null },
  };
}

/** Who can change what about a shop: only the owner edits its profile, and not while suspended. */
export type ShopStatus = "draft" | "pending" | "approved" | "rejected" | "suspended";

/**
 * The status a shop takes when its owner sends the form: a new, draft or rejected shop goes (back)
 * to review; pending and approved shops keep theirs (a shop is approved once, PLAN.md 7.2).
 * Null when it can't be changed (suspended).
 */
export function statusAfterSave(current: ShopStatus | null): ShopStatus | null {
  if (current === null || current === "draft" || current === "rejected") return "pending";
  if (current === "suspended") return null;
  return current;
}
