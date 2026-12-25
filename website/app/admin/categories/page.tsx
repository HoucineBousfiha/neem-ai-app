import type { Metadata } from "next";
import { Suspense } from "react";

import { CategoriesAdmin } from "@/components/admin/lists";

export const metadata: Metadata = { title: "Categories" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <CategoriesAdmin />
    </Suspense>
  );
}
