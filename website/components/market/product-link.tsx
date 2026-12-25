"use client";

import Link from "next/link";
import { type ComponentProps, useState } from "react";

/**
 * A link whose page is read as soon as the pointer or a finger is on it, so it is usually there by
 * the time of the click. Until then only the page's skeleton is fetched.
 */
export function ReadyLink(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [wanted, setWanted] = useState(false);
  const want = () => setWanted(true);
  return <Link {...props} prefetch={wanted ? true : null} onMouseEnter={want} onTouchStart={want} onFocus={want} />;
}
