import { Suspense } from "react";

import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import { SignInPage } from "@/components/market/sign-in";

export const generateMetadata = () => privateMetadata("en", "signIn");

export default function Page() {
  return (
    <div className={PAGE}>
      <Suspense>
        <SignInPage />
      </Suspense>
    </div>
  );
}
