import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminApp } from "@/components/admin/admin-app";
import { OrdersAdmin } from "@/components/admin/orders";
import { ListSkeleton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Orders" };

export default function AdminOrdersPage() {
  return (
    <AdminApp current="orders">
      {/* The tab and filters live in the address: read in the browser. */}
      <Suspense fallback={<ListSkeleton />}>
        <OrdersAdmin />
      </Suspense>
    </AdminApp>
  );
}
