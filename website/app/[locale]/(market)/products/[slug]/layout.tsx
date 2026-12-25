import { existsOr404 } from "@/components/market/exists";

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  await existsOr404("products", (await params).slug);
  return children;
}
