
import { LocaleProvider } from "@/components/locale";
import { MotionProvider } from "@/components/motion";
import { arabic, inter, playfair } from "@/lib/fonts";
import { inputScript, introScript, themeScript } from "@/lib/head-scripts";
import { dirOf, type Locale } from "@/lib/i18n";

import "@/app/globals.css";

/** The <html> document every page shares, in its language and writing direction. */
export function RootDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const fonts = `${playfair.variable} ${inter.variable}${locale === "ar" ? ` ${arabic.variable}` : ""}`;
  return (
    // The theme script sets the `dark` class before React hydrates.
    <html data-scroll-behavior="smooth" lang={locale} dir={dirOf(locale)} className={fonts} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + introScript + inputScript }} />
        {/* Without JavaScript, nothing waits for an animation: show everything as is. */}
        <noscript>
          <style>{`.reveal,.hero-leaf,.hero-water{opacity:1!important;transform:none!important;filter:none!important}#intro{display:none!important}`}</style>
        </noscript>
      </head>
      <body className="min-h-dvh overflow-x-clip">
        <LocaleProvider locale={locale}>
          <MotionProvider>{children}</MotionProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
