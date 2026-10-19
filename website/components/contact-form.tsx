"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { ArrowRightIcon, CheckIcon } from "./icons";

const TOPICS = [
  { id: "account", label: "Account & sign-in" },
  { id: "scan", label: "Scanning a product" },
  { id: "simulation", label: "Simulations" },
  { id: "routine", label: "Routines & reminders" },
  { id: "billing", label: "Neem Plus & billing" },
  { id: "other", label: "Something else" },
] as const;

type Topic = (typeof TOPICS)[number]["id"];

/** Placeholders in lib/site.ts look like "[support@your-domain.com]": the brackets aren't part of the address. */
const clean = (address: string) => address.replace(/[[\]]/g, "");

/**
 * "Email us": the site is static, so nothing is sent from here. The form composes the message and
 * opens it in the visitor's mail app (mailto), ready to send from their own address.
 */
export function ContactForm({ supportEmail }: { supportEmail: string }) {
  const address = clean(supportEmail);
  const [topic, setTopic] = useState<Topic>("account");
  const [accountEmail, setAccountEmail] = useState("");
  const [device, setDevice] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  const topicLabel = TOPICS.find((t) => t.id === topic)!.label;
  const subject = `Neem support: ${topicLabel}`;
  const body = [
    message.trim() || "(Describe what happened here.)",
    "",
    "—",
    `Topic: ${topicLabel}`,
    `Neem account email: ${accountEmail.trim() || "(not given)"}`,
    `Phone and app version: ${device.trim() || "(not given)"}`,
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
        <legend className="text-[13px] font-semibold text-heading">What can we help with?</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {TOPICS.map((t) => {
            const on = t.id === topic;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => setTopic(t.id)}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition-transform active:scale-[0.97] ${
                  on ? "btn-primary" : "glass-lite text-foreground hover:text-heading"
                }`}>
                {on && <CheckIcon size={13} />}
                {t.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-[13px] font-semibold text-heading">Your Neem account email</span>
          <input
            type="email"
            autoComplete="email"
            value={accountEmail}
            onChange={(e) => setAccountEmail(e.target.value)}
            placeholder="you@example.com"
            className={`mt-2 ${field}`}
          />
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold text-heading">Phone and app version</span>
          <input
            value={device}
            onChange={(e) => setDevice(e.target.value)}
            placeholder="e.g. iPhone 16, Neem 1.0.0"
            className={`mt-2 ${field}`}
          />
        </label>
      </div>

      <label className="mt-4 block">
        <span className="text-[13px] font-semibold text-heading">What happened?</span>
        <textarea
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us what you were doing and what you expected. Screenshots help: you can attach them in your mail app."
          className={`mt-2 resize-none ${field}`}
        />
      </label>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          className="btn-primary group inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-[14.5px] font-semibold transition-[filter,transform] hover:brightness-110 active:scale-[0.98]">
          Email us
          <ArrowRightIcon size={16} className="transition-transform group-hover:translate-x-0.5" />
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
                  <CheckIcon size={14} className="text-mark" /> Copied
                </>
              ) : (
                <>Copy address</>
              )}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
      <p className="mt-4 text-[12.5px] leading-relaxed text-foreground-subtle">
        “Email us” opens your mail app with this message ready to send to{" "}
        <a href={`mailto:${address}`} className="font-medium text-mark underline underline-offset-2">
          {address}
        </a>
        . Nothing is sent from this page.
      </p>
    </form>
  );
}
