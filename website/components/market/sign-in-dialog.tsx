"use client";

import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AccountForm } from "@/components/account/account-form";
import type { Step } from "@/components/account/flow";
import { CloseIcon, LoveIcon } from "@/components/icons";
import type { AuthStrings } from "@/lib/auth-strings";
import type { Locale } from "@/lib/i18n";
import { images } from "@/lib/imagekit";
import { isolate } from "@/lib/market/t";

import { useMarket } from "./context";
import { ShopLogo, Thumb } from "./parts";

/** What someone wanted when they were asked to sign in: the pop-up says it, and shows it. */
export type SignInReason =
  | { kind: "account" | "skin" | "try" | "orders" | "join" }
  | { kind: "favorite"; product: { name: string; imagePath: string | null; icon: string | null; simulatable: boolean } }
  | { kind: "follow" | "message"; shop: { name: string; logoPath: string | null } };

type Props = { open: boolean; reason: SignInReason; locale: Locale; strings: AuthStrings; onClose: () => void; onDone: () => void };

/**
 * Signing in, over the page one is on (PLAN.md 7.10). One picture tells both why to sign in and what
 * Neem does: the reason stands on a face going from Day 0 to Day 90, and each step of the form takes
 * the face further. A sheet on a phone, side by side on a computer.
 */
export function SignInDialog(props: Props) {
  const [step, setStep] = useState<Step>("email");
  return (
    <SignInFrame {...props} step={step}>
      <Form {...props} onStep={setStep} />
    </SignInFrame>
  );
}

function Form({ locale, strings, onDone, onStep }: Props & { onStep: (step: Step) => void }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return <AccountForm locale={locale} strings={strings} onDone={onDone} onStep={onStep} returnTo={`${pathname}${query ? `?${query}` : ""}`} />;
}

/** Why sign in, in the words of what was tapped. */
function useWhy(reason: SignInReason, { web }: AuthStrings): [string, string] {
  const { t } = useMarket();
  switch (reason.kind) {
    case "favorite":
      return reason.product.simulatable ? [web.favoriteSkinWhy, web.favoriteSkinWhyBody] : [web.favoriteWhy, web.favoriteWhyBody];
    case "follow":
      return [web.followWhy.replace("{{shop}}", isolate(reason.shop.name)), web.followWhyBody.replace("{{badge}}", isolate(t("card.aiSimulate")))];
    case "message":
      return [web.messageWhy.replace("{{shop}}", isolate(reason.shop.name)), web.messageWhyBody];
    case "skin":
      return [web.skinWhy, web.skinWhyBody];
    case "try":
      return [web.tryWhy, web.tryWhyBody];
    case "orders":
      return [web.ordersWhy, web.ordersWhyBody];
    case "join":
      return [web.joinWhy, web.joinWhyBody];
    default:
      return [web.accountWhy, web.accountWhyBody];
  }
}

export function SignInFrame({ open, reason, strings, onClose, step, children }: Omit<Props, "onDone" | "locale"> & { step: Step; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [title, body] = useWhy(reason, strings);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // A phone's keyboard waits for the tap: it would hide half of what this is.
      if (window.matchMedia("(pointer: fine)").matches) dialog.querySelector<HTMLInputElement>("input[name=email]")?.focus();
      else dialog.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={title}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="market-dialog m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-brand-deep text-foreground outline-none sm:m-auto sm:max-w-[460px] sm:rounded-3xl md:max-w-[940px]">
      {open && (
        <div className="relative grid max-h-[94dvh] overflow-y-auto overscroll-contain md:min-h-[600px] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Scene reason={reason} strings={strings} step={step} title={title} body={body} />
          <div className="relative -mt-5 flex flex-col justify-center rounded-t-3xl bg-canvas px-5 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-9 sm:py-8 md:order-first md:m-2.5 md:rounded-[18px]">{children}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.web.close}
            className="absolute end-3 top-3 z-10 flex size-10 items-center justify-center rounded-full bg-[rgb(3_24_12/0.45)] text-white backdrop-blur-md hover:bg-[rgb(3_24_12/0.65)]">
            <CloseIcon size={18} />
          </button>
        </div>
      )}
    </dialog>
  );
}

/** How much of the face is still at Day 0, at each step of signing in. */
const DAY_0: Record<Step, number> = { email: 50, password: 34, create: 34, code: 0, newPassword: 0 };

/** The reason, on the face Neem's simulation is about. The line follows the form's steps, or a finger. */
function Scene({ reason, strings: { web }, step, title, body }: { reason: SignInReason; strings: AuthStrings; step: Step; title: string; body: string }) {
  const [started, setStarted] = useState(false);
  const [dragged, setDragged] = useState<{ step: Step; at: number } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setStarted(true), 250);
    return () => clearTimeout(timer);
  }, []);
  // Dragging holds until the form moves on.
  const held = dragged?.step === step;
  const at = held ? dragged.at : started ? DAY_0[step] : 90;
  // At Day 90 by itself: the whole face, no line.
  const there = !held && at === 0;
  const move = held ? "" : "duration-[1100ms] ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:duration-0";
  const photo = "object-cover object-[50%_20%] md:object-[50%_30%]";
  const sizes = "(min-width: 768px) 480px, 60vw";
  const face = "absolute inset-y-0 end-0 w-[54%] md:inset-x-0 md:top-0 md:bottom-[150px] md:w-auto";
  const day = "pointer-events-none absolute bottom-7 rounded-full bg-[rgb(3_24_12/0.55)] px-2.5 py-0.5 text-[12px] font-semibold text-white transition-opacity duration-300 md:top-4 md:bottom-auto md:text-[13px]";
  return (
    <div className="relative flex min-h-[248px] items-center overflow-hidden md:min-h-0 md:items-end">
      <div className={`peer ${face}`}>
        <Image src={images.faceDay90} alt="" fill sizes={sizes} loading="eager" className={photo} />
        <div className={`absolute inset-0 transition-[clip-path] [clip-path:inset(0_calc(100%-var(--at))_0_0)] rtl:[clip-path:inset(0_0_0_calc(100%-var(--at)))] ${move}`} style={{ "--at": `${at}%` } as React.CSSProperties}>
          <Image src={images.faceDay0} alt="" fill sizes={sizes} loading="eager" className={photo} />
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={at}
          aria-label={web.compare}
          onChange={(event) => setDragged({ step, at: Number(event.target.value) })}
          className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
        />
      </div>
      <div className="pointer-events-none absolute inset-y-0 start-0 w-[72%] bg-linear-to-r from-brand-deep from-55% to-transparent md:inset-x-0 md:top-auto md:h-[330px] md:w-auto md:bg-linear-to-t md:from-48% rtl:max-md:bg-linear-to-l" />
      <div className={`${face} pointer-events-none peer-has-focus-visible:[&_[data-handle]]:outline-3 peer-has-focus-visible:[&_[data-handle]]:outline-white`}>
        <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 w-px bg-linear-to-b from-white/85 from-80% to-white/85 md:from-50% md:to-transparent md:to-72% transition-[inset-inline-start,opacity] ${move} ${there ? "opacity-0" : ""}`} style={{ insetInlineStart: `${at}%` }}>
          <span data-handle className="absolute top-[46%] left-1/2 flex size-9 -translate-x-1/2 items-center justify-center rounded-full border border-white/80 bg-white/30 text-white backdrop-blur-sm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />
            </svg>
          </span>
        </span>
        <span className={`${day} start-2 md:start-4 ${at < 25 ? "opacity-0" : ""}`}>{web.day.replace("{{day}}", "0")}</span>
        <span className={`${day} end-2 md:end-16 ${at > 75 ? "opacity-0" : ""}`}>{web.day.replace("{{day}}", "90")}</span>
      </div>
      <div className="pointer-events-none relative w-[57%] py-6 ps-5 pb-10 text-white md:w-full md:px-8 md:pb-8">
        <Asked reason={reason} />
        <p className="font-display text-[21px] leading-[1.15] font-semibold text-balance md:text-[31px]">{title}</p>
        <p className="mt-2 text-[13px] leading-snug text-pretty text-white/90 md:mt-2.5 md:max-w-[400px] md:text-[15px] md:leading-relaxed">{body}</p>
        <p className="mt-2 text-[11.5px] text-white/75 md:mt-3 md:text-[12.5px]">{web.example}</p>
      </div>
    </div>
  );
}

/** The very thing that was tapped. */
function Asked({ reason }: { reason: SignInReason }) {
  if (reason.kind === "follow" || reason.kind === "message")
    return (
      <span className="mb-3 block w-fit rounded-full ring-2 ring-white">
        <ShopLogo name={reason.shop.name} path={reason.shop.logoPath} size={52} />
      </span>
    );
  if (reason.kind !== "favorite") return null;
  return (
    <span className="mb-3 flex items-center gap-3">
      <span className="relative shrink-0 rounded-lg ring-2 ring-white">
        <Thumb path={reason.product.imagePath} icon={reason.product.icon} size={56} />
        <span className="absolute -end-2 -top-2 flex size-6 items-center justify-center rounded-full bg-white text-[#c8321f]">
          <LoveIcon size={14} filled />
        </span>
      </span>
      <span dir="auto" className="line-clamp-2 min-w-0 text-[14px] leading-snug font-medium text-white/90 max-md:hidden">
        {reason.product.name}
      </span>
    </span>
  );
}
