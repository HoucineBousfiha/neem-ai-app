import { AboutPage } from "@/components/pages/about";
import { getDict } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";

const t = getDict("en").about;

export const metadata = pageMetadata("en", "/about", { title: t.metaTitle, description: t.metaDescription });

export default function Page() {
  return <AboutPage locale="en" />;
}
