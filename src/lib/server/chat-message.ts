// Server-only. The FCM message about a new chat message, in each device's language.
// Relative .ts imports, not "@/" aliases, so Node's test runner can load this file directly.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import type { ChatBrings, ChatSide } from "../../shared/marketplace/chat.ts";
import { CHAT_CHANNEL, type ChatData } from "../push-shared.ts";
import type { FcmMessage } from "./fcm.ts";

const STRINGS = { en: en.notifications, fr: fr.notifications, ar: ar.notifications };
type Device = { token: string; platform: "ios" | "android"; locale: string };

const PREVIEW = 140;
const TTL_SECONDS = 24 * 60 * 60;

/** One notice per chat on a device: a later message replaces the earlier one. */
export function chatMessage(device: Device, { side, chat, name, text, brings }: { side: ChatSide; chat: string; name: string | null; text: string; brings: ChatBrings | null }): FcmMessage {
  const strings = STRINGS[(device.locale in STRINGS ? device.locale : "en") as keyof typeof STRINGS];
  const title = name ?? strings.chatBuyer;
  // Without words, what it brings.
  const letters = Array.from((text || (brings ? strings.chatBrings[brings] : "")).replace(/\s+/g, " "));
  const body = letters.length > PREVIEW ? `${letters.slice(0, PREVIEW - 1).join("")}…` : letters.join("");
  const data: ChatData = { type: "chat", side, chat };
  if (device.platform === "android") return { token: device.token, data: { ...data, title, body }, android: { priority: "HIGH", ttl: `${TTL_SECONDS}s` } };
  return {
    token: device.token,
    data,
    apns: {
      headers: { "apns-push-type": "alert", "apns-priority": "10", "apns-collapse-id": `chat-${chat}`.slice(0, 64) },
      payload: { aps: { alert: { title, body }, sound: "default", "thread-id": CHAT_CHANNEL }, body: data },
    },
  };
}
