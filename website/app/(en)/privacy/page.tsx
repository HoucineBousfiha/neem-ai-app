import { LegalPage } from "@/components/legal/legal-page";
import { doc } from "@/content/legal/privacy/en";
import { pageMetadata } from "@/lib/i18n/metadata";

export const metadata = pageMetadata("en", "/privacy", { title: doc.metaTitle, description: doc.metaDescription });

export default function Page() {
  return <LegalPage locale="en" path="/privacy" doc={doc} />;
}
