"use client";

import { Suspense, useCallback, useState } from "react";

import { ChatDesk } from "@/components/chat/desk";
import { ChatKit, chatWords } from "@/components/chat/kit";
import { Skeleton } from "@/components/market/parts";
import { ReportForm, type ReportTarget } from "@/components/market/report";
import type { ChatStrings } from "@/lib/chat/strings";

import { PageHeader } from "./parts";
import { useSeller, useShopData } from "./seller-context";

/** The shop's chats with buyers (PLAN.md 7.12): everyone on its team answers as the shop. */
export function SellerMessages({ strings }: { strings: ChatStrings }) {
  const { w, locale, href, say } = useSeller();
  const { shop } = useShopData();
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const report = useCallback((target: ReportTarget) => setReporting(target), []);
  const t = chatWords(strings);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={w.nav.messages} intro={w.messagesIntro} />
      <ChatKit side="shop" shop={shop?.slug ?? null} locale={locale} strings={strings} city={null} href={href} notify={say} report={report}>
        <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
          <ChatDesk tall="calc(100dvh - 210px)" />
        </Suspense>
      </ChatKit>
      <ReportForm target={reporting} onClose={() => setReporting(null)} t={t} notify={say} locale={locale} closeLabel={t("market.chat.closeAdd")} />
    </div>
  );
}
