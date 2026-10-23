import { IBM_Plex_Sans_Arabic, Inter, Playfair_Display } from "next/font/google";

import { LocaleProvider } from "@/components/locale";
import { MotionProvider } from "@/components/motion";
import { introScript, themeScript } from "@/lib/head-scripts";
import { dirOf, type Locale } from "@/lib/i18n";

import "@/app/globals.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
});

// Arabic letters on /ar pages (Playfair and Inter have none); Latin words there keep Inter and Playfair.
const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  preload: false,
});

/** The <html> document every page shares, in its language and writing direction. */
export function RootDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const fonts = `${playfair.variable} ${inter.variable}${locale === "ar" ? ` ${arabic.variable}` : ""}`;
  return (
    // The theme script sets the `dark` class before React hydrates.
    <html lang={locale} dir={dirOf(locale)} className={fonts} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + introScript }} />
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
