"use client";

import { useClerk, useSignIn, useSignUp } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { useRef, useState } from "react";

import type { AuthStrings } from "@/lib/auth-strings";

/** Mirrors the app (src/lib/auth-errors.ts) and Clerk's own setting. */
export const PASSWORD_MIN = 8;
const EMAIL = /^\S+@\S+\.\S+$/;

/**
 * - email: who is it? Clerk says whether the account exists.
 * - password / create: the account's password, or a name and a password for a new one.
 * - code: the six digits sent by email (a new account, a new device, or instead of the password).
 * - newPassword: after the code of a forgotten password.
 */
export type Step = "email" | "password" | "create" | "code" | "newPassword";
export type Provider = "google" | "apple";
type CodeFor = "signIn" | "device" | "signUp" | "reset";
export type FlowMessage = { tone: "bad" | "info"; text: string };

// Clerk's messages are English only: its codes lead to the app's own sentences.
const ERRORS: Record<string, keyof AuthStrings["app"]["errors"]> = {
  form_identifier_not_found: "accountNotFound",
  form_identifier_exists: "emailTaken",
  form_password_incorrect: "incorrectPassword",
  form_param_format_invalid: "invalidEmail",
  form_identifier_invalid: "invalidEmail",
  form_password_length_too_short: "passwordTooShort",
  form_password_validation_failed: "passwordTooShort",
  form_password_not_strong_enough: "passwordTooShort",
  form_password_pwned: "passwordPwned",
  form_code_incorrect: "incorrectCode",
  verification_failed: "incorrectCode",
  verification_expired: "expiredCode",
  strategy_for_user_invalid: "socialAccount",
  too_many_requests: "tooManyRequests",
};

function codeOf(error: unknown): string | null {
  if (isClerkAPIResponseError(error)) return error.errors[0]?.code ?? null;
  return error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : null;
}

/** Google or Apple in a small window over the page; null when the browser refuses it. */
function openWindow() {
  const [width, height] = [480, 680];
  const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
  const top = window.screenY + Math.max(0, (window.outerHeight - height) / 3);
  return window.open("", "neem-account", `popup,width=${width},height=${height},left=${left},top=${top}`);
}

/** Resolves a moment after the person closed the window (its answer may still be arriving). */
const closedByPerson = (opened: Window) =>
  new Promise<"closed">((resolve) => {
    const timer = setInterval(() => {
      if (!opened.closed) return;
      clearInterval(timer);
      setTimeout(() => resolve("closed"), 1500);
    }, 400);
  });

export type AccountFlow = ReturnType<typeof useAccountFlow>;

/** Signing in or creating an account, one small step at a time (the app's src/app/sign-in-email.tsx and sign-up-email.tsx). */
export function useAccountFlow({ strings, onDone, onFallback }: { strings: AuthStrings; onDone: () => void; onFallback: string }) {
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const clerk = useClerk();
  const [step, setStep] = useState<Step>("email");
  const [codeFor, setCodeFor] = useState<CodeFor>("signIn");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [message, setMessage] = useState<FlowMessage | null>(null);
  const working = useRef(false);

  const say = (key: keyof AuthStrings["app"]["errors"]) => setMessage({ tone: "bad", text: strings.app.errors[key].replace("{{min}}", String(PASSWORD_MIN)) });
  const fail = (error: unknown) => {
    const code = codeOf(error);
    // Signed in meanwhile, in another tab: this page only has to notice.
    if (code === "session_exists" || code === "identifier_already_signed_in") return window.location.reload();
    say((code && ERRORS[code]) || "generic");
  };

  /** One request at a time; whatever throws is said like any refusal. */
  const run = async (work: () => Promise<unknown>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const error = await work();
      if (error) fail(error);
    } catch (err) {
      fail(err);
    }
    working.current = false;
    setBusy(false);
  };

  const go = (to: Step) => {
    setMessage(null);
    setStep(to);
  };
  const askCode = (reason: CodeFor) => {
    setCodeFor(reason);
    go("code");
  };
  const finish = async (made: { finalize: (typeof signIn)["finalize"] }) => {
    // The page stays where it is: what was asked for happens here.
    const { error } = await made.finalize({ navigate: () => {} });
    if (error) return error;
    onDone();
  };

  /** Where the sign-in stands after a password, a code or a window. */
  const advance = async (): Promise<unknown> => {
    if (signIn.status === "complete") return finish(signIn);
    const byEmail = signIn.supportedSecondFactors?.some((factor) => factor.strategy === "email_code");
    if ((signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") && byEmail) {
      const { error } = await signIn.mfa.sendEmailCode();
      if (error) return error;
      return askCode("device");
    }
    if (signIn.status === "needs_new_password") return go("newPassword");
    say("generic");
  };

  const send = async (reason: CodeFor) => {
    const { error } =
      reason === "signUp"
        ? await signUp.verifications.sendEmailCode()
        : reason === "device"
          ? await signIn.mfa.sendEmailCode()
          : reason === "reset"
            ? await signIn.resetPasswordEmailCode.sendCode()
            : await signIn.emailCode.sendCode();
    return error;
  };

  return {
    step,
    email,
    busy,
    provider,
    message,
    codeFor,

    submitEmail: (typed: string) =>
      run(async () => {
        const address = typed.trim();
        setEmail(address);
        if (!EMAIL.test(address)) return say("invalidEmail");
        const { error } = await signIn.create({ identifier: address });
        if (codeOf(error) === "form_identifier_not_found") return go("create");
        if (error) return error;
        const ways = signIn.supportedFirstFactors.map((factor) => factor.strategy);
        if (ways.includes("password")) return go("password");
        if (!ways.includes("email_code")) return say("socialAccount");
        const refused = await send("signIn");
        if (refused) return refused;
        askCode("signIn");
      }),

    submitPassword: (password: string) =>
      run(async () => {
        const { error } = await signIn.password({ emailAddress: email, password });
        return error ?? advance();
      }),

    /** A code by email, instead of the password or to choose a new one. */
    emailCode: (reason: "signIn" | "reset") =>
      run(async () => {
        // A refused password leaves an attempt that may not take a code: start a fresh one.
        const { error } = await signIn.create({ identifier: email });
        if (error) return error;
        const refused = await send(reason);
        if (refused) return refused;
        askCode(reason);
      }),

    submitNew: (name: string, password: string) =>
      run(async () => {
        if (!name.trim()) return say("nameRequired");
        if (password.length < PASSWORD_MIN) return say("passwordTooShort");
        const { error } = await signUp.password({ emailAddress: email, password, firstName: name.trim() });
        if (error) return error;
        if (signUp.status === "complete") return finish(signUp);
        const refused = await send("signUp");
        if (refused) return refused;
        askCode("signUp");
      }),

    submitCode: (code: string) =>
      run(async () => {
        if (codeFor === "signUp") {
          const { error } = await signUp.verifications.verifyEmailCode({ code });
          if (error) return error;
          return signUp.status === "complete" ? finish(signUp) : say("generic");
        }
        const { error } =
          codeFor === "device" ? await signIn.mfa.verifyEmailCode({ code }) : codeFor === "reset" ? await signIn.resetPasswordEmailCode.verifyCode({ code }) : await signIn.emailCode.verifyCode({ code });
        return error ?? advance();
      }),

    resend: () =>
      run(async () => {
        const error = await send(codeFor);
        if (error) return error;
        setMessage({ tone: "info", text: strings.app.codeResent });
      }),

    submitNewPassword: (password: string) =>
      run(async () => {
        if (password.length < PASSWORD_MIN) return say("passwordTooShort");
        const { error } = await signIn.resetPasswordEmailCode.submitPassword({ password, signOutOfOtherSessions: true });
        return error ?? advance();
      }),

    /** Back to the email, kept as typed. */
    startOver: () => {
      go("email");
      void signIn.reset();
      void signUp.reset();
    },

    /** Google or Apple. Must run right in the press, or the browser refuses the window. */
    continueWith: (chosen: Provider) => {
      if (working.current) return;
      const opened = openWindow();
      const strategy = `oauth_${chosen}` as const;
      const urls = { redirectUrl: onFallback, redirectCallbackUrl: `/sso-callback?next=${encodeURIComponent(onFallback)}` };
      setProvider(chosen);
      void run(async () => {
        // An email tried before would stop the window from ever leaving.
        await signIn.reset();
        // Refused (some phones, in-app browsers): the whole page goes, and comes back.
        if (!opened) return (await signIn.sso({ strategy, ...urls })).error;
        const answer = await Promise.race([signIn.sso({ strategy, ...urls, popup: opened }), closedByPerson(opened)]);
        opened.close();
        if (answer === "closed") return;
        if (answer.error) return answer.error;
        if (signIn.existingSession) {
          await clerk.setActive({ session: signIn.existingSession.sessionId, navigate: () => {} });
          return onDone();
        }
        if (signIn.isTransferable) {
          // New to Neem: the account is made from what Google or Apple shared.
          const { error } = await signUp.create({ transfer: true });
          if (error) return error;
          return signUp.status === "complete" ? finish(signUp) : say("generic");
        }
        return advance();
      }).finally(() => setProvider(null));
    },
  };
}
