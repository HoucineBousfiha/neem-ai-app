import { RootDocument } from "@/components/root-document";
import { rootMetadata } from "@/lib/i18n/metadata";

export { viewport } from "@/lib/i18n/metadata";

export const metadata = rootMetadata("en");

/** English pages, at the site's root (/, /blog, /privacy…). */
export default function EnglishLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <RootDocument locale="en">{children}</RootDocument>;
}
