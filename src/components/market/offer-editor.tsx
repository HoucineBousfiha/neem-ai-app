import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Switch, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { selectionHaptic } from "@/lib/haptics";
import type { OfferDraft } from "@/lib/marketplace/my-products";
import { promoLine } from "@/lib/marketplace/promotions";
import { checkOfferForm, isMarketLocale, type ListingPromotion, madText, type MarketLocale, parseMadText, parseStockText, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { FieldError, OfferSettings, type PriceLineDraft, PriceLineFields } from "./listing-parts";

type LineDraft = PriceLineDraft & { variantId: string; label: string; sold: boolean; reserved: number };

const linesFrom = (draft: OfferDraft): LineDraft[] =>
  draft.product.variants.map((variant) => {
    const line = draft.offer?.variants.find((item) => item.variantId === variant.id);
    return {
      variantId: variant.id,
      label: variant.label,
      // A new offer starts with every size; an existing one with the sizes it sells.
      sold: draft.offer ? !!line?.active : true,
      price: madText(line?.price ?? null),
      compareAtPrice: madText(line?.compareAtPrice ?? null),
      stock: line ? String(line.stock) : "",
      reserved: line?.reserved ?? 0,
    };
  });

/**
 * The offer form's state, started once from the product and the shop's current offer when they
 * arrive (null until then): every size of the product with whether the shop sells it, its price,
 * former price and stock as typed; on sale or paused; the shop's note. `check` holds the problems and
 * the cleaned offer.
 */
export function useOfferForm(draft: OfferDraft | null, locale: MarketLocale) {
  const [startedFrom, setStartedFrom] = useState<string | null>(null);
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [live, setLive] = useState(true);
  const [note, setNote] = useState("");
  if (draft && startedFrom !== draft.product.slug) {
    setStartedFrom(draft.product.slug);
    setLines(linesFrom(draft));
    setLive(draft.offer ? draft.offer.status !== "paused" : true);
    setNote(draft.offer ? pickLocalized(draft.offer.note, locale) : "");
  }
  const check = checkOfferForm(
    {
      status: live ? "live" : "paused",
      note,
      variants: lines.map((line) => ({
        variantId: line.variantId,
        sold: line.sold,
        price: parseMadText(line.price) ?? Number.NaN,
        compareAtPrice: parseMadText(line.compareAtPrice),
        stock: parseStockText(line.stock),
      })),
    },
    new Set(lines.map((line) => line.variantId)),
  );
  const setLine = (variantId: string, change: Partial<LineDraft>) => setLines((current) => current.map((line) => (line.variantId === variantId ? { ...line, ...change } : line)));
  return { lines, setLine, live, setLive, note, setNote, check };
}

/** The sizes with their price and stock, then on sale / paused and the note. */
export function OfferEditor({ form, showErrors, promotion }: { form: ReturnType<typeof useOfferForm>; showErrors: boolean; promotion: ListingPromotion | null }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const { lines, setLine, check } = form;
  const several = lines.length > 1;
  return (
    <>
      {promotion && (
        <Text maxFontSizeMultiplier={1.3} className="mt-4 px-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
          {t("market.promotions.inOffer", { promo: promoLine(promotion, isMarketLocale(i18n.language) ? i18n.language : "en") })}
        </Text>
      )}
      {lines.map((line) => (
        <GlassSurface key={line.variantId} radius={16} className="mt-4 p-4">
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
                {line.label}
              </Text>
              {line.reserved > 0 && (
                <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[12px] text-foreground-muted">
                  {t("market.listing.reserved", { count: line.reserved })}
                </Text>
              )}
            </View>
            {several && (
              <Switch
                accessibilityLabel={t("market.listing.sellSize", { size: line.label })}
                value={line.sold}
                onValueChange={(sold) => {
                  selectionHaptic();
                  setLine(line.variantId, { sold });
                }}
                trackColor={{ true: colors.brand }}
              />
            )}
          </View>
          {line.sold ? (
            <View className="mt-3.5">
              <PriceLineFields
                line={line}
                onChange={(change) => setLine(line.variantId, change)}
                problem={showErrors ? check.problems[`variant:${line.variantId}`] : undefined}
              />
            </View>
          ) : (
            <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans text-[13px] text-foreground-muted">
              {t("market.listing.notSold")}
            </Text>
          )}
        </GlassSurface>
      ))}
      {showErrors && check.problems.none && <FieldError text={t("market.listing.noSizeError")} />}
      <OfferSettings live={form.live} onLive={form.setLive} note={form.note} onNote={form.setNote} />
      {showErrors && check.problems.note && <FieldError text={t("market.listing.noteError")} />}
    </>
  );
}
