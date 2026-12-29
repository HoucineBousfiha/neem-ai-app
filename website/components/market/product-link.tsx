"use client";

import Link from "next/link";
import { type ComponentProps, useState } from "react";

import type { ListingCard } from "@neem/lib/server/marketplace/catalog";

/** The card clicked last: its product's page starts with what the card showed (`ProductSkeleton`). */
let opened: ListingCard | null = null;
export const noteOpened = (card: ListingCard) => {
  opened = card;
};
export const openedAt = (pathname: string) => (opened && pathname.endsWith(`/products/${opened.slug}`) ? opened : null);

/**
 * A link whose page is read as soon as the pointer or a finger is on it, so it is usually there by
 * the time of the click. Until then only the page's skeleton is fetched.
 */
export function ReadyLink(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [wanted, setWanted] = useState(false);
  const want = () => setWanted(true);
  return <Link {...props} prefetch={wanted ? true : null} onMouseEnter={want} onTouchStart={want} onFocus={want} />;
}
