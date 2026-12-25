"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, useTransition } from "react";

import type { Category, City } from "@/lib/data/marketplace";
import { type Locale, localeHref } from "@/lib/i18n";
import { useCartSync } from "@/lib/market/cart-store";
import { keepCity } from "@/lib/market/city-cookie";
import type { MarketPageStrings } from "@/lib/market/strings";
import { translators } from "@/lib/market/t";

import { CityDialog } from "./city-dialog";
import { type QuickAddProduct, QuickAdd } from "./quick-add";
import { type Notice, Notices } from "./notices";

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
  /** Tells how an action went (rule 7). The same id replaces the earlier notice. */
  notify: (notice: Omit<Notice, "id"> & { id?: string }) => void;
};

const MarketContext = createContext<Value | null>(null);

export function useMarket() {
  const value = useContext(MarketContext);
  if (!value) throw new Error("useMarket outside MarketProvider");
  return value;
}

/** What every marketplace page shares in the browser: its language, the city, the cart, the notices. */
export function MarketProvider({ locale, strings, city, cities, categories, children }: { locale: Locale; strings: MarketPageStrings; city: string; cities: City[]; categories: Category[]; children: React.ReactNode }) {
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState<QuickAddProduct | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  // The new city shows at once; the prices for it follow from the server.
  const [picked, setPicked] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const current = picked ?? city;
  useCartSync();

  const dismiss = useCallback((id: string) => setNotices((all) => all.filter((notice) => notice.id !== id)), []);
  const notify = useCallback<Value["notify"]>((notice) => {
    const id = notice.id ?? crypto.randomUUID();
    setNotices((all) => [...all.filter((other) => other.id !== id), { ...notice, id }].slice(-3));
  }, []);
  const setCity = useCallback(
    (id: string) => {
      keepCity(id);
      setPicked(id);
      setPicking(false);
      startTransition(() => router.refresh());
    },
    [router],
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
      notify,
    }),
    [strings, locale, current, cities, categories, setCity, notify],
  );
  return (
    <MarketContext.Provider value={value}>
      {children}
      <CityDialog open={picking} onClose={() => setPicking(false)} />
      <QuickAdd product={adding} onClose={() => setAdding(null)} />
      <Notices notices={notices} onDone={dismiss} dismiss={value.web("dismiss")} />
    </MarketContext.Provider>
  );
}
