import type { Metadata } from "next";
import { Suspense } from "react";

import { OffersAdmin } from "@/components/admin/offers";

export const metadata: Metadata = { title: "Prices and stock" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <OffersAdmin />
    </Suspense>
  );
}
