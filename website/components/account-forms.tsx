"use client";

import { SignIn, SignUp } from "@clerk/nextjs";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { TEXT_LINK } from "@/components/market/parts";
import { type Locale, localeHref } from "@/lib/i18n";
import { legal } from "@/lib/site";

const TEXT = {
  en: {
    newToNeem: "New to Neem?",
    create: "Create an account",
    have: "Already have an account?",
    signIn: "Sign in",
    // The app's own sentence (`auth.legal`): an account is never made without it.
    legal: "By continuing, you confirm you’re {{age}} or older and agree to our <terms>Terms of Service</terms> and <privacy>Privacy Policy</privacy>.",
  },
  fr: {
    newToNeem: "Nouveau sur Neem ?",
    create: "Créer un compte",
    have: "Vous avez déjà un compte ?",
    signIn: "Se connecter",
    legal: "En continuant, vous confirmez avoir {{age}} ans ou plus et acceptez nos <terms>Conditions d’utilisation</terms> et notre <privacy>Politique de confidentialité</privacy>.",
  },
  ar: {
    newToNeem: "جديد على Neem؟",
    create: "أنشئ حساباً",
    have: "لديك حساب بالفعل؟",
    signIn: "سجّل الدخول",
    legal: "بالمتابعة، فإنك تؤكد أن عمرك {{age}} عامًا أو أكثر وتوافق على <terms>شروط الخدمة</terms> و<privacy>سياسة الخصوصية</privacy>.",
  },
} as const satisfies Record<Locale, unknown>;

/**
 * Sign in, or create an account, each with the way to the other, then back `to` where one was.
 * `here` is this page's own address: which form shows is in it (`new`), so it holds through Google or
 * Apple. The age and terms stand above both, since either can end in a new account.
 */
export function AccountForms({ locale, here, to }: { locale: Locale; here: string; to: string }) {
  const text = TEXT[locale];
  const joining = useSearchParams().has("new");
  const joinUrl = `${here}${here.includes("?") ? "&" : "?"}new=1`;
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <p className="max-w-[400px] text-center text-[13.5px] leading-relaxed text-foreground-muted">
        {text.legal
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
      {joining ? <SignUp routing="hash" signInUrl={here} fallbackRedirectUrl={to} signInFallbackRedirectUrl={to} /> : <SignIn routing="hash" signUpUrl={joinUrl} fallbackRedirectUrl={to} signUpFallbackRedirectUrl={to} />}
      <p className="text-center text-[15px] text-foreground-muted">
        {joining ? text.have : text.newToNeem}{" "}
        <Link href={joining ? here : joinUrl} className={`inline-block py-2 ${TEXT_LINK}`}>
          {joining ? text.signIn : text.create}
        </Link>
      </p>
    </div>
  );
}
