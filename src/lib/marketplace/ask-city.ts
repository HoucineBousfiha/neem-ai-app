import { useAuth } from "@clerk/expo";
import { type Href, router, useFocusEffect } from "expo-router";
import { useCallback } from "react";

import { useAccount } from "@/lib/account";
import { readPreferences, writePreferences } from "@/lib/preferences";

import { useCityPicked } from "./city";

/**
 * Asks where the person is (src/app/your-city.tsx), over Home, until they or their account have said
 * it: once as a guest, and once more when they first sign in. Home is where it's asked, so it never
 * lands on what someone signed in to do.
 */
export function useAskCity(ready: boolean) {
  const { isLoaded, isSignedIn } = useAuth();
  const { state } = useAccount();
  const picked = useCityPicked();
  // Signed in, the account may already have its cities (from another phone, or the website).
  const known = isSignedIn ? state.status === "ready" && state.account.area === null : isLoaded;
  const who = isSignedIn ? "account" : "guest";
  const ask = ready && !picked && known;
  useFocusEffect(
    useCallback(() => {
      if (!ask) return;
      const { cityAsked } = readPreferences();
      if (cityAsked === who || cityAsked === "account") return;
      writePreferences({ cityAsked: who });
      router.push("/your-city" as Href);
    }, [ask, who]),
  );
}
