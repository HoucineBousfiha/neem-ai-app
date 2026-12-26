"use client";

import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { AccountForm } from "@/components/account/account-form";
import { CloseIcon, LoveIcon } from "@/components/icons";
import { images } from "@/lib/imagekit";
import type { AuthStrings } from "@/lib/auth-strings";
import { dirOf, type Locale } from "@/lib/i18n";

import { ProductImage } from "./parts";

/** What someone wanted when they were asked to sign in: the pop-up says it, and shows it. */
export type SignInReason = { kind: "account" | "skin" | "orders" | "join" } | { kind: "favorite"; product: { name: string; imagePath: string | null; icon: string | null } };

type Props = { open: boolean; reason: SignInReason; locale: Locale; strings: AuthStrings; onClose: () => void; onDone: () => void };

/** Signing in, over the page one is on (PLAN.md 7.10): a sheet on a phone, two halves on a computer. */
export function SignInDialog(props: Props) {
  const { web } = props.strings;
  const title = { account: web.title, skin: web.skinTitle, orders: web.ordersTitle, join: web.joinTitle, favorite: web.favoriteTitle }[props.reason.kind];
  const body = { account: web.body, skin: web.skinBody, orders: web.ordersBody, join: web.joinBody, favorite: web.favoriteBody }[props.reason.kind];
  return (
    <SignInFrame {...props} title={title}>
      <Form {...props} title={title} body={body} />
    </SignInFrame>
  );
}

function Form({ locale, strings, title, body, onDone }: Props & { title: string; body: string }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return <AccountForm locale={locale} strings={strings} title={title} body={body} onDone={onDone} returnTo={`${pathname}${query ? `?${query}` : ""}`} />;
}

export function SignInFrame({ open, reason, locale, strings, onClose, title, children }: Omit<Props, "onDone"> & { title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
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
      className="market-dialog m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-3xl border-line bg-canvas text-foreground outline-none sm:m-auto sm:max-w-[440px] sm:rounded-3xl sm:border md:max-w-[880px]">
      {open && (
        <div className="relative grid max-h-[94dvh] overflow-y-auto overscroll-contain md:min-h-[580px] md:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
          <Scene reason={reason} strings={strings} locale={locale} />
          <div className="flex flex-col justify-center px-5 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-9 sm:py-10 md:order-first">{children}</div>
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

/** Beside the form: the product being kept, or what Neem is for, on a real face. A band above it on a phone. */
function Scene({ reason, strings, locale }: { reason: SignInReason; strings: AuthStrings; locale: Locale }) {
  if (reason.kind === "favorite")
    return (
      <div className="relative h-[168px] overflow-hidden bg-[var(--neem-stage)] md:h-auto [@media(max-height:640px)]:max-md:h-[96px]">
        <ProductImage path={reason.product.imagePath} icon={reason.product.icon} sizes="(min-width: 768px) 430px, 100vw" />
        <Caption>
          <span className="flex items-center gap-3">
            <LoveIcon size={22} filled className="shrink-0" />
            <span dir="auto" className="line-clamp-2 min-w-0">
              {reason.product.name}
            </span>
          </span>
        </Caption>
      </div>
    );
  const rtl = dirOf(locale) === "rtl";
  const sizes = "(min-width: 768px) 460px, 100vw";
  return (
    <div className="relative h-[168px] overflow-hidden bg-brand-deep md:h-auto [@media(max-height:640px)]:max-md:h-[96px]">
      <Image src={images.faceDay90} alt="" fill sizes={sizes} loading="eager" className="origin-[50%_38%] object-cover object-[50%_32%] md:scale-[1.16]" />
      {/* Day 0 gives way to Day 90 once, slowly: what Neem shows. */}
      <div className="sign-in-reveal absolute inset-0" data-rtl={rtl || undefined}>
        <Image src={images.faceDay0} alt="" fill sizes={sizes} loading="eager" className="origin-[50%_38%] object-cover object-[50%_32%] md:scale-[1.16]" />
      </div>
      <Caption>
        <span className="block">{strings.web.sideTitle}</span>
        <span className="mt-0.5 block text-[13px] font-normal text-white/85">{strings.web.sideBody}</span>
      </Caption>
    </div>
  );
}

const Caption = ({ children }: { children: React.ReactNode }) => (
  <div className="absolute inset-x-3 bottom-3 rounded-2xl border border-white/20 bg-[rgb(3_24_12/0.5)] px-4 py-3 text-[15.5px] leading-snug font-semibold text-white backdrop-blur-xl max-md:hidden">{children}</div>
);
