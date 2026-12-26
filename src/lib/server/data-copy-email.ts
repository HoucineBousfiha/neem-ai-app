// Server-only. The email with the private link to a copy of the person's data, in their app
// language. Relative .ts imports, so Node's test runner can load it.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import { type EmailLanguage, emailPage, emailStyles, escape, fill, logoTile } from "./email-layout.ts";

const STRINGS = { en: en.dataCopyEmail, fr: fr.dataCopyEmail, ar: ar.dataCopyEmail };
const GREETINGS = { en: en.billingEmail, fr: fr.billingEmail, ar: ar.billingEmail };

export function dataCopyEmail({ language, firstName, url, days }: { language: EmailLanguage; firstName: string | null; url: string; days: number }) {
  const strings = STRINGS[language];
  const { greeting, greetingNoName, help } = GREETINGS[language];
  const { p, button } = emailStyles(language);
  const hello = firstName?.trim() ? fill(greeting, { name: firstName.trim() }) : greetingNoName;
  const expires = fill(strings.expires, { days: String(days) });
  const html = emailPage({
    language,
    subject: strings.subject,
    preview: strings.body,
    header: logoTile("neem"),
    help,
    footer: strings.footer,
    card: [p(escape(hello)), p(escape(strings.body)), button({ label: strings.button, url }), p(escape(expires), "muted", "font-size:14px"), p(escape(strings.notYou), "muted", "font-size:14px")].join("\n"),
  });
  const text = [hello, "", strings.body, "", `${strings.button}: ${url}`, "", expires, strings.notYou, "", help, "", "Neem", strings.footer].join("\n");
  return { subject: strings.subject, html, text };
}
