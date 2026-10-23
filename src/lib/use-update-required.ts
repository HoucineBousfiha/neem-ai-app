import * as Application from "expo-application";
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";

import { isOlderThan, type MinimumVersions } from "@/lib/app-version";

// On return to the foreground, ask again at most this often.
const RECHECK_MS = 10 * 60_000;

/**
 * True once the server says this store version is too old to keep working (`/api/app-version`).
 * Checked on launch and on return to the foreground; a failed check (offline) changes nothing.
 * Once true it stays true: only installing the update clears it.
 */
export function useUpdateRequired() {
  const [required, setRequired] = useState(false);

  useEffect(() => {
    const installed = Application.nativeApplicationVersion;
    if (!installed || (Platform.OS !== "ios" && Platform.OS !== "android")) return;
    const platform = Platform.OS;
    let lastCheck = 0;

    const check = async () => {
      lastCheck = Date.now();
      try {
        const response = await fetch("/api/app-version");
        if (!response.ok) return;
        const minimum = (await response.json()) as MinimumVersions;
        if (isOlderThan(installed, minimum[platform])) setRequired(true);
      } catch {
        // No answer: try again on the next return to the foreground.
      }
    };

    void check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && Date.now() - lastCheck > RECHECK_MS) void check();
    });
    return () => subscription.remove();
  }, []);

  return required;
}
