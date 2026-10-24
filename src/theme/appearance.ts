import { colorScheme } from "nativewind";
import { useState } from "react";
import { Platform } from "react-native";

import { readPreferences, writePreferences } from "@/lib/preferences";

export const APPEARANCES = ["light", "dark", "system"] as const;
export type AppearanceSetting = (typeof APPEARANCES)[number];

function isAppearance(value: unknown): value is AppearanceSetting {
  return APPEARANCES.includes(value as AppearanceSetting);
}

export function savedAppearance(): AppearanceSetting {
  const saved = readPreferences().appearance;
  return isAppearance(saved) ? saved : "system";
}

// Applied on import, before the first frame. colorScheme.set also overrides the native
// appearance (keyboard, status bar, alerts); "system" follows the device again. Not on web:
// exporting the API routes loads this module in Node, where NativeWind refuses it.
if (Platform.OS !== "web") colorScheme.set(savedAppearance());

export function setAppearance(appearance: AppearanceSetting) {
  writePreferences({ appearance });
  colorScheme.set(appearance);
}

/** The saved choice (not the resolved light/dark), with a setter that applies and persists it. */
export function useAppearanceSetting() {
  const [appearance, setState] = useState(savedAppearance);
  const update = (next: AppearanceSetting) => {
    setState(next);
    setAppearance(next);
  };
  return [appearance, update] as const;
}
