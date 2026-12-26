import type { Locale } from "@/lib/i18n";
import { personalStrings } from "@/lib/market/strings";

import { PAGE } from "../parts";
import { PersonalProvider } from "./personal";

/** The person's own pages in one language: only they carry these words. */
export async function AccountArea({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <PersonalProvider strings={await personalStrings(locale)}>
      <div className={PAGE}>{children}</div>
    </PersonalProvider>
  );
}
