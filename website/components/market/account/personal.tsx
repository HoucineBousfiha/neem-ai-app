"use client";

import { createContext, useContext, useMemo } from "react";

import type { PersonalStrings } from "@/lib/market/strings";
import type { T } from "@/lib/market/t";
import { translate } from "@/lib/seller/translate";

const PersonalContext = createContext<PersonalStrings | null>(null);

export const PersonalProvider = ({ strings, children }: { strings: PersonalStrings; children: React.ReactNode }) => <PersonalContext.Provider value={strings}>{children}</PersonalContext.Provider>;

/** `p("inbox.title")`: the app's words for the person's own pages (only those pages carry them). */
export function usePersonal(): T {
  const strings = useContext(PersonalContext);
  if (!strings) throw new Error("usePersonal outside PersonalProvider");
  return useMemo(() => (path, values) => translate(strings, path, values), [strings]);
}
