import type { Metadata } from "next";

import { Overview } from "@/components/admin/overview";

// The section page itself: the layout's title template only reaches pages in subfolders.
export const metadata: Metadata = { title: { absolute: "Overview · Neem admin" } };

export default function AdminHome() {
  return <Overview />;
}
