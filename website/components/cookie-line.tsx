"use client";

import Link from "next/link";

import { useLocale } from "./locale";
import { Rich } from "./rich";

/**
 * What cookies are for, said on a first visit. Nothing to accept: none is for ads or tracking, and one
 * that were would need a real choice first. The policy opens beside, so nothing on the page is lost.
 */
export function CookieLine({ className = "" }: { className?: string }) {
  const { t, href } = useLocale();
  return (
    <p className={`text-[12.5px] leading-relaxed text-foreground-muted ${className}`}>
      <Rich
        text={t.cookieLine}
        tags={{
          link: (text) => (
            <Link href={href("/privacy#this-website")} target="_blank" className="font-medium text-mark underline underline-offset-2">
              {text}
            </Link>
          ),
        }}
      />
    </p>
  );
}
