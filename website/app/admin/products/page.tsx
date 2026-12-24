import type { Metadata } from "next";

import { AdminApp } from "@/components/admin/admin-app";
import { ProductsAdmin } from "@/components/admin/products";

export const metadata: Metadata = { title: "New products" };

export default function AdminProductsPage() {
  return (
    <AdminApp current="products">
      <ProductsAdmin />
    </AdminApp>
  );
}
