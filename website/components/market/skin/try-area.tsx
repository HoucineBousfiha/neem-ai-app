import { notFound, redirect } from "next/navigation";

import { readProduct } from "@/lib/data/marketplace";
import { localeHref, type Locale } from "@/lib/i18n";
import { currentArea } from "@/lib/market/city";

import { PAGE } from "../parts";
import { TryPage } from "./try-page";

/** `/try/<slug>`: where the QR code and the phone's button lead. A product that can't be simulated opens its own page. */
export async function TryArea({ locale, slug }: { locale: Locale; slug: string }) {
  const product = await readProduct(slug, await currentArea());
  if (!product) notFound();
  if (!product.simulatable || !product.tryCode) redirect(localeHref(locale, `/products/${product.slug}`));
  return (
    <div className={`${PAGE} pb-20 md:pb-0`}>
      <TryPage product={{ slug: product.slug, name: product.name, brand: product.brand.name, imagePath: product.images[0]?.path ?? null, icon: product.category.icon }} code={product.tryCode} />
    </div>
  );
}
