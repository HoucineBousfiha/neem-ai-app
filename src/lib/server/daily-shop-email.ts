// Server-only. The morning email to a shop's team, in the reader's app language: what waits for the
// shop, each line opening its page of the seller area. Relative .ts imports, so Node's test runner can load it.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import { firstDeadline, type ShopTodo, TODO_ROWS } from "../../shared/marketplace/daily-email.ts";
import { type EmailLanguage, emailPage, emailStyles, escape, fill, logoTile, PALETTE } from "./email-layout.ts";

const STRINGS = { en: en.dailyShopEmail, fr: fr.dailyShopEmail, ar: ar.dailyShopEmail };
const GREETINGS = { en: en.billingEmail, fr: fr.billingEmail, ar: ar.billingEmail };
const isLanguage = (value: string | null): value is EmailLanguage => value !== null && value in STRINGS;

export function dailyShopEmail({ locale, firstName, shop, todo, now, website }: { locale: string | null; firstName: string | null; shop: string; todo: ShopTodo; now: Date; website: string }) {
  const language = isLanguage(locale) ? locale : "en";
  const strings = STRINGS[language];
  const { greeting, greetingNoName, help } = GREETINGS[language];
  const { start, end, p, button } = emailStyles(language);
  const link = (path: string) => `${website}${language === "en" ? "" : `/${language}`}${path}`;

  const subject = fill(strings.subject, { shop });
  const hello = firstName?.trim() ? fill(greeting, { name: firstName.trim() }) : greetingNoName;
  const rows = TODO_ROWS.filter(([row]) => todo[row] > 0).map(([row, path]) => ({ label: strings.rows[row], count: String(todo[row]), url: link(path) }));
  const deadline = firstDeadline(todo, now);
  // Morocco's own clock, whatever the reader's phone says. Arabic keeps Latin digits, like the app.
  const when = deadline && new Intl.DateTimeFormat(language === "ar" ? "ar-u-nu-latn" : language, { weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Casablanca" }).format(deadline);
  const urgent = when && fill(strings.deadline, { when });

  const cell = `padding:14px 0;border-top:1px solid ${PALETTE.rim};font-size:16px;text-align`;
  const list = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-collapse:collapse">
${rows
  .map(
    ({ label, count, url }) =>
      `<tr><td class="rule" style="${cell}:${start}"><a class="link" href="${escape(url)}" style="color:${PALETTE.brand};font-weight:600;text-decoration:none">${escape(label)}</a></td><td class="ink rule" style="${cell}:${end};font-weight:600;color:${PALETTE.ink}">${count}</td></tr>`,
  )
  .join("\n")}
</table>`;
  const html = emailPage({
    language,
    subject,
    preview: rows.map(({ label, count }) => `${label}: ${count}`).join(" · "),
    header: logoTile("neem"),
    help,
    footer: strings.footer,
    card: [p(escape(hello)), p(escape(strings.body)), list, urgent ? p(escape(urgent), "muted", "font-size:14px") : "", button({ label: strings.button, url: link("/seller") }), p(`<a class="link" href="${escape(link("/seller/shop#daily-email"))}" style="color:${PALETTE.brand}">${escape(strings.turnOff)}</a>`, "muted", "font-size:13px")].join("\n"),
  });
  const text = [hello, "", strings.body, "", ...rows.map(({ label, count }) => `${label}: ${count}`), "", ...(urgent ? [urgent, ""] : []), `${strings.button}: ${link("/seller")}`, `${strings.turnOff}: ${link("/seller/shop#daily-email")}`, "", help, "", "Neem", strings.footer].join("\n");
  return { subject, html, text };
}
