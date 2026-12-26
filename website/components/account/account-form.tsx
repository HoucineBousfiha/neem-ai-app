"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import { FIELD, PRIMARY, SECONDARY, TEXT_LINK } from "@/components/market/parts";
import type { AuthStrings } from "@/lib/auth-strings";
import { type Locale, localeHref } from "@/lib/i18n";
import { legal } from "@/lib/site";

import { type AccountFlow, PASSWORD_MIN, type Step, useAccountFlow } from "./flow";

const CODE_LENGTH = 6;

type Props = {
  locale: Locale;
  strings: AuthStrings;
  /** What the person was doing, said instead of the general words on the first step. */
  title?: string;
  body?: string;
  onDone: () => void;
  /** Tells the pop-up how far the person is. */
  onStep?: (step: Step) => void;
  /** Where to come back to when Google or Apple needs the whole page. */
  returnTo: string;
};

/** Signing in or creating an account (PLAN.md 7.10): the same form in the pop-up, on `/sign-in` and before the seller area. */
export function AccountForm(props: Props) {
  const flow = useAccountFlow({ strings: props.strings, onDone: props.onDone, onFallback: props.returnTo });
  const { onStep } = props;
  const { step } = flow;
  useEffect(() => onStep?.(step), [onStep, step]);
  return <AccountFormView {...props} flow={flow} />;
}

export function AccountFormView({ locale, strings, title, body, flow }: Omit<Props, "onDone" | "onStep" | "returnTo"> & { flow: AccountFlow }) {
  const { app, web } = strings;
  const { step, email, codeFor } = flow;
  const heading = {
    email: [title ?? web.title, body ?? web.body],
    password: [app.signInTitle, null],
    create: [app.signUpTitle, web.newBody],
    code: [app.verifyTitle, app.verifySubtitle.replace("{{email}}", `\u2068${email}\u2069`)],
    newPassword: [app.newPasswordTitle, app.newPasswordSubtitle],
  }[step];
  const box = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    // Each step starts at its first field; the dialog itself decides for the first one.
    if (first.current) first.current = false;
    else box.current?.querySelector<HTMLInputElement>("input:not([readonly]):not([hidden])")?.focus();
  }, [step]);
  return (
    <div ref={box} aria-busy={flow.busy} className="flex w-full flex-col">
      <h2 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.01em] text-balance text-heading rtl:tracking-normal">{heading[0]}</h2>
      {heading[1] && <p className="mt-2 text-[14.5px] leading-relaxed text-pretty text-foreground-muted">{heading[1]}</p>}
      <div className="mt-5">
        {step === "email" && <EmailStep flow={flow} strings={strings} />}
        {step === "password" && <PasswordStep flow={flow} strings={strings} />}
        {step === "create" && <CreateStep flow={flow} strings={strings} />}
        {step === "code" && <CodeStep key={codeFor} flow={flow} strings={strings} />}
        {step === "newPassword" && <NewPasswordStep flow={flow} strings={strings} />}
      </div>
      {/* Clerk's bot check, when it wants one, shows here. */}
      <div id="clerk-captcha" className="empty:hidden" />
      {(step === "email" || step === "create") && <Legal text={app.legal} locale={locale} />}
    </div>
  );
}

type StepProps = { flow: AccountFlow; strings: AuthStrings };

/** How the last try went, read out as it changes. */
function Said({ flow, id }: { flow: AccountFlow; id?: string }) {
  const { message } = flow;
  return (
    <p id={id} role="status" aria-live="polite" className={`text-[14px] leading-snug font-medium empty:hidden ${message?.tone === "bad" ? "text-danger" : "text-mark"}`}>
      {message?.text}
    </p>
  );
}

const WIDE = `${PRIMARY} w-full aria-disabled:opacity-60`;
const onSubmit = (send: (data: FormData) => void) => (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  send(new FormData(event.currentTarget));
};

function EmailStep({ flow, strings: { app, web } }: StepProps) {
  const said = useId();
  return (
    <>
      <form noValidate onSubmit={onSubmit((data) => void flow.submitEmail(String(data.get("email"))))} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-[14px] font-medium text-heading">{app.emailLabel}</span>
          <input
            name="email"
            type="email"
            dir="ltr"
            autoComplete="username email"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={flow.email}
            placeholder={app.emailPlaceholder}
            aria-invalid={flow.message?.tone === "bad" || undefined}
            aria-describedby={said}
            className={`${FIELD} rtl:text-right`}
          />
        </label>
        <Said flow={flow} id={said} />
        <button type="submit" aria-disabled={flow.busy} className={WIDE}>
          {web.next}
        </button>
      </form>
      <p className="my-4 flex items-center gap-3 text-[13px] text-foreground-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{web.or}</p>
      <div className="grid gap-2.5">
        <button type="button" aria-disabled={flow.busy} onClick={() => flow.continueWith("google")} className={`${SECONDARY} min-h-12 w-full aria-disabled:opacity-60 pointer-fine:min-h-11`}>
          <GoogleMark />
          {flow.provider === "google" ? web.popupWaiting.replace("{{provider}}", "Google") : app.continueGoogle}
        </button>
        <button type="button" aria-disabled={flow.busy} onClick={() => flow.continueWith("apple")} className={`${SECONDARY} min-h-12 w-full aria-disabled:opacity-60 pointer-fine:min-h-11`}>
          <AppleMark />
          {flow.provider === "apple" ? web.popupWaiting.replace("{{provider}}", "Apple") : app.continueApple}
        </button>
      </div>
    </>
  );
}

/** The email being used, with the way back to change it. A password manager reads it too. */
function Who({ flow, strings: { web } }: StepProps) {
  return (
    <div className="mb-4 flex min-h-12 items-center gap-3 rounded-xl bg-surface-muted ps-4 pe-1.5">
      <input name="email" type="email" dir="ltr" readOnly tabIndex={-1} autoComplete="username" value={flow.email} aria-label={web.title} className="min-w-0 flex-1 truncate bg-transparent text-[14.5px] font-medium text-heading outline-none rtl:text-right" />
      <button type="button" onClick={flow.startOver} className={`h-10 shrink-0 rounded-full px-3 text-[14px] ${TEXT_LINK}`}>
        {web.change}
      </button>
    </div>
  );
}

function PasswordStep({ flow, strings }: StepProps) {
  const { app, web } = strings;
  const said = useId();
  return (
    <form noValidate onSubmit={onSubmit((data) => void flow.submitPassword(String(data.get("password"))))} className="space-y-3">
      <Who flow={flow} strings={strings} />
      <Password label={app.passwordLabel} placeholder={app.signInPasswordPlaceholder} autoComplete="current-password" flow={flow} strings={strings} said={said} />
      <Said flow={flow} id={said} />
      <button type="submit" aria-disabled={flow.busy} className={WIDE}>
        {app.signIn}
      </button>
      <div className="flex flex-wrap justify-between gap-x-4 pt-1">
        <button type="button" onClick={() => void flow.emailCode("signIn")} className={`min-h-10 text-start text-[14px] ${TEXT_LINK}`}>
          {web.useCode}
        </button>
        <button type="button" onClick={() => void flow.emailCode("reset")} className={`min-h-10 text-start text-[14px] ${TEXT_LINK}`}>
          {app.forgotPassword}
        </button>
      </div>
    </form>
  );
}

function CreateStep({ flow, strings }: StepProps) {
  const { app } = strings;
  const said = useId();
  return (
    <form noValidate onSubmit={onSubmit((data) => void flow.submitNew(String(data.get("name")), String(data.get("password"))))} className="space-y-3">
      <Who flow={flow} strings={strings} />
      <label className="block">
        <span className="mb-1.5 block text-[14px] font-medium text-heading">{app.nameLabel}</span>
        <input name="name" dir="auto" autoComplete="given-name" maxLength={60} placeholder={app.namePlaceholder} aria-describedby={said} className={`${FIELD} rtl:text-right`} />
      </label>
      <Password label={app.passwordLabel} placeholder={app.newPasswordPlaceholder.replace("{{min}}", String(PASSWORD_MIN))} autoComplete="new-password" flow={flow} strings={strings} said={said} />
      <Said flow={flow} id={said} />
      <button type="submit" aria-disabled={flow.busy} className={WIDE}>
        {app.signUp}
      </button>
    </form>
  );
}

function NewPasswordStep({ flow, strings }: StepProps) {
  const { app } = strings;
  const said = useId();
  return (
    <form noValidate onSubmit={onSubmit((data) => void flow.submitNewPassword(String(data.get("password"))))} className="space-y-3">
      <input name="email" type="email" hidden readOnly autoComplete="username" value={flow.email} />
      <Password label={app.newPasswordLabel} placeholder={app.newPasswordPlaceholder.replace("{{min}}", String(PASSWORD_MIN))} autoComplete="new-password" flow={flow} strings={strings} said={said} />
      <Said flow={flow} id={said} />
      <button type="submit" aria-disabled={flow.busy} className={WIDE}>
        {app.savePassword}
      </button>
    </form>
  );
}

/** Typed once, with the eye to check it, instead of twice. */
function Password({ label, placeholder, autoComplete, flow, strings: { app }, said }: StepProps & { label: string; placeholder: string; autoComplete: string; said: string }) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium text-heading">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name="password"
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          placeholder={placeholder}
          aria-invalid={flow.message?.tone === "bad" || undefined}
          aria-describedby={said}
          className={`${FIELD} pe-12`}
        />
        <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? app.hidePassword : app.showPassword} title={shown ? app.hidePassword : app.showPassword} className="absolute inset-y-0 end-1 my-auto flex size-10 items-center justify-center rounded-full text-foreground-muted hover:text-heading">
          <EyeMark crossed={shown} />
        </button>
      </div>
    </div>
  );
}

/** Six boxes over one real field, so a code pastes, fills from the phone's messages, and sends itself. */
function CodeStep({ flow, strings }: StepProps) {
  const { app } = strings;
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const said = useId();
  const bad = flow.message?.tone === "bad";
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === CODE_LENGTH) void flow.submitCode(code);
      }}
      className="space-y-3">
      <div dir="ltr" className="relative">
        <div aria-hidden="true" className="grid grid-cols-6 gap-2">
          {Array.from({ length: CODE_LENGTH }, (_, index) => (
            <span
              key={index}
              className={`flex h-14 items-center justify-center rounded-xl border bg-surface text-[22px] font-semibold text-heading ${
                bad ? "border-danger" : focused && index === Math.min(code.length, CODE_LENGTH - 1) ? "border-mark outline-1 outline-mark" : "border-line"
              }`}>
              {code[index]}
            </span>
          ))}
        </div>
        <input
          value={code}
          onChange={(event) => {
            // Arabic keyboards type their own digits.
            const typed = event.target.value
              .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
              .replace(/\D/g, "")
              .slice(0, CODE_LENGTH);
            setCode(typed);
            if (typed.length === CODE_LENGTH && typed !== code) void flow.submitCode(typed);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label={app.codeLabel}
          aria-invalid={bad || undefined}
          aria-describedby={said}
          className="absolute inset-0 w-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
        />
      </div>
      <Said flow={flow} id={said} />
      <button type="submit" aria-disabled={flow.busy || code.length < CODE_LENGTH} className={WIDE}>
        {app.verify}
      </button>
      <div className="flex flex-wrap justify-between gap-x-4 pt-1">
        <button type="button" onClick={() => void flow.resend()} className={`min-h-10 text-start text-[14px] ${TEXT_LINK}`}>
          {app.resend}
        </button>
        <button type="button" onClick={flow.startOver} className={`min-h-10 text-start text-[14px] ${TEXT_LINK}`}>
          {app.useDifferentEmail}
        </button>
      </div>
    </form>
  );
}

/** The app's own sentence: an account is never made without it. Its pages open beside, so nothing typed is lost. */
function Legal({ text, locale }: { text: string; locale: Locale }) {
  return (
    <p className="mt-5 text-[12.5px] leading-relaxed text-foreground-muted">
      {text
        .replace("{{age}}", legal.minimumAge)
        .split(/(<(?:terms|privacy)>.*?<\/(?:terms|privacy)>)/)
        .map((part) => {
          const link = /^<(terms|privacy)>(.*)<\//.exec(part);
          return link ? (
            <Link key={part} href={localeHref(locale, `/${link[1]}`)} target="_blank" className="font-medium text-mark underline underline-offset-2">
              {link[2]}
            </Link>
          ) : (
            part
          );
        })}
    </p>
  );
}

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.81Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.1A12 12 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.27 14.27a7.2 7.2 0 0 1 0-4.54v-3.1H1.28a12 12 0 0 0 0 10.74l3.99-3.1Z" />
    <path fill="#EA4335" d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.43-3.43A11.97 11.97 0 0 0 1.28 6.63l3.99 3.1C6.22 6.88 8.87 4.77 12 4.77Z" />
  </svg>
);

const AppleMark = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.05 12.54c-.03-2.86 2.34-4.24 2.45-4.31-1.34-1.95-3.41-2.22-4.15-2.25-1.76-.18-3.45 1.04-4.34 1.04-.9 0-2.28-1.01-3.75-.99-1.93.03-3.71 1.12-4.7 2.85-2.01 3.48-.51 8.63 1.44 11.46.96 1.38 2.1 2.94 3.59 2.88 1.44-.06 1.99-.93 3.73-.93 1.74 0 2.24.93 3.76.9 1.55-.03 2.54-1.41 3.49-2.8 1.1-1.61 1.55-3.17 1.58-3.25-.04-.02-3.03-1.16-3.06-4.61ZM14.2 4.13c.79-.96 1.33-2.3 1.18-3.63-1.14.05-2.53.76-3.35 1.72-.73.85-1.38 2.21-1.2 3.51 1.27.1 2.57-.65 3.37-1.6Z" />
  </svg>
);

const EyeMark = ({ crossed }: { crossed: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
    {crossed && <path d="m4 4 16 16" />}
  </svg>
);
