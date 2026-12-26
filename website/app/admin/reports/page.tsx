import type { Metadata } from "next";
import { Suspense } from "react";

import { ReportsAdmin } from "@/components/admin/reports";

export const metadata: Metadata = { title: "Reports" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <ReportsAdmin />
    </Suspense>
  );
}
