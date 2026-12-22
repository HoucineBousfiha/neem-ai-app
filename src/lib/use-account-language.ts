import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { useState } from "react";

import { changesDirection, currentLanguage, type Language, setLanguage } from "@/i18n";
import { useApi } from "@/lib/api";

/**
 * The app's language: switches the app and, when signed in, saves it on the account, since AI text
 * (skin profile, analysis, summaries) is written in that language. A guest's choice stays on the
 * device and reaches the account at sign-in (the account sync sends the app's language).
 */
export function useAccountLanguage() {
  const api = useApi();
  const { isSignedIn } = useAuth();
  const [busy, setBusy] = useState(false);
  // Held in state: a bare currentLanguage() read is memoized by the React Compiler and would keep
  // showing the old language. Updated on tap, so the selection moves at once.
  const [language, setSelectedLanguage] = useState(currentLanguage);

  const change = async (next: Language) => {
    if (next === language || busy) return;
    const previous = language;
    setSelectedLanguage(next);
    setBusy(true);
    // Update the account first, since switching to or from Arabic restarts the app.
    if (isSignedIn) {
      await api("/api/me", { method: "POST", json: { locale: next } }).catch((err) =>
        console.warn("Saving the language failed:", err),
      );
    }
    // A direction change restarts the app, which reopens the current route: return to the main
    // screen first so it restarts there.
    if (changesDirection(next) && router.canDismiss()) router.dismissAll();
    try {
      await setLanguage(next);
    } catch (err) {
      console.error("Changing the language failed:", err);
      setSelectedLanguage(previous);
    }
    setBusy(false);
  };

  return { language, busy, change };
}
