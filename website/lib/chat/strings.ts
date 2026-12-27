// The chat's text (PLAN.md 7.12), the same words as the app's for a buyer and for a shop, plus the
// few a computer needs (`web`). Only the two Messages pages carry them, in one language.

import type { Locale } from "@/lib/i18n";
import marketEn, { alerts as alertsEn, personal as personalEn, report as reportEn, skinConcerns as concernsEn } from "@/lib/i18n/app/en";

const web = {
  en: {
    choose: "Choose a conversation",
    chooseBuyer: "Ask about a product, share a photo of your skin, or follow an order: it all happens in the conversation.",
    chooseShop: "Send your products, true answers and invitations to try them on: it all happens in the conversation.",
    drop: "Drop a photo or a PDF to send it",
    tryBody: "The Neem app shows how your skin could look with it, from today to day 90. One is free every day.",
    simulate: "See it on me",
    day0: "Day 0",
    day90: "Day 90",
  },
  fr: {
    choose: "Choisissez une conversation",
    chooseBuyer: "Posez une question sur un produit, partagez une photo de votre peau ou suivez une commande : tout se passe dans la conversation.",
    chooseShop: "Envoyez vos produits, des réponses exactes et des invitations à les essayer : tout se passe dans la conversation.",
    drop: "Déposez une photo ou un PDF pour l’envoyer",
    tryBody: "L’app Neem montre comment votre peau pourrait évoluer avec lui, d’aujourd’hui au jour 90. Une simulation est gratuite chaque jour.",
    simulate: "Voir sur moi",
    day0: "Jour 0",
    day90: "Jour 90",
  },
  ar: {
    choose: "اختر محادثة",
    chooseBuyer: "اسأل عن منتج، أو شارك صورة لبشرتك، أو تابع طلبًا: كل شيء يتم داخل المحادثة.",
    chooseShop: "أرسل منتجاتك وإجابات دقيقة ودعوات لتجربتها: كل شيء يتم داخل المحادثة.",
    drop: "أفلت صورة أو ملف PDF لإرساله",
    tryBody: "يريك تطبيق Neem كيف قد تبدو بشرتك معه، من اليوم حتى اليوم 90. محاكاة مجانية كل يوم.",
    simulate: "شاهده عليّ",
    day0: "اليوم 0",
    day90: "اليوم 90",
  },
} as const satisfies Record<Locale, unknown>;

const ALERTS = ["chatBlocked", "chatUnblocked", "chatNotSent", "chatBlockFailed", "chatTooMany", "chatTooManyBody", "chatFile", "chatFileBody", "chatAnswerGone", "chatAnswerGoneBody", "chatNotSold", "chatNotSoldBody", "offlineBody", "failedBody", "retry"] as const;

export type ChatStrings = {
  market: { chat: typeof marketEn.chat; orders: { status: typeof marketEn.orders.status }; shopPage: Pick<typeof marketEn.shopPage, "etaOneShort" | "etaManyShort">; product: Pick<typeof marketEn.product, "visitShop"> };
  alerts: Pick<typeof alertsEn, (typeof ALERTS)[number]>;
  report: typeof reportEn;
  brings: typeof personalEn.notifications.chatBrings;
  concerns: Record<string, string>;
  days: { today: string; yesterday: string };
  web: Record<keyof (typeof web)["en"], string>;
};

export async function chatStrings(locale: Locale): Promise<ChatStrings> {
  const app = locale === "fr" ? await import("@/lib/i18n/app/fr") : locale === "ar" ? await import("@/lib/i18n/app/ar") : { default: marketEn, alerts: alertsEn, report: reportEn, personal: personalEn, skinConcerns: concernsEn };
  const market = app.default as typeof marketEn;
  const personal = app.personal as typeof personalEn;
  return {
    market: { chat: market.chat, orders: { status: market.orders.status }, shopPage: { etaOneShort: market.shopPage.etaOneShort, etaManyShort: market.shopPage.etaManyShort }, product: { visitShop: market.product.visitShop } },
    alerts: Object.fromEntries(ALERTS.map((name) => [name, app.alerts[name]])) as ChatStrings["alerts"],
    report: app.report as typeof reportEn,
    brings: personal.notifications.chatBrings,
    concerns: app.skinConcerns,
    days: { today: personal.inbox.today, yesterday: personal.inbox.yesterday },
    web: web[locale],
  };
}
