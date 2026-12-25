import type { Metadata } from "next";
import { Suspense } from "react";

import { OrdersAdmin } from "@/components/admin/orders";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <OrdersAdmin />
    </Suspense>
  );
}
