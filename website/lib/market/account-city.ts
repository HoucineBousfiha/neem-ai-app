"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useRef } from "react";

import { twice } from "./api";
import { CITY_COOKIE } from "./city-cookie";
import { accountFetch, changeResource, useResource } from "./resource";
import { readStored, writeStored } from "./storage";

type Me = { cityId: string | null };
/** Picked in this browser and not in the account yet: it wins over the account's. */
const UNSAVED = "cityUnsaved";
const hasPicked = () => document.cookie.split("; ").some((entry) => entry.startsWith(`${CITY_COOKIE}=`));
const save = (cityId: string) => accountFetch("me/city", { method: "PUT", json: { cityId } });

/**
 * A signed-in person buys from one city, on the phone and here (PLAN.md 7.13). `apply` shows a city
 * on this page; the function returned is for one picked here. A guest's stays in the browser, and
 * goes to the account when they sign in.
 */
export function useAccountCity(city: string, apply: (cityId: string) => void) {
  const { isSignedIn } = useAuth();
  const { data } = useResource<Me>("me");
  const known = data ? data.cityId : undefined;
  const tried = useRef<string | null>(null);
  const latest = useRef(apply);
  useEffect(() => {
    latest.current = apply;
  });

  useEffect(() => {
    if (known === undefined) return;
    const unsaved = readStored<string>(UNSAVED);
    // What waits for the account, or what this browser picked before accounts had a city.
    const mine = unsaved ?? (known === null && hasPicked() ? city : null);
    if (mine === null) {
      if (known && known !== city) latest.current(known);
      return;
    }
    if (tried.current === mine) return;
    tried.current = mine;
    twice(() => save(mine)).then(
      () => readStored<string>(UNSAVED) === mine && writeStored(UNSAVED, null),
      // Tried again when the next page opens.
      () => {},
    );
  }, [known, city]);

  return useCallback(
    (cityId: string) => {
      latest.current(cityId);
      writeStored(UNSAVED, cityId);
      if (!isSignedIn) return;
      tried.current = cityId;
      changeResource<Me>("me", (me) => ({ ...me, cityId }), () => save(cityId)).then(
        () => readStored<string>(UNSAVED) === cityId && writeStored(UNSAVED, null),
        () => {},
      );
    },
    [isSignedIn],
  );
}
