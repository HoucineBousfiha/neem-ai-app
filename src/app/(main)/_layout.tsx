import { useAuth } from "@clerk/expo";
import { Stack } from "expo-router";

import { useInboxRefresh } from "@/lib/notifications/inbox";

/**
 * The marketplace tabs, open to everyone (guests browse too; PLAN.md 7.2). The side menu they used
 * to sit in became the Profile tab.
 */
export default function MainLayout() {
  const { isSignedIn } = useAuth();
  return (
    <>
      {/* The notification inbox's unread count, fresh while the app runs (Home's bell reads it). */}
      {isSignedIn && <InboxRefresh />}
      <Stack screenOptions={{ headerShown: false }}>
        {/* Home opens first in every language: native tabs open the first of their list otherwise,
            which is Profile in Arabic, where the tabs are listed in reverse. */}
        <Stack.Screen name="(tabs)" initialParams={{ screen: "home" }} />
      </Stack>
    </>
  );
}

function InboxRefresh() {
  useInboxRefresh();
  return null;
}
