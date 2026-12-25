import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";

import { AdminApp } from "@/components/admin/admin-app";
import { inter, playfair } from "@/lib/fonts";
import { themeScript } from "@/lib/head-scripts";

import "@/app/globals.css";

export const metadata: Metadata = {
  title: { default: "Neem admin", template: "%s · Neem admin" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F2E8" },
    { media: "(prefers-color-scheme: dark)", color: "#0B110E" },
  ],
};

/**
 * The Neem admin area (PLAN.md 7.2): English only, for the team. Its own document, outside the
 * localized site. Clerk runs in the browser (no proxy: it is experimental on OpenNext); the Expo
 * API decides who is an admin on every call.
 */
export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html data-scroll-behavior="smooth" lang="en" dir="ltr" className={`${playfair.variable} ${inter.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh bg-canvas text-foreground">
        <ClerkProvider
          appearance={{
            // The site's tokens, so Clerk's card follows Light and Dark with the rest of the page.
            variables: {
              colorPrimary: "var(--brand)",
              colorPrimaryForeground: "var(--on-brand)",
              colorBackground: "var(--surface)",
              colorForeground: "var(--heading)",
              colorMutedForeground: "var(--foreground-muted)",
              colorInput: "var(--surface-muted)",
              colorInputForeground: "var(--foreground)",
              colorNeutral: "var(--foreground)",
              borderRadius: "14px",
              fontFamily: "var(--font-inter), Inter, ui-sans-serif, system-ui, sans-serif",
            },
            // Admins sign in with an existing Neem account: no sign-up from here.
            // The logo already stands above the card.
            options: { logoImageUrl: "/icon.svg" },
            elements: { footerAction: { display: "none" }, logoBox: { display: "none" } },
          }}>
          {/* The frame lives here, so moving between sections only changes what is inside it. */}
          <AdminApp>{children}</AdminApp>
        </ClerkProvider>
      </body>
    </html>
  );
}
