import { type Href, router } from "expo-router";

// The city sheet (src/app/city.tsx) also picks a city for a form (the shop's city, a delivery city)
// instead of the buyer's delivery city: the form opens it with a request, and the sheet answers it.
export type CityPickRequest = {
  title: string;
  subtitle?: string;
  /** The city shown as chosen. */
  current: string | null;
  /** Cities not offered (e.g. those already in the list). */
  exclude?: readonly string[];
  onPick: (cityId: string) => void;
};

let request: CityPickRequest | null = null;

/** Opens the city sheet to pick a city for a form. */
export function pickCity(next: CityPickRequest) {
  request = next;
  router.push({ pathname: "/city", params: { pick: "1" } } as unknown as Href);
}

/** The open pick request, if the sheet was opened for one. */
export const cityPickRequest = () => request;
