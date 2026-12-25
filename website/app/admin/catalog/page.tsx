import type { Metadata } from "next";
import { Suspense } from "react";

import { CatalogAdmin } from "@/components/admin/catalog";

export const metadata: Metadata = { title: "Catalog" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <CatalogAdmin />
    </Suspense>
  );
}
