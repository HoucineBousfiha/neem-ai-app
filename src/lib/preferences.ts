import { File, Paths } from "expo-file-system";

// Small synchronous key/value store for app preferences (language, appearance, dismissed hints).
// Read synchronously at startup so the first frame already uses the saved values.
type Preferences = {
  language?: string;
  appearance?: string;
  /** "Don't show this again" on the Scan tab's "Ready to scan" sheet. */
  skipPreScan?: boolean;
  /** The language the user last spoke in to the assistant (voice input), whatever the app's language. */
  voiceLanguage?: string;
  /** The first-launch hand on Welcome (language, demo) has been shown. */
  welcomeHintSeen?: boolean;
  /** The store's rating prompt has been asked for (once per install; review-prompt.ts). */
  reviewAsked?: boolean;
  /** "Remember me" on the email sign-in: the email, filled in next time (never the password). */
  rememberedEmail?: string;
  /** "Remember me" was off at the last email sign-in: the next launch signs out first (shared phones). */
  forgetSessionOnLaunch?: boolean;
  /** The language was picked on the first launch's welcome: later launches open on the marketplace. */
  started?: boolean;
  /** This install's random guest id: groups a guest's cart and orders (src/lib/guest-id.ts). */
  guestId?: string;
  /** The visitor closed the Neem Plus banner on Home: it stays hidden. */
  plusBannerHidden?: boolean;
  /** The city the marketplace delivers to (a cities.id): prices and shops follow it. */
  marketCity?: string;
  /**
   * The cart (src/lib/marketplace/cart.ts): its lines, the account they belong to (null for a guest's
   * cart) and whether a change hasn't reached that account's saved cart yet.
   */
  cart?: { lines: { offerVariantId: string; quantity: number }[]; owner: string | null; dirty: boolean };
  /** The last checkout's name, phone and address, to fill the form in next time. */
  checkoutContact?: { name: string; phone: string; address: string };
  /** A guest's orders: each one's private token (the order link), newest first. */
  guestOrders?: { number: string; token: string; placedAt: string }[];
  /** The signed-in account's favorite products (slugs), kept so the hearts show at once on launch. */
  favorites?: { owner: string; slugs: string[] };
  /** Products viewed on this device, newest first (slugs; src/lib/marketplace/recent.ts). */
  recentlyViewed?: string[];
  /** Explore: the searches this device sent last, newest first. */
  recentSearches?: string[];
  /** Explore: results as a grid of cards or a list of rows. */
  exploreView?: "grid" | "list";
};

// Created on first use, not at import: release builds also load this module on web/Node to export
// the API routes, where expo-file-system isn't available (readPreferences then returns {}).
let cachedFile: File | undefined;
const getFile = () => (cachedFile ??= new File(Paths.document, "preferences.json"));

export function readPreferences(): Preferences {
  try {
    const file = getFile();
    return file.exists ? (JSON.parse(file.textSync()) as Preferences) : {};
  } catch {
    return {};
  }
}

export function writePreferences(patch: Partial<Preferences>) {
  const next = { ...readPreferences(), ...patch };
  const file = getFile();
  if (!file.exists) file.create();
  file.write(JSON.stringify(next));
}
