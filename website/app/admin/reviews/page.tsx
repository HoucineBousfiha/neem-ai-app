import type { Metadata } from "next";
import { Suspense } from "react";

import { ReviewsAdmin } from "@/components/admin/reviews";

export const metadata: Metadata = { title: "Reviews" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <ReviewsAdmin />
    </Suspense>
  );
}
