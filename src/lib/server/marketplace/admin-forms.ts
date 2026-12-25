// What the admin dashboard may send when it corrects data, read and checked. Pure (tested in
// src/lib/server/admin-forms.test.ts); admin-data.ts applies it.

import { BRAND_NAME_MAX, MAX_PRICE, MAX_STOCK, MAX_VARIANTS } from "../../../shared/marketplace/listing.ts";
import { isCentimes } from "../../../shared/marketplace/money.ts";
import { normalizeMoroccanPhone } from "../../../shared/marketplace/phone.ts";
import { normalizeInstagram, SHOP_NAME_MAX, SHOP_NAME_MIN } from "../../../shared/marketplace/shop-form.ts";

type Body = Record<string, unknown> | null;
/** The clean value, or the field to fix. */
type Read<T> = { ok: true; value: T } | { ok: false; field: string };

const bad = (field: string) => ({ ok: false as const, field });
const tidy = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");

export type AdminOfferPrice = { id: string; price: number; stock: number };
export type AdminTerm = { names: { en: string; fr: string; ar: string }; sortOrder: number; active: boolean };
export type AdminOrderContact = { name: string; phone: string; address: string };
export type AdminShopDetails = { name: string; phone: string; whatsapp: string; instagram: string | null };

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function readOfferLines(body: Body): Read<AdminOfferPrice[]> {
  const lines = body?.variants;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_VARIANTS * 4) return bad("variants");
  const clean: AdminOfferPrice[] = [];
  for (const line of lines as Record<string, unknown>[]) {
    if (typeof line?.id !== "string" || !UUID.test(line.id) || clean.some((other) => other.id === line.id)) return bad("variants");
    if (!isCentimes(line.price) || line.price <= 0 || line.price > MAX_PRICE) return bad("price");
    if (typeof line.stock !== "number" || !Number.isInteger(line.stock) || line.stock < 0 || line.stock > MAX_STOCK) return bad("stock");
    clean.push({ id: line.id, price: line.price, stock: line.stock });
  }
  return { ok: true, value: clean };
}

export function readBrand(body: Body): Read<{ name: string; active: boolean }> {
  const name = tidy(body?.name);
  if (name.length < 2 || name.length > BRAND_NAME_MAX) return bad("name");
  if (typeof body?.active !== "boolean") return bad("active");
  return { ok: true, value: { name, active: body.active } };
}

/** A category or a city: its name in the three languages, its place in the list, and whether it's offered. */
export function readTerm(body: Body): Read<AdminTerm> {
  const names = (typeof body?.names === "object" && body.names !== null ? body.names : {}) as Record<string, unknown>;
  const clean = { en: tidy(names.en), fr: tidy(names.fr), ar: tidy(names.ar) };
  if (Object.values(clean).some((name) => name.length === 0 || name.length > 60)) return bad("names");
  const order = body?.sortOrder;
  if (typeof order !== "number" || !Number.isInteger(order) || order < 0 || order > 9_999) return bad("sortOrder");
  if (typeof body?.active !== "boolean") return bad("active");
  return { ok: true, value: { names: clean, sortOrder: order, active: body.active } };
}

export function readOrderContact(body: Body): Read<AdminOrderContact> {
  const name = tidy(body?.name);
  if (name.length < 2 || name.length > 80) return bad("name");
  const phone = normalizeMoroccanPhone(tidy(body?.phone));
  if (!phone) return bad("phone");
  const address = tidy(body?.address);
  if (address.length < 5 || address.length > 300) return bad("address");
  return { ok: true, value: { name, phone, address } };
}

export function readShopDetails(body: Body): Read<AdminShopDetails> {
  const name = tidy(body?.name);
  if (name.length < SHOP_NAME_MIN || name.length > SHOP_NAME_MAX) return bad("name");
  const phone = normalizeMoroccanPhone(tidy(body?.phone));
  if (!phone) return bad("phone");
  const typed = tidy(body?.whatsapp);
  const whatsapp = typed ? normalizeMoroccanPhone(typed) : phone;
  if (!whatsapp) return bad("whatsapp");
  const instagram = normalizeInstagram(tidy(body?.instagram));
  if (instagram === undefined) return bad("instagram");
  return { ok: true, value: { name, phone, whatsapp, instagram } };
}
