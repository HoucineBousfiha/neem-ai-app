"use client";

import type { ChatProduct } from "@neem/marketplace";
import { Suspense, useCallback, useState } from "react";

import { ChatDesk } from "@/components/chat/desk";
import { ChatKit, useChatKit } from "@/components/chat/kit";
import type { ChatStrings } from "@/lib/chat/strings";

import { useMarket } from "../context";
import { DialogFrame } from "../dialog";
import { FaceExample } from "../face-example";
import { PRIMARY, SECONDARY, Skeleton } from "../parts";
import { AccountFrame, SignInCard } from "./account-frame";
import { useMember } from "./member";

/** A buyer's chats with shops (PLAN.md 7.12), the same as in the app. */
export function MessagesPage({ strings }: { strings: ChatStrings }) {
  const { t, web, href, locale, city, notify, report, quickAdd } = useMarket();
  const member = useMember();
  const [trying, setTrying] = useState<ChatProduct | null>(null);
  const buy = useCallback((product: ChatProduct, shop: string) => quickAdd({ slug: product.slug, name: product.name, brand: "", imagePath: product.imagePath, icon: product.icon, from: shop }), [quickAdd]);
  return (
    <AccountFrame title={t("chat.title")}>
      {member.status === "guest" ? (
        <SignInCard title={web("chatGuest")} body={web("chatGuestBody")} />
      ) : member.status === "loading" ? (
        <Skeleton className="h-[480px] rounded-xl" />
      ) : (
        <ChatKit side="buyer" shop={null} locale={locale} strings={strings} city={city} href={href} notify={notify} report={report} buy={buy} tryOn={setTrying}>
          <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
            <ChatDesk tall="calc(100dvh - 256px)" />
          </Suspense>
          <TryInApp product={trying} onClose={() => setTrying(null)} />
        </ChatKit>
      )}
    </AccountFrame>
  );
}

/** The simulation stays in the app (PLAN.md 7.2): what it does, and the way there on this product. */
function TryInApp({ product, onClose }: { product: ChatProduct | null; onClose: () => void }) {
  const { t, web, href } = useChatKit();
  return (
    <DialogFrame
      open={product !== null}
      onClose={onClose}
      closeLabel={t("market.chat.closeAdd")}
      title={t("market.chat.invite.title")}
      footer={
        <div className="flex flex-col gap-2.5">
          <a href={`neemaiapp://product/${product?.slug ?? ""}`} className={`${PRIMARY} w-full pointer-fine:hidden`}>
            {web("openApp")}
          </a>
          <a href={href("/#download")} className={`${SECONDARY} w-full`}>
            {web("getApp")}
          </a>
        </div>
      }>
      <FaceExample className="aspect-[5/4] rounded-xl" />
      {product && (
        <p dir="auto" className="mt-4 text-[16px] font-semibold text-heading rtl:text-right">
          {product.name}
        </p>
      )}
      <p className="mt-1 text-[15px] leading-relaxed text-foreground-muted">{web("tryBody")}</p>
      <p className="mt-2 text-[13px] text-foreground-muted">{t("market.chat.invite.example")}</p>
    </DialogFrame>
  );
}
