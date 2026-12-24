// Server-only. The FCM messages about orders, in each device's language: a shop's new order, an
// order that closed without the shop, and a buyer's order updates.
// Imports use relative .ts paths, not "@/" aliases, so Node's test runner can load this file directly.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import { formatMad } from "../../shared/marketplace/money.ts";
import type { BuyerUpdate, ShopUpdate } from "../../shared/marketplace/order-status.ts";
import { ORDER_UPDATE_CHANNEL, type OrderUpdateData, SHOP_ORDER_CHANNEL, type ShopOrderData } from "../push-shared.ts";
import type { FcmMessage } from "./fcm.ts";

const STRINGS = { en: en.notifications, fr: fr.notifications, ar: ar.notifications };
type Device = { token: string; platform: "ios" | "android"; locale: string };

const languageOf = (locale: string) => (locale in STRINGS ? locale : "en") as keyof typeof STRINGS;

/** The push's text in the device's app language (English when it's unknown). */
export function shopOrderText(locale: string, order: { number: string; total: number }) {
  const key = languageOf(locale);
  const strings = STRINGS[key];
  return {
    title: strings.shopOrderTitle.replace("{{number}}", order.number),
    body: strings.shopOrderBody.replace("{{total}}", formatMad(order.total, key)),
  };
}

export function shopOrderClosedText(locale: string, order: { number: string; update: ShopUpdate }) {
  const strings = STRINGS[languageOf(locale)];
  return { title: strings.shopOrderClosedTitle[order.update].replace("{{number}}", order.number), body: strings.shopOrderClosedBody[order.update] };
}

export function orderUpdateText(locale: string, order: { number: string; update: BuyerUpdate; shopName: string; total: number }) {
  const key = languageOf(locale);
  const strings = STRINGS[key];
  return {
    title: strings.orderUpdateTitle[order.update].replace("{{number}}", order.number),
    body: strings.orderUpdateBody[order.update].replace("{{shop}}", order.shopName).replace("{{total}}", formatMad(order.total, key)),
  };
}

// Still worth showing within the 48 hours the shop has to confirm.
const ORDER_TTL_SECONDS = 48 * 60 * 60;

/**
 * iOS: an alert iOS shows itself, carrying the order to open. Android: data only, shown by the app
 * on the channel, so a tap reaches the same handler on both. One notification per order: a later
 * push about it replaces the earlier one.
 */
function orderPush(device: Device, text: { title: string; body: string }, data: ShopOrderData | OrderUpdateData, channel: string): FcmMessage {
  const { title, body } = text;
  if (device.platform === "android") {
    return { token: device.token, data: { ...data, title, body }, android: { priority: "HIGH", ttl: `${ORDER_TTL_SECONDS}s` } };
  }
  return {
    token: device.token,
    data,
    apns: {
      headers: { "apns-push-type": "alert", "apns-priority": "10", "apns-collapse-id": `${data.type}-${data.orderNumber}` },
      payload: {
        aps: { alert: { title, body }, sound: "default", "thread-id": channel },
        // expo-notifications reads a remote notification's data from "body".
        body: data,
      },
    },
  };
}

/** A shop member's device: the new order. */
export function shopOrderMessage(device: Device, order: { number: string; total: number }): FcmMessage {
  return orderPush(device, shopOrderText(device.locale, order), { type: "shop-order", orderNumber: order.number }, SHOP_ORDER_CHANNEL);
}

/** A shop member's device: the order closed without them (it replaces the "new order" notice). */
export function shopOrderClosedMessage(device: Device, order: { number: string; update: ShopUpdate }): FcmMessage {
  return orderPush(device, shopOrderClosedText(device.locale, order), { type: "shop-order", orderNumber: order.number }, SHOP_ORDER_CHANNEL);
}

/** The buyer's device: where their order is now. */
export function orderUpdateMessage(device: Device, order: { number: string; update: BuyerUpdate; shopName: string; total: number }): FcmMessage {
  return orderPush(device, orderUpdateText(device.locale, order), { type: "order-update", orderNumber: order.number }, ORDER_UPDATE_CHANNEL);
}
