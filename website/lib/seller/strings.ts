// The seller area's text (PLAN.md 7.6, seller dashboard on the web). Most of it is the app's own
// marketplace strings (`market.*`, copied by `npm run web:sync`), so a shop reads the same words on
// the phone and on the computer; `web.*` holds the few the website alone needs. Three languages.

import type { Locale } from "@/lib/i18n";
import marketEn from "@/lib/i18n/app/en";

import type { MarketStrings, SellerStrings } from "./translate";

const web = {
  en: {
    area: "Seller",
    nav: { overview: "Overview", orders: "Orders" },
    sectionsLabel: "Seller sections",
    noShopTitle: "You don’t have a shop yet",
    noShopBody: "Open your shop in the Neem app: it takes a few minutes. Then come back here to run your orders from a computer.",
    useAnother: "Use another account",
    checkFailedTitle: "Couldn’t reach Neem",
    checkFailedBody: "We couldn’t load your shop. Check your connection and try again.",
    overviewIntro: "What needs you today, then where your orders are.",
    needsYou: "Needs you",
    toConfirm: "New to confirm",
    toConfirmHint: "Call the buyer, then confirm",
    returnsWaiting: "Returns to answer",
    returnsHint: "Accept, refuse or record a refund",
    yourOrders: "Your orders",
    inProgress: "In progress",
    done: "Done",
    oldestFirst: "Oldest first",
    seeAll: "See all orders",
    allCaughtUp: "Nothing waits for you. New orders show here as soon as a buyer orders.",
    ordersIntro: "Confirm each order after calling the buyer, then ship and deliver it.",
    pickOrder: "Pick an order to see the buyer, the items and the next step.",
    close: "Close",
    cancel: "Cancel",
    dismiss: "Dismiss",
    retryBody: "Check your connection and try again.",
    appOnly: "Products, team and shop settings are in the Neem app for now.",
    shopStatus: "Your shop",
  },
  fr: {
    area: "Vendeur",
    nav: { overview: "Vue d’ensemble", orders: "Commandes" },
    sectionsLabel: "Rubriques vendeur",
    noShopTitle: "Vous n’avez pas encore de boutique",
    noShopBody: "Ouvrez votre boutique dans l’app Neem : cela prend quelques minutes. Revenez ensuite ici pour gérer vos commandes depuis un ordinateur.",
    useAnother: "Utiliser un autre compte",
    checkFailedTitle: "Impossible de joindre Neem",
    checkFailedBody: "Votre boutique n’a pas pu se charger. Vérifiez votre connexion et réessayez.",
    overviewIntro: "Ce qui vous attend aujourd’hui, puis où en sont vos commandes.",
    needsYou: "À traiter",
    toConfirm: "Nouvelles à confirmer",
    toConfirmHint: "Appelez l’acheteur, puis confirmez",
    returnsWaiting: "Retours à traiter",
    returnsHint: "Acceptez, refusez ou notez un remboursement",
    yourOrders: "Vos commandes",
    inProgress: "En cours",
    done: "Terminées",
    oldestFirst: "Les plus anciennes d’abord",
    seeAll: "Voir toutes les commandes",
    allCaughtUp: "Rien ne vous attend. Les nouvelles commandes s’affichent ici dès qu’un acheteur commande.",
    ordersIntro: "Confirmez chaque commande après avoir appelé l’acheteur, puis expédiez-la et livrez-la.",
    pickOrder: "Choisissez une commande pour voir l’acheteur, les articles et l’étape suivante.",
    close: "Fermer",
    cancel: "Annuler",
    dismiss: "Fermer",
    retryBody: "Vérifiez votre connexion et réessayez.",
    appOnly: "Les produits, l’équipe et les réglages de la boutique se gèrent dans l’app Neem pour l’instant.",
    shopStatus: "Votre boutique",
  },
  ar: {
    area: "البائع",
    nav: { overview: "نظرة عامة", orders: "الطلبات" },
    sectionsLabel: "أقسام البائع",
    noShopTitle: "ليس لديك متجر بعد",
    noShopBody: "افتح متجرك في تطبيق Neem، فالأمر يستغرق بضع دقائق. ثم عد إلى هنا لإدارة طلباتك من الحاسوب.",
    useAnother: "استخدام حساب آخر",
    checkFailedTitle: "تعذّر الاتصال بـ Neem",
    checkFailedBody: "تعذّر تحميل متجرك. تحقّق من اتصالك وحاول مرة أخرى.",
    overviewIntro: "ما ينتظرك اليوم، ثم أين وصلت طلباتك.",
    needsYou: "بانتظارك",
    toConfirm: "طلبات جديدة للتأكيد",
    toConfirmHint: "اتصل بالمشتري ثم أكّد الطلب",
    returnsWaiting: "مرتجعات تنتظر ردّك",
    returnsHint: "اقبل أو ارفض أو سجّل الاسترداد",
    yourOrders: "طلباتك",
    inProgress: "قيد التنفيذ",
    done: "منتهية",
    oldestFirst: "الأقدم أولاً",
    seeAll: "عرض كل الطلبات",
    allCaughtUp: "لا شيء ينتظرك. تظهر الطلبات الجديدة هنا فور أن يطلب مشترٍ.",
    ordersIntro: "أكّد كل طلب بعد الاتصال بالمشتري، ثم اشحنه وسلّمه.",
    pickOrder: "اختر طلباً لترى المشتري والمنتجات والخطوة التالية.",
    close: "إغلاق",
    cancel: "إلغاء",
    dismiss: "إغلاق",
    retryBody: "تحقّق من اتصالك وحاول مرة أخرى.",
    appOnly: "تُدار المنتجات والفريق وإعدادات المتجر من تطبيق Neem حالياً.",
    shopStatus: "متجرك",
  },
} as const satisfies Record<Locale, unknown>;

export type WebStrings = (typeof web)["en"];

/** The strings of one language (the server picks them, so a page carries one language only). */
export async function sellerStrings(locale: Locale): Promise<SellerStrings> {
  const market =
    locale === "fr" ? (await import("@/lib/i18n/app/fr")).default : locale === "ar" ? (await import("@/lib/i18n/app/ar")).default : marketEn;
  return { market: market as MarketStrings, web: web[locale] as WebStrings };
}
