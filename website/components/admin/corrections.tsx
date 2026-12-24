"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";

import { AdminApiError, type AdminCorrection, type AdminCorrectionsResponse, adminFetch, adminPost, formatWhen } from "@/lib/admin-api";

import { Button, Card, Empty, failureText, ListSkeleton, LoadFailed, Pill, ReasonForm } from "./ui";

type Load = { status: "loading" } | { status: "ready"; items: AdminCorrection[] } | { status: "error" };

const LANGUAGES: Record<string, string> = { en: "English", fr: "French", ar: "Arabic" };

/**
 * Shops' suggested corrections (PLAN.md 7.2: sellers suggest, admins apply), in the Catalog section:
 * each change next to what the product says now. Apply changes the product for every shop; Dismiss
 * needs a note the shop sees. Either way the shop's team hears about it in the inbox.
 */
export function CorrectionsAdmin({ say }: { say: (tone: "good" | "bad", text: string) => void }) {
  const { getToken } = useAuth();
  const [corrections, setCorrections] = useState<Load>({ status: "loading" });

  const fetchCorrections = useCallback(() => {
    adminFetch<AdminCorrectionsResponse>("admin/corrections", getToken)
      .then((data) => setCorrections({ status: "ready", items: data.corrections }))
      .catch(() => setCorrections({ status: "error" }));
  }, [getToken]);

  useEffect(() => {
    fetchCorrections();
  }, [fetchCorrections]);

  const reload = () => {
    setCorrections({ status: "loading" });
    fetchCorrections();
  };

  /** Takes the suggestion out of the list at once, sends the decision, and puts it back if it fails. */
  const decide = (correction: AdminCorrection, body: { action: "apply" } | { action: "dismiss"; note: string }) => {
    const label = `${correction.product.brand} ${correction.product.name}`;
    setCorrections((current) => (current.status === "ready" ? { status: "ready", items: current.items.filter((item) => item.id !== correction.id) } : current));
    say("good", body.action === "apply" ? `${correction.shop.name}'s correction is applied to ${label}.` : `${correction.shop.name}'s correction was dismissed with your note.`);
    adminPost(`admin/corrections/${correction.id}/resolve`, getToken, body).catch((err: unknown) => {
      setCorrections((current) => (current.status === "ready" ? { status: "ready", items: [correction, ...current.items] } : current));
      if (err instanceof AdminApiError && err.code === "name_taken") say("bad", `Not applied: ${correction.product.brand} already has a product with that name. If it's the same product, merge them instead.`);
      else say("bad", failureText(err, `The correction to ${label}`));
    });
  };

  if (corrections.status === "loading") return <ListSkeleton />;
  if (corrections.status === "error") return <LoadFailed what="The suggestions" onRetry={reload} />;
  if (corrections.items.length === 0) return <Empty text="No suggestions from shops waiting." />;
  return (
    <div className="flex flex-col gap-4">
      {corrections.items.map((correction) => (
        <CorrectionCard key={correction.id} correction={correction} onDecide={(body) => decide(correction, body)} />
      ))}
    </div>
  );
}

function Change({ label, now, proposed, dir }: { label: string; now: string | null; proposed: string; dir?: "auto" | "ltr" }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11.5px] font-semibold uppercase tracking-[1px] text-foreground-subtle">{label}</span>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <div className="rounded-[14px] border border-line px-3.5 py-2.5 text-[14px] leading-relaxed text-foreground-muted">
          <span className="mb-0.5 block text-[11.5px] font-semibold text-foreground-subtle">Now</span>
          {now ? (
            <p dir={dir} className="whitespace-pre-line">
              {now}
            </p>
          ) : (
            <p className="italic">Nothing yet</p>
          )}
        </div>
        <div className="rounded-[14px] border border-mark/40 bg-highlight/40 px-3.5 py-2.5 text-[14px] leading-relaxed text-heading">
          <span className="mb-0.5 block text-[11.5px] font-semibold text-mark">Suggested</span>
          <p dir={dir} className="whitespace-pre-line">
            {proposed}
          </p>
        </div>
      </div>
    </div>
  );
}

function CorrectionCard({ correction, onDecide }: { correction: AdminCorrection; onDecide: (body: { action: "apply" } | { action: "dismiss"; note: string }) => void }) {
  const [dismissing, setDismissing] = useState(false);
  const { changes } = correction;
  const hasChanges = Object.keys(changes).length > 0;
  return (
    <Card>
      <div className="flex gap-4">
        <div className="size-16 shrink-0 overflow-hidden rounded-[14px] border border-line bg-surface-muted">
          {/* ImageKit already sizes it: opened as it is, not through the site's image loader. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {correction.product.image && <img src={correction.product.image} alt="" className="size-full object-contain" />}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16.5px] font-semibold text-heading">
              <span className="text-foreground-muted">{correction.product.brand}</span> {correction.product.name}
            </h2>
            {correction.product.status !== "published" && <Pill tone="bad">{correction.product.status}</Pill>}
          </div>
          <p className="text-[13px] text-foreground-muted">
            Suggested by {correction.shop.name} · {formatWhen(correction.sentAt)}
          </p>
        </div>
      </div>

      {changes.name && <Change label="Name" now={changes.name.now} proposed={changes.name.proposed} />}
      {changes.category && <Change label="Category" now={changes.category.now} proposed={changes.category.proposed} />}
      {changes.description && <Change label={`Description · ${LANGUAGES[changes.description.locale] ?? changes.description.locale}`} now={changes.description.now} proposed={changes.description.proposed} dir="auto" />}
      {changes.ingredients && <Change label={`Ingredients · ${changes.ingredients.now.length} now, ${changes.ingredients.proposed.length} suggested`} now={changes.ingredients.now.join(", ")} proposed={changes.ingredients.proposed.join(", ")} dir="ltr" />}

      {correction.note && (
        <div className="rounded-[14px] bg-surface-muted px-4 py-3 text-[13.5px] text-foreground">
          <span className="block font-semibold text-heading">The shop says</span>
          <p dir="auto">{correction.note}</p>
        </div>
      )}
      {!hasChanges && <p className="text-[13px] text-foreground-muted">Nothing to apply automatically. If the shop is right, fix the product with Edit (Published tab), then mark this as fixed: the shop is told its correction is live.</p>}

      {dismissing ? (
        <ReasonForm
          label="Why not? The shop sees this note."
          placeholder="e.g. The brand's site lists the same ingredients as the catalog"
          confirm="Dismiss"
          danger
          onConfirm={(note) => onDecide({ action: "dismiss", note })}
          onCancel={() => setDismissing(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button kind="primary" onClick={() => onDecide({ action: "apply" })}>
            {hasChanges ? "Apply" : "Mark as fixed"}
          </Button>
          <Button kind="danger" onClick={() => setDismissing(true)}>
            Dismiss
          </Button>
        </div>
      )}
    </Card>
  );
}
