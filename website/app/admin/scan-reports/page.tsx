import type { Metadata } from "next";
import { Suspense } from "react";

import { ScanReportsAdmin } from "@/components/admin/scan-reports";

export const metadata: Metadata = { title: "Scan reports" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <ScanReportsAdmin />
    </Suspense>
  );
}
