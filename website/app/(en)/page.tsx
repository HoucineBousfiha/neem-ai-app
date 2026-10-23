import { HomePage } from "@/components/pages/home";
import { pageMetadata } from "@/lib/i18n/metadata";

export const metadata = pageMetadata("en", "/");

export default function Home() {
  return <HomePage />;
}
