// A shop's suggested correction to a catalog product (PLAN.md 7.2: sellers suggest, admins apply):
// the product's current facts for the form, and the send, which runs in the background (rule 6).
// The offer page shows "sent" at once; a failed send puts it back and offers to try again.

import * as Sentry from "@sentry/react-native";
import { useEffect, useState, useSyncExternalStore } from "react";

import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { ApiError, useApi } from "@/lib/api";
import type { CorrectionDraftResponse } from "@/lib/server/routes/my-shop/products/[slug]/correction";
import type { CorrectionField, MarketLocale } from "@/shared/marketplace";

export type CorrectionDraft = CorrectionDraftResponse;

export type CorrectionSend = {
  fields: CorrectionField[];
  name: string;
  categoryId: string;
  description: string;
  ingredients: string;
  note: string;
};

// Products whose suggestion was sent from this device and not refused since.
const sent = new Set<string>();
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether this device sent a suggestion for the product (the offer page shows it at once). */
export function useCorrectionSent(slug: string | undefined) {
  // Read inside the snapshot: a value computed beside it would be memoized on slug alone.
  return useSyncExternalStore(subscribe, () => (slug ? sent.has(slug) : false));
}

/** What the product says now, to prefill the form. */
export function useCorrectionDraft(slug: string | undefined) {
  const api = useApi();
  const [state, setState] = useState<{ slug: string; status: "ready"; draft: CorrectionDraft } | { slug: string; status: "error"; notFound: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    api(`/api/my-shop/products/${encodeURIComponent(slug)}/correction`)
      .then((response) => response.json() as Promise<CorrectionDraft>)
      .then((draft) => {
        if (!cancelled) setState({ slug, status: "ready", draft });
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ slug, status: "error", notFound: err instanceof ApiError && err.status === 404 });
      });
    return () => {
      cancelled = true;
    };
  }, [api, slug, attempt]);
  const current = state?.slug === slug ? state : null;
  return { state: current ?? ({ status: "loading" } as const), retry: () => setAttempt((n) => n + 1) };
}

/**
 * Sends the suggestion in the background, tried twice. A refusal (the product changed meanwhile,
 * too many waiting) or a failure puts the offer page back and says so; a failure offers Retry.
 */
export function sendCorrection(api: ReturnType<typeof useApi>, slug: string, form: CorrectionSend, locale: MarketLocale, productName: string) {
  sent.add(slug);
  changed();
  const id = `correction:${slug}`;
  const send = async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api(`/api/my-shop/products/${encodeURIComponent(slug)}/correction`, { method: "POST", json: { ...form, locale } });
        return;
      } catch (err) {
        if (err instanceof ApiError || delay > 0) {
          sent.delete(slug);
          changed();
          if (err instanceof ApiError && err.code === "too_many") {
            alerts.warning({ id, title: i18n.t("alerts.correctionTooMany"), message: i18n.t("alerts.correctionTooManyBody") });
            return;
          }
          if (err instanceof ApiError && (err.code === "invalid_correction" || err.status === 404)) {
            alerts.error({ id, title: i18n.t("alerts.correctionRefused"), message: i18n.t("alerts.correctionRefusedBody", { product: productName }) });
            return;
          }
          if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "correction" } });
          alerts.error({
            id,
            title: i18n.t("alerts.correctionFailed"),
            message: i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody"),
            action: { label: i18n.t("alerts.retry"), onPress: () => sendCorrection(api, slug, form, locale, productName) },
          });
          return;
        }
      }
    }
  };
  void send();
}
