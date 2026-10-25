import "../../global.css";
import "@/i18n";
import "@/theme/appearance";

import { ClerkProvider, useAuth, useClerk } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from "@expo-google-fonts/inter";
import {
  PlayfairDisplay_500Medium,
  PlayfairDisplay_500Medium_Italic,
  PlayfairDisplay_600SemiBold,
} from "@expo-google-fonts/playfair-display";
import * as Sentry from "@sentry/react-native";
import { isRunningInExpoGo } from "expo";
import { useFonts } from "expo-font";
import { Stack, useNavigationContainerRef } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Dimensions } from "react-native";

import { AnimatedSplash } from "@/components/splash/animated-splash";
import { CrashScreen, UpdateRequiredScreen } from "@/components/states/blocking-screens";
import { AccountProvider, useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { useUpdateRequired } from "@/lib/use-update-required";
import { preloadFaceModels } from "@/lib/face-models";
import { unregisterDevice, useReminderNotifications } from "@/lib/notifications/push";
import { readPreferences } from "@/lib/preferences";
import { useNotificationTaps } from "@/lib/notifications/simulation-ready";
import { PurchasesProvider, usePlus } from "@/lib/purchases";
import { authImages, prefetchImages, welcomeImages } from "@/lib/remote-images";
import { useWidgetLinks } from "@/lib/widgets/intents";
import { useWidgetSync } from "@/lib/widgets/sync";
import { SCREEN_TRANSITIONS } from "@/theme/transitions";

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
  // Only our own API routes get trace headers (sentry-trace, baggage), not Clerk, ImageKit or other hosts.
  tracePropagationTargets: [/^(https?:\/\/[^/]+)?\/api\//],
  profilesSampleRate: 1.0, // relative to tracesSampleRate
  // Sentry Logs: console.warn/error are forwarded automatically; use Sentry.logger for structured logs.
  enableLogs: true,
  // In release builds, only send info and above (Sentry.logger.debug/trace stay local).
  beforeSendLog: (log) => (__DEV__ || (log.level !== "debug" && log.level !== "trace") ? log : null),
  // Session Replay: 10% of production sessions, plus every session that hits an error. Not every
  // dev session: recording the screen all the time slows the debug build down noticeably.
  replaysSessionSampleRate: __DEV__ ? 0 : 0.1,
  replaysOnErrorSampleRate: 1.0,
  integrations: [
    navigationIntegration,
    // Users upload face photos: keep all text, images and vectors masked in replays.
    Sentry.mobileReplayIntegration({ maskAllText: true, maskAllImages: true, maskAllVectors: true }),
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
  enableNativeFramesTracking: !isRunningInExpoGo(),
});

function RootLayout() {
  const ref = useNavigationContainerRef();
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_500Medium,
    PlayfairDisplay_500Medium_Italic,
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
    // A render crash anywhere below (providers included) is sent to Sentry and shows the crash
    // screen instead of a blank app.
    <Sentry.ErrorBoundary fallback={<CrashScreen />}>
      {/* tokenCache keeps the session in the keychain, so users stay signed in across launches. */}
      <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
        <AccountProvider>
          {/* RevenueCat, identified as the Clerk user: Neem Plus purchases and status. */}
          <PurchasesProvider>
            <RootStack assetsReady={ready} />
          </PurchasesProvider>
        </AccountProvider>
      </ClerkProvider>
    </Sentry.ErrorBoundary>
  );
}

// On launch, keep the splash for at most this long while a signed-in user's account loads,
// so returning users go straight to their screen without a flash of the loading screen.
const ACCOUNT_SPLASH_WAIT_MS = 2500;
// Right after signing in, the welcome (account-loading) screen opens at once and stays at least this
// long, so a fast account load reads as a calm hand-off rather than a flash between two fades.
const MIN_WELCOME_MS = 1100;

function RootStack({ assetsReady }: { assetsReady: boolean }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { state: account } = useAccount();
  const api = useApi();
  const { signOut } = useClerk();
  const [splashWaitOver, setSplashWaitOver] = useState(false);
  // "Remember me" was off at the last email sign-in: this launch signs out first, behind the splash,
  // after this phone stops getting the account's reminders (src/lib/remember-me.ts).
  const [forgetAtLaunch] = useState(() => readPreferences().forgetSessionOnLaunch === true);
  const [forgotten, setForgotten] = useState(false);
  const forgetting = forgetAtLaunch && !forgotten && (!isLoaded || !!isSignedIn);
  useEffect(() => {
    if (!forgetting || !isLoaded) return;
    void (async () => {
      await unregisterDevice(api).catch(() => {});
      await signOut().catch((err) => console.error("Sign-out at launch failed:", err));
      setForgotten(true);
    })();
  }, [forgetting, isLoaded, api, signOut]);
  const [shown, setShown] = useState(false);
  // The server no longer supports this store version: only the update screen, signed in or not.
  const updateRequired = useUpdateRequired();

  // Tag errors and logs with the Clerk user ID only (no email or name; see sendDefaultPii).
  useEffect(() => {
    Sentry.setUser(userId ? { id: userId } : null);
  }, [userId]);

  // The face models (list and tiles) download while the account loads, so the free simulation's
  // first screen shows its faces at once.
  useEffect(() => {
    if (isSignedIn) void preloadFaceModels(api, Dimensions.get("window").width);
  }, [isSignedIn, api]);

  useEffect(() => {
    const timer = setTimeout(() => setSplashWaitOver(true), ACCOUNT_SPLASH_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  // Keep the splash until Clerk has restored the session, so signed-in users never see the welcome screen flash.
  // Once shown, the navigator stays mounted: later account loads use the account-loading screen.
  const ready = shown || (assetsReady && isLoaded && !forgetting && (account.status !== "loading" || splashWaitOver));
  if (ready && !shown) setShown(true);

  // Signed in while the app was open (not a session restored at launch). Derived during render, so
  // the guards below never see a signed-in render without it.
  const [prevSignedIn, setPrevSignedIn] = useState(isSignedIn);
  const [justSignedIn, setJustSignedIn] = useState(false);
  const [welcomeOver, setWelcomeOver] = useState(false);
  if (isLoaded && isSignedIn !== prevSignedIn) {
    setPrevSignedIn(isSignedIn);
    setJustSignedIn(!!isSignedIn && prevSignedIn === false);
    setWelcomeOver(false);
  }
  useEffect(() => {
    if (!justSignedIn) return;
    const timer = setTimeout(() => setWelcomeOver(true), MIN_WELCOME_MS);
    return () => clearTimeout(timer);
  }, [justSignedIn]);
  const welcoming = !!isSignedIn && justSignedIn && !welcomeOver;

  const accountReady = account.status === "ready";
  // The app's screens open once the account is ready and the welcome has had its moment.
  const appOpen = !!isSignedIn && accountReady && !welcoming;
  // Routine reminders (Firebase Cloud Messaging) for the signed-in account.
  useReminderNotifications(api, !!isSignedIn && accountReady && !forgetting);
  // New accounts whose email earned the free credit start with the free simulation, and stay in
  // it until the credit is used. Everyone else lands on Home.
  const freeSimulation = accountReady && account.account.freeSimulation;
  // A notification tap opens what it's about: the ready simulation, or Home for a routine reminder.
  useNotificationTaps(!!isSignedIn && accountReady && ready, freeSimulation);
  // Home screen and lock screen widgets: kept in step with the account (cleared on sign-out), and
  // their taps opened once the app's screens are (after sign-in when it was needed).
  const plus = usePlus();
  useWidgetSync(!!isSignedIn && accountReady);
  useWidgetLinks(appOpen && ready, freeSimulation, plus);

  // The launch animation hides the native splash and covers the app until both are done.
  return (
    <AnimatedSplash ready={ready}>
      {ready && updateRequired && <UpdateRequiredScreen />}
      {ready && !updateRequired && (
        <>
          <StatusBar style="auto" />
          <Stack screenOptions={{ headerShown: false, ...SCREEN_TRANSITIONS }}>
            {/* Exactly one signed-in group is open at a time; Expo Router moves to it when the guards change. */}
            <Stack.Protected guard={!!isSignedIn && !appOpen}>
              <Stack.Screen name="account-loading" options={{ animation: "fade" }} />
            </Stack.Protected>
            <Stack.Protected guard={appOpen && freeSimulation}>
              <Stack.Screen name="free-simulation" options={{ animation: "fade" }} />
            </Stack.Protected>
            <Stack.Protected guard={appOpen && !freeSimulation}>
              <Stack.Screen name="(main)" options={{ animation: "fade" }} />
            </Stack.Protected>
            {/* Declared after the main screens, so a guard change never lands on them first. */}
            <Stack.Protected guard={appOpen}>
              {/* Pages pushed over the main screens from the side menu and the avatar. */}
              <Stack.Screen name="face-model" />
              {/* The Scan tab's camera: slides up full screen, the paywall can open on top of it. */}
              <Stack.Screen name="scan-product" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
              {/* Neem Plus paywall: slides up over the app, its steps slide sideways inside. */}
              <Stack.Screen name="paywall" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
              <Stack.Screen name="profile" />
              {/* From the menu: the notification inbox (reminders, simulation results). */}
              <Stack.Screen name="notifications" />
              {/* From the assistant's "⋯" menu: saved conversations with the Neem Assistant. */}
              <Stack.Screen name="assistant-saved" />
              {/* From the profile: photo and name. From the menu or the profile: what Neem keeps and the user's choices. */}
              <Stack.Screen name="edit-profile" />
              {/* From Edit profile, for email accounts: change the password (or set a new one with an email code). */}
              <Stack.Screen name="change-password" />
              <Stack.Screen name="privacy-center" />
              {/* From the menu: a problem report sent to Sentry as user feedback. */}
              <Stack.Screen name="report-problem" />
              {/* From the menu or History: the Skincare Report, a bottom sheet over the screen it opened from
                  (the screen draws its own backdrop and slide, like the app's other sheets). */}
              <Stack.Screen
                name="skincare-report"
                options={{ presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" } }}
              />
              {/* Simulations after the free one (from the Scan tab), and saved ones reopened from History. */}
              <Stack.Screen name="simulate" />
              {/* Set up a routine later, or edit one, from My Schedule. */}
              <Stack.Screen name="routine-setup" />
            </Stack.Protected>
            <Stack.Protected guard={!isSignedIn}>
              <Stack.Screen name="index" />
              <Stack.Screen name="sign-in" />
              <Stack.Screen name="sign-in-email" />
              <Stack.Screen name="sign-up-email" />
              <Stack.Screen name="forgot-password" />
            </Stack.Protected>
            {/* The animated "How Neem works" tour: from Welcome (signed out) and the profile (signed in). */}
            <Stack.Screen name="demo" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
          </Stack>
        </>
      )}
    </AnimatedSplash>
  );
}

export default Sentry.wrap(RootLayout);
