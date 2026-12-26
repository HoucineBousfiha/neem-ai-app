import { ClerkProvider } from "@clerk/nextjs";
import { arSA, frFR } from "@clerk/localizations";

import type { Locale } from "@/lib/i18n";

/** Clerk's forms in the page's language, with the hints its own translations leave in English. */
const WORDS = {
  en: undefined,
  fr: { ...frFR, formFieldInputPlaceholder__emailAddress: "Votre adresse e-mail", formFieldInputPlaceholder__password: "Votre mot de passe", formFieldInputPlaceholder__signUpPassword: "Votre mot de passe" },
  ar: { ...arSA, formFieldInputPlaceholder__emailAddress: "أدخل بريدك الإلكتروني", formFieldInputPlaceholder__password: "أدخل كلمة المرور", formFieldInputPlaceholder__signUpPassword: "اختر كلمة مرور" },
};

/** Accounts for a part of the site (the marketplace, the seller area), in its language and the site's colours. */
export function ClerkArea({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <ClerkProvider
      localization={WORDS[locale]}
      appearance={{
        variables: {
          colorPrimary: "var(--brand)",
          colorPrimaryForeground: "var(--on-brand)",
          colorBackground: "var(--surface)",
          colorForeground: "var(--heading)",
          colorMutedForeground: "var(--foreground-muted)",
          colorInput: "var(--surface-muted)",
          colorInputForeground: "var(--foreground)",
          colorNeutral: "var(--foreground)",
          borderRadius: "14px",
          fontFamily: "var(--font-sans)",
        },
        options: { logoImageUrl: "/icon.svg" },
        // The page already shows the logo; the way to the other form is under the card (`account-form.tsx`).
        elements: { footerAction: { display: "none" }, logoBox: { display: "none" } },
      }}>
      {children}
    </ClerkProvider>
  );
}
