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
import { Dimensions, View } from "react-native";

import { AlertHost } from "@/components/alerts/alert-host";
import { CartFlightLayer } from "@/components/market/cart-flight-layer";
import { SearchHost } from "@/components/market/search-overlay";
import { AnimatedSplash } from "@/components/splash/animated-splash";
import { CrashScreen, UpdateRequiredScreen } from "@/components/states/blocking-screens";
import { AccountProvider, useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { AppUpdates, noteTouch } from "@/lib/app-updates";
import { useUpdateRequired } from "@/lib/use-update-required";
import { preloadFaceModels } from "@/lib/face-models";
import { unregisterDevice, useReminderNotifications } from "@/lib/notifications/push";
import { useThemeColors } from "@/theme/colors";
import { useLiveConnection } from "@/lib/live";
import { useCartPricing, useCartSync } from "@/lib/marketplace/cart";
import { recordTouch } from "@/lib/marketplace/cart-flight";
import { useFavoritesSync } from "@/lib/marketplace/favorites";
import { readPreferences } from "@/lib/preferences";
import { useCitySync } from "@/lib/marketplace/city";
import { usePendingAccountAction } from "@/lib/require-account";
import { markStarted, useStarted } from "@/lib/started";
import { useNotificationTaps } from "@/lib/notifications/simulation-ready";
import { PurchasesProvider, usePlus } from "@/lib/purchases";
import { authImages, prefetchImages, welcomeImages } from "@/lib/remote-images";
import { useWidgetLinks } from "@/lib/widgets/intents";
import { useWidgetSync } from "@/lib/widgets/sync";
import { SCREEN_TRANSITIONS, STEP_FLOW } from "@/theme/transitions";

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

// On launch, keep the splash for at most this long while a signed-in user's account loads, so the
// marketplace opens with their name and badges in place rather than filling in a moment later.
const ACCOUNT_SPLASH_WAIT_MS = 2500;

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
  // Once shown, the navigator stays mounted: a later account load (after sign-in) never hides the marketplace.
  const ready = shown || (assetsReady && isLoaded && !forgetting && (account.status !== "loading" || splashWaitOver));
  if (ready && !shown) setShown(true);

  // The first launch's welcome (language, then Start exploring) shows once; then the marketplace
  // opens on every launch, signed in or not (PLAN.md 7.2). Signing in counts as having started.
  const started = useStarted();
  useEffect(() => {
    if (isSignedIn) markStarted();
  }, [isSignedIn]);

  const colors = useThemeColors();
  const accountReady = account.status === "ready";
  // The screens that need an account open once it is ready. The marketplace never waits for it.
  const appOpen = !!isSignedIn && accountReady;
  // An action that sent a guest to sign in (Simulate, Neem Plus) goes on once the account is ready.
  usePendingAccountAction();
  // One city for the account, here and on the website.
  useCitySync();
  // The cart joins the account once it's ready, and is saved to it as it changes.
  // What changes on the website, in shops and at Neem shows here as it happens (PLAN.md 7.10).
  useLiveConnection();
  useCartPricing();
  useCartSync(isSignedIn && accountReady && userId ? userId : null, isLoaded && !isSignedIn);
  // The account's favorites, read once it's ready; forgotten (with the recently viewed) at sign-out.
  useFavoritesSync(isSignedIn && accountReady && userId ? userId : null, isLoaded && !isSignedIn);
  // Routine reminders (Firebase Cloud Messaging) for the signed-in account.
  useReminderNotifications(api, !!isSignedIn && accountReady && !forgetting);
  // Accounts whose email earned the free credit simulate through the free simulation's guided flow
  // (opened from Simulate) until the credit is used.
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
          {/* Where each touch begins: an added product flies to the cart from there. */}
          <View
            style={{ flex: 1 }}
            onTouchStart={(e) => {
              noteTouch();
              recordTouch({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
            }}
          >
            <Stack screenOptions={{ headerShown: false, ...SCREEN_TRANSITIONS }}>
              {/* The first launch's welcome, until the visitor starts exploring (or signs in). */}
              <Stack.Protected guard={!isSignedIn && !started}>
                <Stack.Screen name="index" />
              </Stack.Protected>
              {/* The marketplace tabs: open to everyone, and kept mounted across sign-in and sign-out,
                  so a visitor's place (tab, scroll, cart) survives signing in. */}
              <Stack.Protected guard={started || !!isSignedIn}>
                <Stack.Screen name="(main)" options={{ animation: "fade" }} />
                {/* A product page, from any card (open to guests too). */}
                <Stack.Screen name="product/[slug]" />
                <Stack.Screen name="shop/[slug]" />
                <Stack.Screen name="cart" />
                <Stack.Screen name="checkout" />
                {/* Placed: nothing to swipe back to. */}
                <Stack.Screen name="favorites" />
                {/* From Profile's gear: language, look, city, help. Guests have it too. */}
                <Stack.Screen name="settings" />
                {/* From Settings, and from whatever can be reported (PLAN.md 7.11). Guests too. */}
                <Stack.Screen name="report-problem" />
                <Stack.Screen name="browsing-history" />
                <Stack.Screen name="orders/index" />
                <Stack.Screen name="orders/[ref]" />
                {/* Reviewing an order: a native sheet over the order. */}
                <Stack.Screen
                  name="orders/review"
                  options={{
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.9, 1],
                    sheetGrabberVisible: true,
                    sheetCornerRadius: 28,
                    sheetExpandsWhenScrolledToEdge: true,
                  }}
                />
                {/* Asking for a return: a native sheet over the order. */}
                <Stack.Screen
                  name="orders/return"
                  options={{
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.9, 1],
                    sheetGrabberVisible: true,
                    sheetCornerRadius: 28,
                    sheetExpandsWhenScrolledToEdge: true,
                  }}
                />
                <Stack.Screen name="reviews/[slug]" />
                <Stack.Screen name="order-placed" options={{ gestureEnabled: false, animation: "fade" }} />
                {/* Add from a card: sizes and quantity, a native sheet as tall as what it holds. */}
                <Stack.Screen
                  name="quick-add"
                  options={{ presentation: "formSheet", sheetAllowedDetents: "fitToContents", sheetGrabberVisible: true, sheetCornerRadius: 28, contentStyle: { backgroundColor: colors.marketCard } }}
                />
                {/* From a chat: one of the shop's products, and what a buyer is looking for. */}
                <Stack.Screen
                  name="chat-product"
                  options={{ presentation: "formSheet", sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true, sheetCornerRadius: 28, sheetExpandsWhenScrolledToEdge: true }}
                />
                <Stack.Screen
                  name="chat-wish"
                  options={{ presentation: "formSheet", sheetAllowedDetents: "fitToContents", sheetGrabberVisible: true, sheetCornerRadius: 28, contentStyle: { backgroundColor: colors.marketCard } }}
                />
                {/* Explore's filters: a native sheet, like the city picker. */}
                <Stack.Screen
                  name="explore-filters"
                  options={{
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.85, 1],
                    sheetGrabberVisible: true,
                    sheetCornerRadius: 28,
                    sheetExpandsWhenScrolledToEdge: true,
                  }}
                />
                {/* Home's city chip: a native sheet (grabber, swipe down to close). */}
                <Stack.Screen
                  name="city"
                  options={{
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.75, 1],
                    sheetGrabberVisible: true,
                    sheetCornerRadius: 28,
                    sheetExpandsWhenScrolledToEdge: true,
                  }}
                />
              </Stack.Protected>
              {/* The free simulation's guided flow, opened from Simulate while the free credit lasts. It
                  goes one way (no swipe back); using the credit closes it, back to where it was opened. */}
              <Stack.Protected guard={appOpen && freeSimulation}>
                <Stack.Screen name="free-simulation" options={{ gestureEnabled: false }} />
              </Stack.Protected>
              {/* Declared after the main screens, so a guard change never lands on them first. */}
              <Stack.Protected guard={appOpen}>
                {/* From Profile and Simulate: saved simulations; from Home, Simulate and Profile: the assistant. */}
                <Stack.Screen name="history" />
                <Stack.Screen name="assistant" />
                {/* From Profile: the routine schedule (Home before the marketplace). */}
                <Stack.Screen name="routine" />
                {/* Pages pushed over the main screens from the side menu and the avatar. */}
                <Stack.Screen name="face-model" />
                {/* The Scan tab's camera: slides up full screen, the paywall can open on top of it. */}
                <Stack.Screen name="scan-product" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
                {/* Neem Plus paywall: slides up over the app, its steps slide sideways inside. */}
                <Stack.Screen name="paywall" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
                <Stack.Screen name="profile" />
                {/* From Profile, a shop, a product or an order: chats with shops (PLAN.md 7.12). */}
                <Stack.Screen name="messages/index" />
                <Stack.Screen name="messages/[shop]" />
                {/* From the menu: the notification inbox (reminders, simulation results). */}
                <Stack.Screen name="notifications" />
                {/* From the assistant's "⋯" menu: saved conversations with the Neem Assistant. */}
                <Stack.Screen name="assistant-saved" />
                {/* From the profile: photo and name. From the menu or the profile: what Neem keeps and the user's choices. */}
                <Stack.Screen name="edit-profile" />
                {/* From Edit profile, for email accounts: change the password (or set a new one with an email code). */}
                <Stack.Screen name="change-password" />
                <Stack.Screen name="privacy-center" />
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
                {/* From Profile and Home's footer: open a shop, then follow and edit it (PLAN.md 7.2). */}
                <Stack.Screen name="my-shop/index" />
                <Stack.Screen name="my-shop/edit" options={STEP_FLOW} />
                <Stack.Screen name="my-shop/verify" options={STEP_FLOW} />
                <Stack.Screen name="my-shop/team" />
                {/* An invitation to a shop's team, from the link the owner shared. */}
                <Stack.Screen name="join/[token]" />
                <Stack.Screen name="my-shop/products/index" />
                <Stack.Screen name="my-shop/products/add" options={STEP_FLOW} />
                <Stack.Screen name="my-shop/products/new" options={STEP_FLOW} />
                <Stack.Screen name="my-shop/products/[slug]" options={STEP_FLOW} />
                <Stack.Screen name="my-shop/products/correct" options={STEP_FLOW} />
                <Stack.Screen name="my-shop/promotions/index" />
                <Stack.Screen name="my-shop/promotions/new" options={STEP_FLOW} />
                <Stack.Screen name="my-shop/messages/index" />
                <Stack.Screen name="my-shop/messages/[id]" />
                <Stack.Screen name="my-shop/orders/index" />
                <Stack.Screen name="my-shop/orders/[number]" />
                {/* Refusing a return: a native sheet over the order. */}
                <Stack.Screen
                  name="my-shop/orders/refuse-return"
                  options={{
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.6, 1],
                    sheetGrabberVisible: true,
                    sheetCornerRadius: 28,
                    sheetExpandsWhenScrolledToEdge: true,
                  }}
                />
                {/* Turning an order down: a native sheet over the order. */}
                <Stack.Screen
                  name="my-shop/orders/decline"
                  options={{
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.9, 1],
                    sheetGrabberVisible: true,
                    sheetCornerRadius: 28,
                    sheetExpandsWhenScrolledToEdge: true,
                  }}
                />
              </Stack.Protected>
              {/* Sign-in, opened from the welcome, the Profile tab or an action that needs an account. Once
                  signed in these close, back to where the visitor was. */}
              <Stack.Protected guard={!isSignedIn}>
                <Stack.Screen name="sign-in" />
                <Stack.Screen name="sign-in-email" />
                <Stack.Screen name="sign-up-email" />
                <Stack.Screen name="forgot-password" />
              </Stack.Protected>
              {/* The animated "How Neem works" tour: from Welcome and the Profile tab. */}
              <Stack.Screen name="demo" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
            </Stack>
          </View>
          {/* The search page, over the tabs and every pushed page. */}
          <SearchHost />
          <CartFlightLayer />
          {/* In-app alerts (src/lib/alerts.ts), over every screen. */}
          <AlertHost />
          {/* Updates sent over the air: downloaded on return to the app, used at a calm moment. */}
          <AppUpdates />
        </>
      )}
    </AnimatedSplash>
  );
}

export default Sentry.wrap(RootLayout);
