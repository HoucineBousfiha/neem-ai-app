import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";

import { MotionProvider } from "@/components/motion";
import { introScript, themeScript } from "@/lib/head-scripts";
import { site } from "@/lib/site";

import "./globals.css";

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

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Neem — Real results. Previewed with AI.",
    template: "%s · Neem",
  },
  description:
    "See how a skincare product could work for your skin before you start. Neem simulates your skin journey from Day 0 to Day 90 on a realistic AI face — no selfie needed.",
  applicationName: "Neem",
  openGraph: {
    type: "website",
    siteName: "Neem",
    title: "Neem — Real results. Previewed with AI.",
    description: "See how a skincare product could work for your skin, before you start.",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F2E8" },
    { media: "(prefers-color-scheme: dark)", color: "#0B110E" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The theme script sets the `dark` class before React hydrates.
    <html lang="en" dir="ltr" className={`${playfair.variable} ${inter.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + introScript }} />
        {/* Without JavaScript, nothing waits for an animation: show everything as is. */}
        <noscript>
          <style>{`.reveal,.hero-leaf,.hero-water{opacity:1!important;transform:none!important;filter:none!important}#intro{display:none!important}`}</style>
        </noscript>
      </head>
      <body className="min-h-dvh overflow-x-clip">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
