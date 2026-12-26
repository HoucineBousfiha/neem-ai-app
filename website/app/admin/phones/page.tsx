import type { Metadata } from "next";
import { Suspense } from "react";

import { PhonesAdmin } from "@/components/admin/phones";

export const metadata: Metadata = { title: "Phone numbers" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <PhonesAdmin />
    </Suspense>
  );
}
