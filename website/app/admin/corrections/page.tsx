import type { Metadata } from "next";
import { Suspense } from "react";

import { CorrectionsAdmin } from "@/components/admin/corrections";

export const metadata: Metadata = { title: "Corrections" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <CorrectionsAdmin />
    </Suspense>
  );
}
