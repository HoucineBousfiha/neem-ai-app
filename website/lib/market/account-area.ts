"use client";

import { useAuth } from "@clerk/nextjs";
import { knownArea, parseArea, writeArea } from "@neem/shared/marketplace/area";
import { useCallback, useEffect, useRef } from "react";

import { twice } from "./api";
import { CITY_COOKIE, DEFAULT_CITY, readCookie } from "./city-cookie";
import { accountFetch, changeResource, useResource } from "./resource";
import { readStored, writeStored } from "./storage";

type Me = { area: string | null; cityId: string | null };
/** Chosen in this browser and not in the account yet: it wins over the account's. */
const UNSAVED = "cityUnsaved";
const save = (area: string) => accountFetch("me/city", { method: "PUT", json: { area } });
const saved = (area: string) => readStored<string>(UNSAVED) === area && writeStored(UNSAVED, null);

/**
 * A signed-in person has one choice of cities, on the phone and here (PLAN.md 7.13, 7.17). `apply`
 * shows it on this page; `pick` is for one made here. A guest's stays in the browser, and goes to the
 * account when they sign in. `unknown`: the account was read and has none.
 */
export function useAccountArea(word: string, cityIds: readonly string[], apply: (word: string) => void) {
  const { isSignedIn } = useAuth();
  const { data } = useResource<Me>("me");
  const account = data ? data.area : undefined;
  const tried = useRef<string | null>(null);
  const latest = useRef(apply);
  useEffect(() => {
    latest.current = apply;
  });
  // Without a city Neem stopped serving, as this page shows it.
  const known = account && cityIds.length > 0 ? writeArea(knownArea(parseArea(account), cityIds, DEFAULT_CITY)) : account;

  useEffect(() => {
    if (known === undefined) return;
    const unsaved = readStored<string>(UNSAVED);
    // What waits for the account, or what this browser chose before the account had any.
    const mine = unsaved ?? (known === null && readCookie(CITY_COOKIE) ? word : null);
    if (mine === null) {
      if (known && known !== word) latest.current(known);
      return;
    }
    if (tried.current === mine) return;
    tried.current = mine;
    twice(() => save(mine)).then(
      () => saved(mine),
      // Tried again when the next page opens.
      () => {},
    );
  }, [known, word]);

  const pick = useCallback(
    (area: string) => {
      latest.current(area);
      writeStored(UNSAVED, area);
      if (!isSignedIn) return;
      tried.current = area;
      changeResource<Me>("me", (me) => ({ ...me, area, cityId: parseArea(area).city }), () => save(area)).then(
        () => saved(area),
        () => {},
      );
    },
    [isSignedIn],
  );
  return { pick, unknown: isSignedIn === true && account === null };
}
