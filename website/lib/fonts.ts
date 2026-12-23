import { IBM_Plex_Sans_Arabic, Inter, Playfair_Display } from "next/font/google";

// The site's faces, shared by the public pages (RootDocument) and the admin area.
export const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
});

export const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
});

// Arabic letters on /ar pages (Playfair and Inter have none); Latin words there keep Inter and Playfair.
export const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  preload: false,
});
