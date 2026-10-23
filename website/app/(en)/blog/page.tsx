import { blogMetadata, BlogIndexPage } from "@/components/pages/blog-index";

export const metadata = blogMetadata("en");

export default function Page() {
  return <BlogIndexPage locale="en" />;
}
