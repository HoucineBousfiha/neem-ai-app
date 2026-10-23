import { AccessoryWidgetBackground, HStack, Image, Label, Link, Rectangle, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  aspectRatio,
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  multilineTextAlignment,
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
    ? { canvas: "#0B110E", card: "#18221D", heading: "#F1ECE0", text: "#F5F3EC", muted: "#A7B0AA", mark: "#8FB898", brand: "#2C744E", onBrand: "#F7F2E8", studio: "#1E2622", veil: "rgba(11, 17, 14, 0.92)", veilClear: "rgba(11, 17, 14, 0)" }
    : { canvas: "#F7F2E8", card: "#FCF9F2", heading: "#0B3A24", text: "#1F2937", muted: "#475569", mark: "#1C683E", brand: "#1F6B40", onBrand: "#F7F2E8", studio: "#EFE9DE", veil: "rgba(247, 242, 232, 0.86)", veilClear: "rgba(247, 242, 232, 0)" };
  const c = props.colors ? (dark ? props.colors.dark : props.colors.light) : fallback;
  const rtl = !!props.rtl;
  const ordered = <T,>(items: T[]) => (rtl ? items.slice().reverse() : items);
  const labels = props.labels ?? { assistant: "", askNeem: "", scan: "", scanProduct: "" };
  const urls = props.urls ?? { assistant: "neemaiapp://widget/assistant", scan: "neemaiapp://widget/scan" };

  const scanAction = { icon: "barcode.viewfinder", short: labels.scan, long: labels.scanProduct, url: urls.scan };
  const assistantAction = { icon: "leaf.fill", short: labels.assistant, long: labels.askNeem, url: urls.assistant };
  const welcome = props.welcome;
  // Signed out, the Lock Screen variants sign in instead.
  const chosen = welcome
    ? { icon: "leaf.fill", short: welcome.signIn, long: welcome.short, url: welcome.urls.signIn }
    : environment.configuration?.action === "assistant"
      ? assistantAction
      : scanAction;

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

  // Signed out (or never signed in): a welcome over the leaf photo, sunlit or at night, with Sign in.
  // Written out the same in the three Neem widgets, since widget code can't share helpers.
  if (welcome) {
    const compact = family === "systemSmall";
    const large = family === "systemLarge";
    const start = rtl ? "trailing" : "leading";
    // Cropped to this widget's shape, so stretching it to fit doesn't distort it.
    const backdrop = welcome.backdrop[compact ? "square" : large ? "tall" : "wide"];
    const photo = dark ? backdrop.dark : backdrop.light;
    const symbol = props.logo ? (dark ? props.logo.dark : props.logo.light) : "";
    const glass = { type: "material", material: "regular" } as const;
    const pill = (key: string, label: string, url: string, primary: boolean) => {
      const content = (
        <HStack
          spacing={6}
          modifiers={[padding({ horizontal: compact ? 12 : 14, vertical: compact ? 7 : 8 }), background(primary ? c.brand : glass, shapes.capsule())]}
        >
          {ordered([
            <Text key="label" modifiers={[font({ size: compact ? 12 : 13, weight: "semibold" }), foregroundStyle(primary ? c.onBrand : c.heading), lineLimit(1)]}>
              {label}
            </Text>,
            ...(primary ? [<Image key="arrow" systemName={rtl ? "arrow.left" : "arrow.right"} size={compact ? 10 : 11} color={c.onBrand} />] : []),
          ])}
        </HStack>
      );
      // A small widget is one tap target: the whole widget signs in.
      return compact ? (
        <ZStack key={key}>{content}</ZStack>
      ) : (
        <Link key={key} destination={url}>
          {content}
        </Link>
      );
    };
    return (
      <ZStack modifiers={[containerBackground(c.canvas, "widget"), widgetURL(compact ? welcome.urls.signIn : welcome.urls.discover)]}>
        {photo ? (
          // Stretched to the widget: a photo cropped to fill would grow the stack past the widget's edges.
          <Image uiImage={photo} modifiers={[resizable(), frame({ maxWidth: 10000, maxHeight: 10000 })]} />
        ) : (
          // Until the photo is downloaded: a soft glow where the leaves would hang.
          <Rectangle
            modifiers={[foregroundStyle({ type: "radialGradient", colors: [c.studio, c.canvas], center: { x: rtl ? 0 : 1, y: 0 }, startRadius: 0, endRadius: 280 })]}
          />
        )}
        {/* The scrim: the canvas under the words (bottom, start side), clear over the leaves. */}
        <Rectangle
          modifiers={[foregroundStyle({ type: "linearGradient", colors: [c.veil, c.veilClear], startPoint: { x: rtl ? 1 : 0, y: 1 }, endPoint: { x: rtl ? 0 : 1, y: 0 } })]}
        />
        <VStack
          alignment={start}
          spacing={compact ? 6 : 8}
          modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: rtl ? "topTrailing" : "topLeading" }), padding({ all: 16 })]}
        >
          <HStack spacing={6}>
            {ordered([
              symbol ? (
                <Image key="mark" uiImage={symbol} modifiers={[resizable(), aspectRatio({ contentMode: "fit" }), frame({ width: 22, height: 22 })]} />
              ) : (
                <Image key="mark" systemName="leaf.fill" size={17} color={c.mark} />
              ),
              <Text key="name" modifiers={[font({ size: 15, weight: "semibold", design: "serif" }), foregroundStyle(c.heading)]}>
                Neem
              </Text>,
            ])}
          </HStack>
          <Spacer minLength={0} />
          <Text
            modifiers={[font({ size: compact ? 17 : large ? 26 : 21, weight: "semibold", design: "serif" }), foregroundStyle(c.heading), multilineTextAlignment(start), lineLimit(compact ? 3 : 2)]}
          >
            {welcome.title}
          </Text>
          {compact ? null : (
            <Text modifiers={[font({ size: 13 }), foregroundStyle(c.muted), multilineTextAlignment(start), lineLimit(2)]}>{welcome.body}</Text>
          )}
          {large ? (
            <VStack alignment={start} spacing={8} modifiers={[padding({ vertical: 6 })]}>
              {welcome.features.map((feature) => (
                <HStack key={feature.icon} spacing={10}>
                  {ordered([
                    <ZStack key="icon" modifiers={[frame({ width: 30, height: 30 }), background(glass, shapes.circle())]}>
                      <Image systemName={feature.icon as "leaf"} size={13} color={c.mark} />
                    </ZStack>,
                    <Text key="label" modifiers={[font({ size: 14, weight: "medium" }), foregroundStyle(c.text), lineLimit(1)]}>
                      {feature.label}
                    </Text>,
                  ])}
                </HStack>
              ))}
            </VStack>
          ) : null}
          <HStack spacing={8} modifiers={[padding({ top: compact ? 2 : 4 })]}>
            {ordered([
              pill("signIn", welcome.signIn, welcome.urls.signIn, true),
              ...(compact ? [] : [pill("discover", welcome.discover, welcome.urls.discover, false)]),
            ])}
          </HStack>
        </VStack>
      </ZStack>
    );
  }

  // Content margins are off (app.json), so the welcome's photo can run to the edges; the tiles keep
  // the system's 16pt margins themselves.
  const canvas = containerBackground(c.canvas, "widget");
  const margins = padding({ all: 16 });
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
      <VStack modifiers={[canvas, margins, widgetURL(chosen.url)]}>
        {tile(chosen, true)}
      </VStack>
    );
  }

  return (
    <HStack spacing={10} modifiers={[canvas, margins]}>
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
