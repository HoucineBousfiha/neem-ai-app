import { Suspense } from "react";

import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import { SsoCallback } from "@/components/market/sso-callback";

export const generateMetadata = () => privateMetadata("en", "signIn");

export default function Page() {
  return (
    <div className={PAGE}>
      <Suspense>
        <SsoCallback />
      </Suspense>
    </div>
  );
}
