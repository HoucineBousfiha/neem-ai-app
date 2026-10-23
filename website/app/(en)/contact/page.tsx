import { ContactPage } from "@/components/pages/contact";
import { getDict } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";

const t = getDict("en").contact;

export const metadata = pageMetadata("en", "/contact", { title: t.metaTitle, description: t.metaDescription });

export default function Page() {
  return <ContactPage locale="en" />;
}
