import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminApp } from "@/components/admin/admin-app";
import { CatalogAdmin } from "@/components/admin/catalog";
import { ListSkeleton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Catalog" };

export default function AdminCatalogPage() {
  return (
    <AdminApp current="catalog">
      {/* The tab and the search live in the address: read in the browser. */}
      <Suspense fallback={<ListSkeleton />}>
        <CatalogAdmin />
      </Suspense>
    </AdminApp>
  );
}
