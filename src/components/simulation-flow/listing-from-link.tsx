import { useGlobalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";

import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";

/**
 * Simulate on a marketplace product opens the flow with `?listing=<slug>`: that product becomes
 * the flow's product (instead of a photo), for the steps that follow.
 */
export function ListingFromLink() {
  const { listing } = useGlobalSearchParams<{ listing?: string }>();
  const { setListing } = useFreeSimulationDraft();
  const taken = useRef<string | null>(null);

  useEffect(() => {
    if (typeof listing !== "string" || !listing || taken.current === listing) return;
    taken.current = listing;
    setListing(listing);
  }, [listing, setListing]);

  return null;
}
