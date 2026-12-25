import type { Metadata } from "next";
import { Suspense } from "react";

import { DisputesAdmin } from "@/components/admin/disputes";

export const metadata: Metadata = { title: "Disputes" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <DisputesAdmin />
    </Suspense>
  );
}
