import type { Metadata } from "next";
import { Suspense } from "react";

import { UsersAdmin } from "@/components/admin/users";

export const metadata: Metadata = { title: "Users" };

export default function Page() {
  // The tab, the search and the open row live in the address: read in the browser.
  return (
    <Suspense>
      <UsersAdmin />
    </Suspense>
  );
}
