import type { Metadata } from "next";
import { Suspense } from "react";

import { ProductsAdmin } from "@/components/admin/products";

export const metadata: Metadata = { title: "Products to review" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <ProductsAdmin />
    </Suspense>
  );
}
