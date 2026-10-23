import { LegalPage } from "@/components/legal/legal-page";
import { doc } from "@/content/legal/support/en";
import { pageMetadata } from "@/lib/i18n/metadata";

export const metadata = pageMetadata("en", "/support", { title: doc.metaTitle, description: doc.metaDescription });

export default function Page() {
  return <LegalPage locale="en" path="/support" doc={doc} effectiveDate={false} />;
}
