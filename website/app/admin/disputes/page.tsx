import type { Metadata } from "next";

import { AdminApp } from "@/components/admin/admin-app";
import { DisputesAdmin } from "@/components/admin/disputes";

export const metadata: Metadata = { title: "Disputes" };

export default function AdminDisputesPage() {
  return (
    <AdminApp current="disputes">
      <DisputesAdmin />
    </AdminApp>
  );
}
