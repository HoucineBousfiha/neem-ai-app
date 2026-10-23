"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { fmt } from "@/lib/i18n";

import { ArrowRightIcon, CheckIcon } from "./icons";
import { useLocale } from "./locale";
import { Rich } from "./rich";

// Labels per language: contact.form.topics in lib/i18n/dict.
const TOPICS = ["account", "scan", "simulation", "routine", "billing", "other"] as const;

type Topic = (typeof TOPICS)[number];

/** Placeholders in lib/site.ts look like "[support@your-domain.com]": the brackets aren't part of the address. */
const clean = (address: string) => address.replace(/[[\]]/g, "");

/**
 * "Email us": the site is static, so nothing is sent from here. The form composes the message and
 * opens it in the visitor's mail app (mailto), ready to send from their own address.
 */
export function ContactForm({ supportEmail }: { supportEmail: string }) {
  const { t: dict } = useLocale();
  const t = dict.contact.form;
  const address = clean(supportEmail);
  const [topic, setTopic] = useState<Topic>("account");
  const [accountEmail, setAccountEmail] = useState("");
  const [device, setDevice] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  // The message is written in the visitor's language.
  const topicLabel = t.topics[topic];
  const subject = fmt(t.subject, { topic: topicLabel });
  const body = [
    message.trim() || t.empty,
    "",
    "—",
    fmt(t.topicLine, { topic: topicLabel }),
    fmt(t.accountLine, { value: accountEmail.trim() || t.notGiven }),
    fmt(t.deviceLine, { value: device.trim() || t.notGiven }),
  ].join("\n");
  const href = `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the address stays visible to copy by hand.
    }
  };

  const field =
    "w-full rounded-2xl border border-line bg-surface/80 px-4 py-3 text-[14.5px] text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-foreground-subtle focus:border-mark/60 focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--mark)_14%,transparent)] dark:bg-surface/60";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        window.location.href = href;
      }}
      className="glass glass-sheen rounded-[28px] p-6 sm:p-8">
      <fieldset>
        <legend className="text-[13px] font-semibold text-heading">{t.topicLegend}</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {TOPICS.map((id) => {
            const on = id === topic;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => setTopic(id)}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition-transform active:scale-[0.97] ${
                  on ? "btn-primary" : "glass-lite text-foreground hover:text-heading"
                }`}>
                {on && <CheckIcon size={13} />}
                {t.topics[id]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-[13px] font-semibold text-heading">{t.accountEmail}</span>
          <input
            type="email"
            dir="ltr"
            autoComplete="email"
            value={accountEmail}
            onChange={(e) => setAccountEmail(e.target.value)}
            placeholder={t.accountPlaceholder}
            className={`mt-2 ${field}`}
          />
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold text-heading">{t.device}</span>
          <input
            value={device}
            onChange={(e) => setDevice(e.target.value)}
            placeholder={t.devicePlaceholder}
            className={`mt-2 ${field}`}
          />
        </label>
      </div>

      <label className="mt-4 block">
        <span className="text-[13px] font-semibold text-heading">{t.message}</span>
        <textarea
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t.messagePlaceholder}
          className={`mt-2 resize-none ${field}`}
        />
      </label>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          className="btn-primary group inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-[14.5px] font-semibold transition-[filter,transform] hover:brightness-110 active:scale-[0.98]">
          {t.send}
          <ArrowRightIcon size={16} className="transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
        </button>
        <button
          type="button"
          onClick={() => void copy()}
          className="glass-lite relative inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-[13.5px] font-semibold text-heading transition-transform active:scale-[0.98]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={copied ? "copied" : "copy"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="flex items-center gap-1.5">
              {copied ? (
                <>
                  <CheckIcon size={14} className="text-mark" /> {t.copied}
                </>
              ) : (
                <>{t.copy}</>
              )}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
      <p className="mt-4 text-[12.5px] leading-relaxed text-foreground-subtle">
        <Rich
          text={t.hint}
          tags={{
            mail: (
              <a href={`mailto:${address}`} dir="ltr" className="font-medium text-mark underline underline-offset-2">
                {address}
              </a>
            ),
          }}
        />
      </p>
    </form>
  );
}
