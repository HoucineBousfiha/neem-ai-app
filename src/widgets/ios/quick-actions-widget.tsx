import { AccessoryWidgetBackground, HStack, Image, Label, Link, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  aspectRatio,
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
  resizable,
  shapes,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type { QuickActionsConfiguration, QuickActionsWidgetProps } from "./types";

/**
 * Quick Actions: Neem AI and Scan, on their own (no routine needed). The medium size has both side
 * by side. A small widget and the Lock Screen allow a single tap target, so those show one action,
 * chosen by long-pressing the widget ("Scan a product" by default). Lock Screen widgets are drawn
 * by the system in its own tint, so they use shapes and symbols only, never the brand colors.
 */
const QuickActionsWidget = (props: QuickActionsWidgetProps, environment: WidgetEnvironment<QuickActionsConfiguration>) => {
  "widget";
  const family = environment.widgetFamily;
  const dark = environment.colorScheme === "dark";
  const fallback = dark
    ? { canvas: "#0B110E", card: "#18221D", heading: "#F1ECE0", muted: "#A7B0AA", mark: "#8FB898", brand: "#2C744E", onBrand: "#F7F2E8" }
    : { canvas: "#F7F2E8", card: "#FCF9F2", heading: "#0B3A24", muted: "#475569", mark: "#1C683E", brand: "#1F6B40", onBrand: "#F7F2E8" };
  const c = props.colors ? (dark ? props.colors.dark : props.colors.light) : fallback;
  const rtl = !!props.rtl;
  const ordered = <T,>(items: T[]) => (rtl ? items.slice().reverse() : items);
  const labels = props.labels ?? { assistant: "", askNeem: "", scan: "", scanProduct: "" };
  const urls = props.urls ?? { assistant: "neemaiapp://widget/assistant", scan: "neemaiapp://widget/scan" };

  const scanAction = { icon: "barcode.viewfinder", short: labels.scan, long: labels.scanProduct, url: urls.scan };
  const assistantAction = { icon: "leaf.fill", short: labels.assistant, long: labels.askNeem, url: urls.assistant };
  const chosen = environment.configuration?.action === "assistant" ? assistantAction : scanAction;

  if (family === "accessoryCircular") {
    return (
      <ZStack modifiers={[widgetURL(chosen.url)]}>
        <AccessoryWidgetBackground />
        <Image systemName={chosen.icon as "leaf"} size={22} />
      </ZStack>
    );
  }
  if (family === "accessoryInline") {
    return <Label title={chosen.long || "Neem"} systemImage={chosen.icon as "leaf"} modifiers={[widgetURL(chosen.url)]} />;
  }
  if (family === "accessoryRectangular") {
    return (
      <HStack spacing={8} modifiers={[widgetURL(chosen.url)]}>
        {ordered([
          <ZStack key="icon" modifiers={[frame({ width: 36, height: 36 })]}>
            <AccessoryWidgetBackground />
            <Image systemName={chosen.icon as "leaf"} size={18} />
          </ZStack>,
          <VStack key="text" alignment={rtl ? "trailing" : "leading"} spacing={0}>
            <Text modifiers={[font({ size: 13, weight: "semibold" })]}>Neem</Text>
            <Text modifiers={[font({ size: 13 }), lineLimit(2)]}>{chosen.long}</Text>
          </VStack>,
          <Spacer key="spacer" minLength={0} />,
        ])}
      </HStack>
    );
  }

  const canvas = containerBackground(c.canvas, "widget");
  // The Neem symbol marks Ask Neem: cream on the forest tile and on the dark canvas, forest on cream.
  const logoOn = (forest: boolean) => (props.logo ? (forest || dark ? props.logo.dark : props.logo.light) : "");

  const tile = (action: typeof scanAction, primary: boolean) => (
    <VStack
      alignment={rtl ? "trailing" : "leading"}
      spacing={0}
      modifiers={[
        padding({ all: 12 }),
        frame({ maxWidth: 10000, maxHeight: 10000, alignment: rtl ? "topTrailing" : "topLeading" }),
        background(primary ? c.brand : c.card, shapes.roundedRectangle({ cornerRadius: 20, roundedCornerStyle: "continuous" })),
      ]}
    >
      {action === assistantAction && logoOn(primary) ? (
        <Image uiImage={logoOn(primary)} modifiers={[resizable(), aspectRatio({ contentMode: "fit" }), frame({ width: 28, height: 28 })]} />
      ) : (
        <Image systemName={action.icon as "leaf"} size={22} color={primary ? c.onBrand : c.mark} />
      )}
      <Spacer />
      <Text modifiers={[font({ size: 15, weight: "semibold", design: "serif" }), foregroundStyle(primary ? c.onBrand : c.heading), lineLimit(2)]}>{action.long}</Text>
    </VStack>
  );

  if (family === "systemSmall") {
    return (
      <VStack modifiers={[canvas, widgetURL(chosen.url)]}>
        {tile(chosen, true)}
      </VStack>
    );
  }

  return (
    <HStack spacing={10} modifiers={[canvas]}>
      {ordered([
        <Link key="assistant" destination={assistantAction.url}>
          {tile(assistantAction, false)}
        </Link>,
        <Link key="scan" destination={scanAction.url}>
          {tile(scanAction, true)}
        </Link>,
      ])}
    </HStack>
  );
};

export default createWidget<QuickActionsWidgetProps, QuickActionsConfiguration>("NeemQuickActions", QuickActionsWidget);
