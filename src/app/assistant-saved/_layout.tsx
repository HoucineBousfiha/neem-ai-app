import { Stack } from "expo-router";

import { SCREEN_TRANSITIONS } from "@/theme/transitions";

/** Saved conversations with the Neem Assistant (Neem Plus): the list, then one conversation. */
export default function AssistantSavedLayout() {
  return <Stack screenOptions={{ headerShown: false, ...SCREEN_TRANSITIONS }} />;
}
