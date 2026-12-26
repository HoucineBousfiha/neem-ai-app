import { Suspense } from "react";

import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import { SignInPage } from "@/components/market/sign-in";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "signIn");

export default function Page() {
  return (
    <div className={PAGE}>
      <Suspense>
        <SignInPage />
      </Suspense>
    </div>
  );
}
