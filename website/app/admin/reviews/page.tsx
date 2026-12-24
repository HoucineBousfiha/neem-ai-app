import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminApp } from "@/components/admin/admin-app";
import { ReviewsAdmin } from "@/components/admin/reviews";
import { ListSkeleton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Reviews" };

export default function AdminReviewsPage() {
  return (
    <AdminApp current="reviews">
      {/* The tab and filters live in the address: read in the browser. */}
      <Suspense fallback={<ListSkeleton />}>
        <ReviewsAdmin />
      </Suspense>
    </AdminApp>
  );
}
