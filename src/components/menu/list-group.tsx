import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Children, Fragment, type ReactNode } from "react";
import { I18nManager, Pressable, StyleSheet, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useThemeColors } from "@/theme/colors";

/** A glass card of rows, with hairline dividers between them and an optional title above. */
export function ListGroup({ title, children }: { title?: string; children: ReactNode }) {
  const rows = Children.toArray(children);

  return (
    <View className="mt-7">
      {title && (
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.3}
          className="mb-2.5 px-2 text-left font-sans-semibold text-[13px] uppercase tracking-[0.6px] text-foreground-muted"
        >
          {title}
        </Text>
      )}
      <GlassSurface radius={24} className="overflow-hidden">
        {rows.map((row, i) => (
          <Fragment key={i}>
            {/* A divider View, not a border: side borders don't flip in RTL here. */}
            {i > 0 && <View className="mx-4 bg-border" style={{ height: StyleSheet.hairlineWidth }} />}
            {row}
          </Fragment>
        ))}
      </GlassSurface>
    </View>
  );
}

/**
 * One row in a ListGroup: a tinted icon (or a custom leading element), a label with an optional
 * hint, and a chevron. `soon` marks a row whose destination isn't built yet: it shows a badge and
 * can't be tapped. Without `onPress` the row is informational: no chevron, and `trailing` (e.g. a
 * status pill) shows at the end instead. `control` is an interactive element at the end (a picker,
 * a switch) that handles its own taps; the row around it isn't tappable.
 */
export function ListRow({
  icon,
  leading,
  label,
  hint,
  onPress,
  soon,
  soonLabel,
  trailing,
  control,
  badge,
}: {
  icon?: SymbolViewProps["name"];
  leading?: ReactNode;
  label: string;
  hint?: string;
  onPress?: () => void;
  soon?: boolean;
  soonLabel?: string;
  trailing?: ReactNode;
  control?: ReactNode;
  /** A count before the chevron (e.g. unread notifications); hidden at 0. */
  badge?: number;
}) {
  const colors = useThemeColors();
  const informational = !onPress && !soon && !control;

  return (
    <Pressable
      accessible={informational ? true : control ? false : undefined}
      accessibilityRole={informational ? "text" : control ? undefined : "button"}
      accessibilityLabel={soon && soonLabel ? `${label}, ${soonLabel}` : undefined}
      accessibilityState={informational || control ? undefined : { disabled: soon }}
      disabled={soon || informational || !!control}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className={`min-h-[60px] flex-row items-center gap-3.5 px-4 py-3 ${pressed ? "bg-heading/5" : ""}`}
        >
          {leading ?? (
            icon && (
              <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-accent/25 dark:bg-accent/40">
                <SymbolView name={icon} size={17} tintColor={colors.mark} />
              </View>
            )
          )}

          <View className="flex-1" style={{ opacity: soon ? 0.6 : 1 }}>
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[16px] text-heading">
              {label}
            </Text>
            {hint && (
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted"
              >
                {hint}
              </Text>
            )}
          </View>

          {control ?? (soon ? (
            <View className="rounded-full bg-accent/25 px-2.5 py-1 dark:bg-accent/40">
              <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[12px] text-mark">
                {soonLabel}
              </Text>
            </View>
          ) : informational ? (
            trailing
          ) : (
            <View className="flex-row items-center gap-2">
              {!!badge && (
                <View
                  className="h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5"
                  style={{ experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }}
                >
                  <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[12px] text-on-brand">
                    {badge > 99 ? "99+" : badge}
                  </Text>
                </View>
              )}
              <SymbolView
                name={{ ios: "chevron.right", android: "chevron_right" }}
                size={14}
                weight="semibold"
                tintColor={colors.foregroundMuted}
                style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
              />
            </View>
          ))}
        </View>
      )}
    </Pressable>
  );
}
