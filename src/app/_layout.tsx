import "../../global.css";
import "@/i18n";

import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { PlayfairDisplay_500Medium, PlayfairDisplay_600SemiBold } from "@expo-google-fonts/playfair-display";
import * as Sentry from "@sentry/react-native";
import { isRunningInExpoGo } from "expo";
import { useFonts } from "expo-font";
import { Stack, useNavigationContainerRef } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";

import { authImages, prefetchImages, welcomeImages } from "@/lib/remote-images";

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
if (!publishableKey) throw new Error("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is not set");

void SplashScreen.preventAutoHideAsync();

// Start downloading the first screen's images while fonts load, behind the splash screen.
const welcomeImagesReady = prefetchImages(welcomeImages());

const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: !isRunningInExpoGo(),
});

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  environment: __DEV__ ? "development" : "production",
  // Off: users upload face photos, so don't attach IP addresses or other PII by default.
  sendDefaultPii: false,
  tracesSampleRate: __DEV__ ? 1.0 : 0.2,
  profilesSampleRate: 1.0, // relative to tracesSampleRate
  enableLogs: true,
  // Replay masks all text and images by default; keep it that way.
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: 0.1,
  integrations: [navigationIntegration, Sentry.mobileReplayIntegration()],
  enableNativeFramesTracking: !isRunningInExpoGo(),
});

function RootLayout() {
  const ref = useNavigationContainerRef();
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_500Medium,
    PlayfairDisplay_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  const [imagesReady, setImagesReady] = useState(false);
  const ready = (fontsLoaded || fontError != null) && imagesReady;

  useEffect(() => {
    void welcomeImagesReady.then(() => {
      setImagesReady(true);
      // The sign-in screen is next; have its images cached before the user taps Get Started.
      void prefetchImages(authImages(), 10_000);
    });
  }, []);

  useEffect(() => {
    if (ref) {
      navigationIntegration.registerNavigationContainer(ref);
    }
  }, [ref]);

  return (
    // tokenCache keeps the session in the keychain, so users stay signed in across launches.
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <RootStack assetsReady={ready} />
    </ClerkProvider>
  );
}

function RootStack({ assetsReady }: { assetsReady: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  // Keep the splash until Clerk has restored the session, so signed-in users never see the welcome screen flash.
  const ready = assetsReady && isLoaded;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        {/* Signing in or out swaps the available screens; Expo Router moves to the first allowed one. */}
        <Stack.Protected guard={isSignedIn}>
          <Stack.Screen name="home" />
        </Stack.Protected>
        <Stack.Protected guard={!isSignedIn}>
          <Stack.Screen name="index" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-in-email" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default Sentry.wrap(RootLayout);
