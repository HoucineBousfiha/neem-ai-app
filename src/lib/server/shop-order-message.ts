// Server-only. The FCM message telling a shop's members about a new order, in each device's language.
// Imports use relative .ts paths, not "@/" aliases, so Node's test runner can load this file directly.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import { formatMad } from "../../shared/marketplace/money.ts";
import { SHOP_ORDER_CHANNEL, type ShopOrderData } from "../push-shared.ts";
import type { FcmMessage } from "./fcm.ts";

const STRINGS = { en: en.notifications, fr: fr.notifications, ar: ar.notifications };

/** The push's text in the device's app language (English when it's unknown). */
export function shopOrderText(locale: string, order: { number: string; total: number }) {
  const key = (locale in STRINGS ? locale : "en") as keyof typeof STRINGS;
  const strings = STRINGS[key];
  return {
    title: strings.shopOrderTitle.replace("{{number}}", order.number),
    body: strings.shopOrderBody.replace("{{total}}", formatMad(order.total, key)),
  };
}

// Still worth showing within the 48 hours the shop has to confirm.
const ORDER_TTL_SECONDS = 48 * 60 * 60;

/**
 * The FCM message for one device. iOS: an alert iOS shows itself, carrying the order to open.
 * Android: data only, shown by the app on its "new orders" channel, so a tap reaches the same
 * handler on both.
 */
export function shopOrderMessage(device: { token: string; platform: "ios" | "android"; locale: string }, order: { number: string; total: number }): FcmMessage {
  const { title, body } = shopOrderText(device.locale, order);
  const data: ShopOrderData = { type: "shop-order", orderNumber: order.number };
  if (device.platform === "android") {
    return { token: device.token, data: { ...data, title, body }, android: { priority: "HIGH", ttl: `${ORDER_TTL_SECONDS}s` } };
  }
  return {
    token: device.token,
    data,
    apns: {
      headers: { "apns-push-type": "alert", "apns-priority": "10", "apns-collapse-id": `order-${order.number}` },
      payload: {
        aps: { alert: { title, body }, sound: "default", "thread-id": SHOP_ORDER_CHANNEL },
        // expo-notifications reads a remote notification's data from "body".
        body: data,
      },
    },
  };
}
