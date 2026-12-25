import type { Metadata } from "next";
import { Suspense } from "react";

import { BadgesAdmin } from "@/components/admin/badges";

export const metadata: Metadata = { title: "Badge requests" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <BadgesAdmin />
    </Suspense>
  );
}
