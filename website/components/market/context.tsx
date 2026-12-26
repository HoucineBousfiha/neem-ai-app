"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";

import type { AuthStrings } from "@/lib/auth-strings";
import type { Category, City } from "@/lib/data/marketplace";
import { type Locale, localeHref } from "@/lib/i18n";
import { useAccountCity } from "@/lib/market/account-city";
import { useCartSync } from "@/lib/market/cart-store";
import { useFavorites } from "@/lib/market/favorites-store";
import { forgetHistory } from "@/lib/market/history-store";
import { setOwner } from "@/lib/market/resource";
import { readStored, writeStored } from "@/lib/market/storage";
import { keepCity } from "@/lib/market/city-cookie";
import type { MarketPageStrings } from "@/lib/market/strings";
import { translators } from "@/lib/market/t";

import { CityDialog } from "./city-dialog";
import { LiveAccount } from "./live";
import { type QuickAddProduct, QuickAdd } from "./quick-add";
import { type Notice, Notices } from "./notices";
import { ReportDialog, type ReportTarget } from "./report";
import { SignInDialog, type SignInReason } from "./sign-in-dialog";

type Value = ReturnType<typeof translators> & {
  locale: Locale;
  href: (path: string) => string;
  city: string;
  cityName: string;
  cities: City[];
  categories: Category[];
  concerns: { id: string; name: string }[];
  setCity: (id: string) => void;
  chooseCity: () => void;
  quickAdd: (product: QuickAddProduct) => void;
  /** Opens the report form about what the person sees, or about Neem itself. */
  report: (target: ReportTarget) => void;
  /** Tells how an action went (rule 7). The same id replaces the earlier notice. */
  notify: (notice: Omit<Notice, "id"> & { id?: string }) => void;
  /** Runs what needs an account: now when signed in, else right after signing in, in the pop-up. */
  requireAccount: (reason: SignInReason, run?: () => void) => void;
  auth: AuthStrings;
};

const MarketContext = createContext<Value | null>(null);

export function useMarket() {
  const value = useContext(MarketContext);
  if (!value) throw new Error("useMarket outside MarketProvider");
  return value;
}

const KeptContext = createContext<ReadonlySet<string>>(new Set());
/** The favorite products' slugs, apart from the rest so only the hearts follow them. */
export const useKept = () => useContext(KeptContext);

/** What every marketplace page shares in the browser: its language, the city, the cart, the notices. */
export function MarketProvider({ locale, strings, city, cities, categories, children }: { locale: Locale; strings: MarketPageStrings; city: string; cities: City[]; categories: Category[]; children: React.ReactNode }) {
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState<QuickAddProduct | null>(null);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  // The new city shows at once; the prices for it follow from the server.
  const [picked, setPicked] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const current = picked ?? city;
  useCartSync();
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { slugs: kept } = useFavorites(current);
  useEffect(() => {
    if (!isLoaded) return;
    setOwner(isSignedIn ? userId : null, getToken);
    // What the account opened stays with it, not in the browser it left.
    if (!isSignedIn && readStored<string>("member")) forgetHistory();
    writeStored("member", isSignedIn ? userId : null);
  }, [isLoaded, isSignedIn, userId, getToken]);
  const { user } = useUser();
  const [asking, setAsking] = useState<SignInReason | null>(null);
  const [greet, setGreet] = useState(false);
  const wanted = useRef<(() => void) | undefined>(undefined);

  const dismiss = useCallback((id: string) => setNotices((all) => all.filter((notice) => notice.id !== id)), []);
  const notify = useCallback<Value["notify"]>((notice) => {
    const id = notice.id ?? crypto.randomUUID();
    setNotices((all) => [...all.filter((other) => other.id !== id), { ...notice, id }].slice(-3));
  }, []);
  const requireAccount = useCallback<Value["requireAccount"]>(
    (reason, run) => {
      if (isSignedIn) return run?.();
      wanted.current = run;
      setAsking(reason);
    },
    [isSignedIn],
  );
  const stopAsking = () => {
    wanted.current = undefined;
    setAsking(null);
  };
  // Signed in, here or in another tab: the pop-up goes, and what was asked for happens.
  const signedInWhileAsked = asking !== null && isSignedIn === true;
  useEffect(() => {
    if (!signedInWhileAsked || !userId) return;
    setOwner(userId, getToken);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAsking(null);
    wanted.current?.();
    wanted.current = undefined;
  }, [signedInWhileAsked, userId, getToken]);
  const { web } = translators(strings);
  const name = user?.firstName;
  useEffect(() => {
    if (!greet || !user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGreet(false);
    notify({ id: "account", tone: "good", title: strings.auth.web.welcome.replace("{{name}}", name ? `\u2068${name}\u2069` : "Neem"), body: strings.auth.web.welcomeBody });
  }, [greet, user, name, notify, strings]);
  const showCity = useCallback(
    (id: string) => {
      keepCity(id);
      setPicked(id);
      startTransition(() => router.refresh());
    },
    [router],
  );
  const pickCity = useAccountCity(current, showCity);
  const setCity = useCallback(
    (id: string) => {
      setPicking(false);
      pickCity(id);
    },
    [pickCity],
  );

  const value = useMemo<Value>(
    () => ({
      ...translators(strings),
      locale,
      href: (path) => localeHref(locale, path),
      city: current,
      cityName: cities.find((entry) => entry.id === current)?.name ?? "",
      cities,
      categories,
      concerns: Object.entries(strings.concerns).map(([id, name]) => ({ id, name })),
      setCity,
      chooseCity: () => setPicking(true),
      quickAdd: setAdding,
      report: setReporting,
      notify,
      requireAccount,
      auth: strings.auth,
    }),
    [strings, locale, current, cities, categories, setCity, notify, requireAccount],
  );
  return (
    <MarketContext.Provider value={value}>
      <KeptContext.Provider value={kept}>{children}</KeptContext.Provider>
      <LiveAccount />
      <CityDialog open={picking} onClose={() => setPicking(false)} />
      <QuickAdd product={adding} onClose={() => setAdding(null)} />
      <ReportDialog target={reporting} onClose={() => setReporting(null)} />
      <Suspense>
        <SignInDialog open={asking !== null && !isSignedIn} reason={asking ?? { kind: "account" }} locale={locale} strings={strings.auth} onClose={stopAsking} onDone={() => setGreet(true)} />
      </Suspense>
      <Notices notices={notices} onDone={dismiss} dismiss={web("dismiss")} />
    </MarketContext.Provider>
  );
}
