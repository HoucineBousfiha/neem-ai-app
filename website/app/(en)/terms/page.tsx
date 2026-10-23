import { LegalPage } from "@/components/legal/legal-page";
import { doc } from "@/content/legal/terms/en";
import { pageMetadata } from "@/lib/i18n/metadata";

export const metadata = pageMetadata("en", "/terms", { title: doc.metaTitle, description: doc.metaDescription });

export default function Page() {
  return <LegalPage locale="en" path="/terms" doc={doc} />;
}
