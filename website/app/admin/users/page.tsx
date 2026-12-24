import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminApp } from "@/components/admin/admin-app";
import { ListSkeleton } from "@/components/admin/ui";
import { UsersAdmin } from "@/components/admin/users";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage() {
  return (
    <AdminApp current="users">
      {/* The tab and the search live in the address: read in the browser. */}
      <Suspense fallback={<ListSkeleton />}>
        <UsersAdmin />
      </Suspense>
    </AdminApp>
  );
}
