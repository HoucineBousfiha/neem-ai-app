import type { Metadata } from "next";
import { Suspense } from "react";

import { ActivityAdmin } from "@/components/admin/activity";

export const metadata: Metadata = { title: "Activity log" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <ActivityAdmin />
    </Suspense>
  );
}
