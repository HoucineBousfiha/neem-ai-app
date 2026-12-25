import type { Metadata } from "next";
import { Suspense } from "react";

import { ShopsAdmin } from "@/components/admin/shops";

export const metadata: Metadata = { title: "Shops" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <ShopsAdmin />
    </Suspense>
  );
}
