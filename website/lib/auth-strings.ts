// The sign-in's text: the app's own words (its email screens, its error messages), plus the few the
// website's pop-up needs. One language per page, picked on the server.
import type { Locale } from "@/lib/i18n";
import { account as accountEn } from "@/lib/i18n/app/en";

const web = {
  en: {
    title: "Sign in or create an account",
    body: "The account you use in the Neem app works here too.",
    next: "Continue",
    or: "or",
    change: "Change",
    useCode: "Email me a code instead",
    newBody: "No account uses this email yet. Two details and it’s ready.",
    popupWaiting: "Continue in the {{provider}} window.",
    close: "Close",
    welcome: "Welcome, {{name}}",
    welcomeBody: "Your cart, orders and favorites are the same here and in the app.",
    favoriteTitle: "Keep it in your favorites",
    favoriteBody: "Sign in and find it again here and in the Neem app.",
    skinTitle: "See your simulations here",
    skinBody: "Sign in with the account you use in the Neem app.",
    ordersTitle: "Find all your orders",
    ordersBody: "Sign in to see the ones placed in the app too.",
    joinTitle: "Join the team",
    joinBody: "Sign in or create an account, and you join right after.",
    sideTitle: "See it on your skin first",
    sideBody: "Example made by AI: Day 0 and Day 90.",
  },
  fr: {
    title: "Connectez-vous ou créez un compte",
    body: "Le compte que vous utilisez dans l’app Neem fonctionne aussi ici.",
    next: "Continuer",
    or: "ou",
    change: "Modifier",
    useCode: "Recevoir un code par e-mail",
    newBody: "Aucun compte n’utilise encore cet e-mail. Deux informations et c’est prêt.",
    popupWaiting: "Continuez dans la fenêtre {{provider}}.",
    close: "Fermer",
    welcome: "Bienvenue, {{name}}",
    welcomeBody: "Votre panier, vos commandes et vos favoris sont les mêmes ici et dans l’app.",
    favoriteTitle: "Gardez-le dans vos favoris",
    favoriteBody: "Connectez-vous et retrouvez-le ici et dans l’app Neem.",
    skinTitle: "Retrouvez vos simulations ici",
    skinBody: "Connectez-vous avec le compte que vous utilisez dans l’app Neem.",
    ordersTitle: "Retrouvez toutes vos commandes",
    ordersBody: "Connectez-vous pour voir aussi celles passées dans l’app.",
    joinTitle: "Rejoignez l’équipe",
    joinBody: "Connectez-vous ou créez un compte, et vous la rejoignez aussitôt.",
    sideTitle: "Voyez-le d’abord sur votre peau",
    sideBody: "Exemple créé par IA : jour 0 et jour 90.",
  },
  ar: {
    title: "سجّل الدخول أو أنشئ حسابًا",
    body: "الحساب الذي تستخدمه في تطبيق Neem يعمل هنا أيضًا.",
    next: "متابعة",
    or: "أو",
    change: "تغيير",
    useCode: "أرسلوا لي رمزًا بالبريد",
    newBody: "لا يوجد حساب بهذا البريد بعد. معلومتان فقط ويصبح جاهزًا.",
    popupWaiting: "تابع في نافذة {{provider}}.",
    close: "إغلاق",
    welcome: "مرحبًا، {{name}}",
    welcomeBody: "سلتك وطلباتك ومفضلتك هي نفسها هنا وفي التطبيق.",
    favoriteTitle: "احفظه في مفضلتك",
    favoriteBody: "سجّل الدخول لتجده هنا وفي تطبيق Neem.",
    skinTitle: "شاهد محاكاتك هنا",
    skinBody: "سجّل الدخول بالحساب الذي تستخدمه في تطبيق Neem.",
    ordersTitle: "اعثر على كل طلباتك",
    ordersBody: "سجّل الدخول لترى أيضًا الطلبات التي قدّمتها في التطبيق.",
    joinTitle: "انضم إلى الفريق",
    joinBody: "سجّل الدخول أو أنشئ حسابًا، وستنضم مباشرة بعد ذلك.",
    sideTitle: "شاهد النتيجة على بشرتك أولًا",
    sideBody: "مثال من صنع الذكاء الاصطناعي: اليوم 0 واليوم 90.",
  },
} as const satisfies Record<Locale, unknown>;

export type AuthStrings = { app: typeof accountEn; web: Record<keyof (typeof web)["en"], string> };

export async function authStrings(locale: Locale): Promise<AuthStrings> {
  const { account } = locale === "fr" ? await import("@/lib/i18n/app/fr") : locale === "ar" ? await import("@/lib/i18n/app/ar") : { account: accountEn };
  return { app: account as typeof accountEn, web: web[locale] };
}
