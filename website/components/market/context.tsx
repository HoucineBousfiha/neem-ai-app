"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { type Area, deliverTo, everyCity, isComplete, parseArea, writeArea } from "@neem/shared/marketplace/area";
import { useRouter } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";

import type { AuthStrings } from "@/lib/auth-strings";
import type { Category, City } from "@/lib/data/marketplace";
import { type Locale, localeHref } from "@/lib/i18n";
import { useAccountArea } from "@/lib/market/account-area";
import { areaNames } from "@/lib/market/area-names";
import { useCartSync } from "@/lib/market/cart-store";
import { useFavorites } from "@/lib/market/favorites-store";
import { forgetHistory } from "@/lib/market/history-store";
import { setOwner } from "@/lib/market/resource";
import { readStored, writeStored } from "@/lib/market/storage";
import { keepArea } from "@/lib/market/city-cookie";
import type { MarketPageStrings } from "@/lib/market/strings";
import { translators } from "@/lib/market/t";

import { CityDialog, type CityRequest } from "./city-dialog";
import { LiveAccount } from "./live";
import { type QuickAddProduct, QuickAdd } from "./quick-add";
import { type Notice, Notices } from "./notices";
import { ReportDialog, type ReportTarget } from "./report";
import { SignInDialog, type SignInReason } from "./sign-in-dialog";

type Value = ReturnType<typeof translators> & Pick<ReturnType<typeof areaNames>, "cityName" | "areaLabel" | "everywhere" | "shownPlace" | "deliversTo" | "nameOf"> & {
  locale: Locale;
  href: (path: string) => string;
  /** Where orders go (PLAN.md 7.17): fees, the cart, the checkout. */
  city: string;
  /** The cities shown and the delivery city. */
  area: Area;
  /** The same as the word a read of products sends as `city`. */
  shown: string;
  /** With every city, for what is the person's own (favorites, history, follows): nothing they kept is hidden. */
  everyCityWord: string;
  cities: City[];
  categories: Category[];
  concerns: { id: string; name: string }[];
  setArea: (area: Area) => void;
  /** Sends orders to a city; the cities shown stay (it joins them). */
  setCity: (id: string) => void;
  /** The same, from something not delivered to the present city: said, with a way back. */
  deliverHere: (id: string) => void;
  /** Which cities to see products from. */
  chooseCities: () => void;
  /** Only where orders go, among some cities when given (those a product is delivered to). */
  chooseDelivery: (among?: readonly string[]) => void;
  /** Whether the first question about the city still needs asking, here and on the account. */
  cityQuestion: { picked: boolean; closed: boolean; unknownToAccount: boolean };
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
export function MarketProvider({ locale, strings, area: served, question, cities, categories, children }: { locale: Locale; strings: MarketPageStrings; /** `currentArea` */ area: string; question: { picked: boolean; closed: boolean }; cities: City[]; categories: Category[]; children: React.ReactNode }) {
  const router = useRouter();
  const [picking, setPicking] = useState<CityRequest | null>(null);
  const [adding, setAdding] = useState<QuickAddProduct | null>(null);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  // The new cities show at once; the products and prices for them follow from the server.
  const [chosen, setChosen] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const word = chosen ?? served;
  const area = useMemo(() => parseArea(word), [word]);
  const everyCityWord = writeArea(everyCity(area));
  useCartSync();
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { slugs: kept } = useFavorites(everyCityWord);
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
  const showArea = useCallback(
    (next: string) => {
      keepArea(next);
      setChosen(next);
      startTransition(() => router.refresh());
    },
    [router],
  );
  const cityIds = useMemo(() => cities.map((entry) => entry.id), [cities]);
  const { pick, unknown } = useAccountArea(word, cityIds, showArea);
  const picked = question.picked || chosen !== null;
  const setArea = useCallback<Value["setArea"]>(
    (next) => {
      if (isComplete(next) && !(picked && writeArea(next) === word)) pick(writeArea(next));
    },
    [pick, picked, word],
  );
  const latestArea = useRef(setArea);
  useEffect(() => {
    latestArea.current = setArea;
  });

  const value = useMemo<Value>(() => {
    const say = translators(strings);
    const names = areaNames(say.t, cities, area);
    const setCity = (id: string) => setArea(deliverTo(area, id));
    return {
      ...say,
      ...names,
      locale,
      href: (path) => localeHref(locale, path),
      city: area.city ?? "",
      area,
      shown: word,
      everyCityWord,
      cities,
      categories,
      concerns: Object.entries(strings.concerns).map(([id, name]) => ({ id, name })),
      setArea,
      setCity,
      deliverHere: (id) => {
        if (id === area.city) return;
        setCity(id);
        notify({ id: "delivery-city", tone: "good", title: say.t("city.nowTitle", { city: names.nameOf(id) }), body: say.t("city.nowBody"), action: { label: say.t("alerts.undo"), run: () => latestArea.current(area) } });
      },
      chooseCities: () => setPicking({ mode: "cities" }),
      chooseDelivery: (among) => setPicking({ mode: "delivery", among }),
      cityQuestion: { picked, closed: question.closed, unknownToAccount: unknown },
      quickAdd: setAdding,
      report: setReporting,
      notify,
      requireAccount,
      auth: strings.auth,
    };
  }, [strings, locale, area, word, everyCityWord, cities, categories, setArea, notify, requireAccount, picked, question.closed, unknown]);
  return (
    <MarketContext.Provider value={value}>
      <KeptContext.Provider value={kept}>{children}</KeptContext.Provider>
      <LiveAccount />
      <CityDialog request={picking} onClose={() => setPicking(null)} />
      <QuickAdd product={adding} onClose={() => setAdding(null)} />
      <ReportDialog target={reporting} onClose={() => setReporting(null)} />
      <Suspense>
        <SignInDialog open={asking !== null && !isSignedIn} reason={asking ?? { kind: "account" }} locale={locale} strings={strings.auth} onClose={stopAsking} onDone={() => setGreet(true)} />
      </Suspense>
      <Notices notices={notices} onDone={dismiss} dismiss={web("dismiss")} />
    </MarketContext.Provider>
  );
}
