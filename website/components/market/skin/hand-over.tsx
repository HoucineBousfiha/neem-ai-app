"use client";

import { useAuth } from "@clerk/nextjs";
import { showTryCode } from "@neem/shared/marketplace/try-code";
import { useEffect, useState } from "react";

import { CheckIcon } from "@/components/icons";
import { accountFetch, changeResource, useResource } from "@/lib/market/resource";

import { useMarket } from "../context";
import { SECONDARY, Skeleton } from "../parts";

// Simulations run in the app (PLAN.md 7.15). The website hands the product over, so nobody looks for
// it again: a QR code for a computer, a place on the account, and a short code to type.

type Product = { slug: string; name: string };
type Waiting = { products: { slug: string }[] };
const WAITING = "me/to-try";

/** The page the phone lands on, as a QR code. Dark on white in both appearances: cameras need it. */
export function TryQr({ slug, className = "" }: { slug: string; className?: string }) {
  const { href, web } = useMarket();
  const [code, setCode] = useState<{ size: number; path: string } | null>(null);
  const page = href(`/try/${slug}`);
  useEffect(() => {
    let gone = false;
    void import("uqr").then(({ encode }) => {
      const { data, size } = encode(`${location.origin}${page}`, { ecc: "M", border: 2 });
      const path = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
      if (!gone) setCode({ size, path });
    });
    return () => {
      gone = true;
    };
  }, [page]);
  if (!code) return <Skeleton className={`${className} aspect-square`} />;
  return (
    <svg role="img" aria-label={web("tryScan")} viewBox={`0 0 ${code.size} ${code.size}`} shapeRendering="crispEdges" className={`${className} block rounded-xl bg-white ring-1 ring-line`}>
      <path d={code.path} fill="#0b1a12" />
    </svg>
  );
}

/** Keeps the product on the account: it then waits in the app, under Simulate. */
export function SendToApp({ product, className = "" }: { product: Product; className?: string }) {
  const { web, requireAccount, notify } = useMarket();
  const { isSignedIn } = useAuth();
  const waiting = useResource<Waiting>(WAITING);
  const kept = isSignedIn === true && waiting.data?.products.some((one) => one.slug === product.slug) === true;
  const id = `try:${product.slug}`;
  const keep = () => {
    notify({ id, tone: "good", title: web("tryKept"), body: web("tryKeptBody") });
    void changeResource<Waiting>(
      WAITING,
      (data) => ({ products: [product, ...data.products.filter((one) => one.slug !== product.slug)] }),
      () => accountFetch(`me/to-try/${product.slug}`, { method: "PUT" }),
    ).catch(() => notify({ id, tone: "bad", title: web("tryKeepFailed"), body: web("offline") }));
  };
  if (kept)
    return (
      <p role="status" className={`flex min-h-11 items-center gap-2 text-[14.5px] font-medium text-mark ${className}`}>
        <CheckIcon size={17} className="shrink-0" /> {web("tryKept")}
      </p>
    );
  return (
    <button type="button" onClick={() => requireAccount({ kind: "try" }, keep)} className={`${SECONDARY} ${className}`}>
      {web("tryKeep")}
    </button>
  );
}

/** "Or type A1B 2C3 in the app": the code stands out, and reads left to right in every language. */
export function CodeLine({ code, text }: { code: string; text: "tryCode" | "tryNoAppBody" }) {
  const { web } = useMarket();
  const [before, after] = web(text).split("{{code}}");
  return (
    <p className="text-[14px] leading-relaxed text-foreground-muted">
      {before}
      <bdi dir="ltr" className="font-semibold tracking-[0.08em] whitespace-nowrap text-heading">
        {showTryCode(code)}
      </bdi>
      {after}
    </p>
  );
}
