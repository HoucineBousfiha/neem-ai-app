import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminApp } from "@/components/admin/admin-app";
import { ShopsAdmin } from "@/components/admin/shops";
import { ListSkeleton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Shops" };

export default function AdminShopsPage() {
  return (
    <AdminApp current="shops">
      {/* The tab lives in the address (?tab=): read in the browser. */}
      <Suspense fallback={<ListSkeleton />}>
        <ShopsAdmin />
      </Suspense>
    </AdminApp>
  );
}
