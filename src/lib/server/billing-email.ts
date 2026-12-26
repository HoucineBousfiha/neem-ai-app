// Server-only. The Neem Plus billing email (receipt, cancellation, billing issue…) in the account's
// app language. Imports use relative .ts paths, not "@/" aliases, so Node's test runner can load it.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import { emailPage, emailStyles, escape, fill, PALETTE } from "./email-layout.ts";

const STRINGS = { en: en.billingEmail, fr: fr.billingEmail, ar: ar.billingEmail };

export type BillingEmailKind = keyof typeof en.billingEmail.subjects;

/** Which email a RevenueCat event sends, or null for events the user isn't told about. */
export function billingEmailKind(type: string, endReason?: string | null): BillingEmailKind | null {
  switch (type) {
    case "INITIAL_PURCHASE":
      return "started";
    case "RENEWAL":
      return "renewed";
    case "PRODUCT_CHANGE":
      return "planChanged";
    case "UNCANCELLATION":
      return "resumed";
    case "BILLING_ISSUE":
      return "billingIssue";
    case "CANCELLATION":
      // A refund comes as a cancellation by customer support. A billing error already had its own
      // email (BILLING_ISSUE), so its cancellation stays quiet.
      if (endReason === "CUSTOMER_SUPPORT") return "refunded";
      return endReason === "BILLING_ERROR" ? null : "cancelled";
    case "EXPIRATION":
      // A paused Google Play subscription expires too, but it resumes on its own.
      return endReason === "SUBSCRIPTION_PAUSED" ? null : "ended";
    default:
      return null;
  }
}

type StoreInfo = { name: string; history?: string; manage?: string; payment?: string };

const STORES: Record<string, StoreInfo> = {
  APP_STORE: {
    name: "App Store",
    history: "https://reportaproblem.apple.com",
    manage: "https://apps.apple.com/account/subscriptions",
    payment: "https://apps.apple.com/account/billing",
  },
  MAC_APP_STORE: {
    name: "App Store",
    history: "https://reportaproblem.apple.com",
    manage: "https://apps.apple.com/account/subscriptions",
    payment: "https://apps.apple.com/account/billing",
  },
  PLAY_STORE: {
    name: "Google Play",
    history: "https://play.google.com/store/account/orderhistory",
    manage: "https://play.google.com/store/account/subscriptions",
    payment: "https://play.google.com/store/paymentmethods",
  },
  TEST_STORE: { name: "Test Store" },
};

export type BillingEmailInput = {
  kind: BillingEmailKind;
  /** The account's app language ("en" | "fr" | "ar"); English when unknown. */
  locale: string | null;
  firstName: string | null;
  period: "yearly" | "monthly" | null;
  store: string | null;
  environment: string | null;
  transactionId: string | null;
  /** In the purchase currency; negative for a refund. */
  price: number | null;
  currency: string | null;
  purchasedAtMs: number | null;
  expirationAtMs: number | null;
  eventAtMs: number | null;
  gracePeriodEndsAtMs: number | null;
  /** The user's device time zone, so dates match their calendar; UTC when unknown. */
  timeZone: string | null;
};

// The Neem and Neem Plus app icons on ImageKit, at twice their shown size. Each email shows the
// plan it leaves the user on, or the move between the two (joining, or back to Free).
const IMAGES = process.env.IMAGEKIT_URL_ENDPOINT || process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT;
const LOGOS = IMAGES
  ? {
      free: { src: `${IMAGES}/neem/logo/Neem/01_App-Icon/neem_app_icon_rounded_512.png?tr=w-112`, alt: "Neem" },
      plus: { src: `${IMAGES}/neem/logo/Neem-Plus/01_Plus-Icon/neem_plus_icon_rounded_512.png?tr=w-112`, alt: "Neem Plus" },
    }
  : null;

type Plan = "free" | "plus";
const PLAN_MOVE: Record<BillingEmailKind, [Plan, Plan?]> = {
  started: ["free", "plus"],
  renewed: ["plus"],
  planChanged: ["plus"],
  cancelled: ["plus"],
  refunded: ["plus", "free"],
  resumed: ["plus"],
  billingIssue: ["plus"],
  ended: ["plus", "free"],
};

/** The subject, HTML and plain-text body of one billing email. */
export function billingEmail(input: BillingEmailInput) {
  const language = input.locale && input.locale in STRINGS ? (input.locale as keyof typeof STRINGS) : "en";
  const strings = STRINGS[language];
  const rtl = language === "ar";
  // Arabic keeps Latin digits, like the rest of the app.
  const intlLocale = rtl ? "ar-u-nu-latn" : language;
  const store = input.store ? STORES[input.store] : undefined;
  const storeName = store?.name ?? "App Store";

  const formatDate = (ms: number | null) => {
    if (!ms) return null;
    try {
      return new Intl.DateTimeFormat(intlLocale, { dateStyle: "long", timeZone: input.timeZone ?? "UTC" }).format(ms);
    } catch {
      return new Intl.DateTimeFormat(intlLocale, { dateStyle: "long", timeZone: "UTC" }).format(ms);
    }
  };
  const formatAmount = (amount: number, currency: string) => {
    try {
      return new Intl.NumberFormat(intlLocale, { style: "currency", currency }).format(Math.abs(amount));
    } catch {
      return `${Math.abs(amount).toFixed(2)} ${currency}`;
    }
  };

  const { kind } = input;
  const subject = strings.subjects[kind];
  const plan = input.period ? strings.plans[input.period] : strings.plans.other;
  const until = formatDate(input.expirationAtMs);
  const greeting = input.firstName ? fill(strings.greeting, { name: input.firstName.trim() }) : strings.greetingNoName;

  // A body may hold several paragraphs, separated by a blank line.
  const paragraphs: string[] = [];
  const add = (body: string) => paragraphs.push(...body.split(/\n\n+/));
  if (kind === "cancelled") {
    add(until ? fill(strings.bodies.cancelled, { date: until }) : strings.bodies.cancelledNoDate);
  } else if (kind === "billingIssue") {
    add(fill(strings.bodies.billingIssue, { store: storeName }));
    const graceEnd = formatDate(input.gracePeriodEndsAtMs);
    if (graceEnd) add(fill(strings.bodies.graceUntil, { date: graceEnd }));
  } else {
    add(fill(strings.bodies[kind], { plan }));
    if (kind === "resumed" && until) add(fill(strings.bodies.resumedNext, { date: until }));
  }

  // The receipt: purchases, renewals and refunds.
  const rows: [label: string, value: string, ltr?: boolean][] = [];
  if (kind === "started" || kind === "renewed" || kind === "refunded") {
    rows.push([strings.receipt.plan, plan]);
    if (input.price !== null && input.currency) {
      rows.push([kind === "refunded" ? strings.receipt.refunded : strings.receipt.amount, formatAmount(input.price, input.currency)]);
    }
    const date = formatDate(kind === "refunded" ? input.eventAtMs : (input.purchasedAtMs ?? input.eventAtMs));
    if (date) rows.push([strings.receipt.date, date]);
    if (kind !== "refunded" && until) rows.push([strings.receipt.renews, until]);
    if (store) rows.push([strings.receipt.store, store.name, true]);
    if (input.transactionId) rows.push([strings.receipt.orderId, input.transactionId, true]);
  }

  // One call to action: fix the payment, or manage the subscription in the store.
  const action =
    kind === "billingIssue"
      ? store?.payment && { label: strings.paymentLink, url: store.payment }
      : kind !== "refunded" && kind !== "ended" && store?.manage && { label: strings.manageLink, url: store.manage };
  // Apple and Google sell the subscription, so the tax invoice is theirs: point to it.
  const invoice = rows.length > 0 && store?.history ? { note: fill(strings.invoiceNote, { store: store.name }), url: store.history } : null;
  const sandbox = input.environment === "SANDBOX" || input.store === "TEST_STORE";

  const [from, to] = PLAN_MOVE[kind];
  const arrow = rtl ? "←" : "→";
  const planNames = { free: "Neem", plus: "Neem Plus" };

  const text = [
    to ? `${planNames[from]} ${arrow} ${planNames[to]}` : planNames[from],
    "",
    greeting,
    "",
    ...paragraphs.flatMap((paragraph) => [paragraph, ""]),
    ...(sandbox ? [strings.sandbox, ""] : []),
    ...(rows.length > 0 ? [strings.receipt.title, ...rows.map(([label, value]) => `${label}: ${value}`), ""] : []),
    ...(action ? [`${action.label}: ${action.url}`, ""] : []),
    ...(invoice ? [invoice.note, `${strings.invoiceLink}: ${invoice.url}`, ""] : []),
    strings.help,
    "",
    "Neem",
    strings.footer,
  ].join("\n");

  const { start, end, display, p, button } = emailStyles(language);

  const receipt =
    rows.length === 0
      ? ""
      : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border-collapse:collapse">
<tr><td colspan="2" class="heading" style="padding:0 0 8px;font-family:${display};font-size:18px;color:${PALETTE.heading};text-align:${start}">${escape(strings.receipt.title)}</td></tr>
${rows
  .map(
    ([label, value, ltr]) =>
      `<tr><td class="muted rule" style="padding:12px 0;border-top:1px solid ${PALETTE.rim};font-size:14px;color:${PALETTE.muted};text-align:${start}">${escape(label)}</td><td class="ink rule" style="padding:12px 0;border-top:1px solid ${PALETTE.rim};font-size:14px;font-weight:600;color:${PALETTE.ink};text-align:${end}">${ltr ? `<span dir="ltr">${escape(value)}</span>` : escape(value)}</td></tr>`,
  )
  .join("\n")}
</table>`;

  // The plan icons (Neem → Neem Plus when joining, Neem Plus → Neem when it ends), or the wordmark
  // when the image host isn't configured. In Arabic the row runs right to left and the arrow flips.
  const logo = (plan: Plan) =>
    LOGOS
      ? `<img src="${escape(LOGOS[plan].src)}" width="56" height="56" alt="${LOGOS[plan].alt}" style="display:block;width:56px;height:56px;border:0;border-radius:14px">`
      : `<span class="heading" dir="ltr" style="font-family:'Playfair Display', Georgia, serif;font-size:22px;color:${PALETTE.heading}">${planNames[plan]}</span>`;
  const header = `<table role="presentation" cellpadding="0" cellspacing="0" style="display:inline-table"><tr>
<td>${logo(from)}</td>${to ? `
<td class="mark" style="padding:0 14px;font-size:26px;line-height:56px;color:${PALETTE.brand}">${arrow}</td>
<td>${logo(to)}</td>` : ""}
</tr></table>`;

  const html = emailPage({
    language,
    subject,
    preview: paragraphs[0],
    header,
    help: strings.help,
    footer: strings.footer,
    card: `${p(escape(greeting))}
${paragraphs.map((paragraph) => p(escape(paragraph))).join("\n")}
${sandbox ? `<p class="note" style="margin:0 0 16px;padding:10px 16px;border-radius:999px;background:${PALETTE.note};font-size:13px;color:${PALETTE.ink}">${escape(strings.sandbox)}</p>` : ""}
${receipt}
${action ? button(action) : ""}
${invoice ? p(`${escape(invoice.note)} <a class="link" href="${escape(invoice.url)}" style="color:${PALETTE.brand};font-weight:600">${escape(strings.invoiceLink)}</a>`, "muted", "font-size:13px") : ""}`,
  });

  return { subject, html, text };
}
