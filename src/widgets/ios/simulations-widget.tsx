import { HStack, Image, Link, Rectangle, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  aspectRatio,
  background,
  clipShape,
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

import type { SimulationsWidgetProps } from "./types";

/**
 * AI Skin Simulations & Report: the latest saved simulation (Day 0 and Day 90, labelled as an AI
 * illustration), with Download report and View history on the medium size. The report itself is
 * made in the app (the Skincare Report sheet); the widget only opens it. A small widget has a single
 * tap target, so it opens History.
 */
const SimulationsWidget = (props: SimulationsWidgetProps, environment: WidgetEnvironment) => {
  "widget";
  const family = environment.widgetFamily;
  const dark = environment.colorScheme === "dark";
  const fallback = dark
    ? { canvas: "#0B110E", card: "#18221D", heading: "#F1ECE0", text: "#F5F3EC", muted: "#A7B0AA", mark: "#8FB898", brand: "#2C744E", onBrand: "#F7F2E8", studio: "#1E2622", warm: "#C48D5C", veil: "rgba(11, 17, 14, 0.92)", veilClear: "rgba(11, 17, 14, 0)" }
    : { canvas: "#F7F2E8", card: "#FCF9F2", heading: "#0B3A24", text: "#1F2937", muted: "#475569", mark: "#1C683E", brand: "#1F6B40", onBrand: "#F7F2E8", studio: "#EFE9DE", warm: "#8B5A2B", veil: "rgba(247, 242, 232, 0.86)", veilClear: "rgba(247, 242, 232, 0)" };
  const c = props.colors ? (dark ? props.colors.dark : props.colors.light) : fallback;
  const rtl = !!props.rtl;
  const align = rtl ? "trailing" : "leading";
  const ordered = <T,>(items: T[]) => (rtl ? items.slice().reverse() : items);
  const canvas = containerBackground(c.canvas, "widget");
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: rtl ? "topTrailing" : "topLeading" });
  // Content margins are off (app.json), so the welcome's photo can run to the edges; the other
  // layouts keep the system's 16pt margins themselves.
  const margins = padding({ all: 16 });
  const small = family === "systemSmall";
  // The Neem symbol, forest on cream and cream on the dark canvas; an SF Symbol until it's downloaded.
  const logo = props.logo ? (dark ? props.logo.dark : props.logo.light) : "";
  const mark = (size: number, key = "logo") =>
    logo ? (
      <Image key={key} uiImage={logo} modifiers={[resizable(), aspectRatio({ contentMode: "fit" }), frame({ width: size, height: size })]} />
    ) : (
      <Image key={key} systemName="sparkles" size={size * 0.8} color={c.mark} />
    );

  // Signed out (or never signed in): a welcome over the leaf photo, sunlit or at night, with Sign in.
  // Written out the same in the three Neem widgets, since widget code can't share helpers.
  const welcome = props.welcome;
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

  if (!props.state) {
    return (
      <VStack spacing={6} modifiers={[canvas, widgetURL("neemaiapp://widget/history")]}>
        <Image systemName="sparkles" size={24} color={c.mark} />
        <Text modifiers={[font({ size: 17, weight: "semibold", design: "serif" }), foregroundStyle(c.heading)]}>Neem</Text>
      </VStack>
    );
  }

  if (props.state !== "ready" || !props.latest) {
    return (
      <VStack alignment={align} spacing={6} modifiers={[canvas, fill, margins, widgetURL(props.urls.open)]}>
        {mark(26)}
        <Spacer />
        <Text modifiers={[font({ size: small ? 15 : 17, weight: "semibold", design: "serif" }), foregroundStyle(c.heading), multilineTextAlignment(align), lineLimit(2)]}>
          {props.title}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(c.muted), multilineTextAlignment(align), lineLimit(3)]}>{props.body}</Text>
      </VStack>
    );
  }

  const latest = props.latest;
  const face = (uri: string, size: number, key: string) =>
    uri ? (
      <Image key={key} uiImage={uri} modifiers={[resizable(), aspectRatio({ contentMode: "fill" }), frame({ width: size, height: size * 1.2 }), background(c.studio), clipShape("rectangle")]} />
    ) : (
      <ZStack key={key} modifiers={[frame({ width: size, height: size * 1.2 }), background(c.studio)]}>
        <Image systemName="person.crop.square" size={size * 0.35} color={c.muted} />
      </ZStack>
    );

  // The AI label sits on the image, as on History and the viewer.
  const chip = (
    <Text modifiers={[font({ size: 9, weight: "semibold" }), foregroundStyle(c.heading), padding({ horizontal: 6, vertical: 3 }), background(c.card, shapes.capsule())]}>
      {props.labels.ai}
    </Text>
  );

  if (small) {
    return (
      <VStack alignment={align} spacing={6} modifiers={[canvas, fill, margins, widgetURL(props.urls.history)]}>
        <ZStack alignment={rtl ? "topTrailing" : "topLeading"}>
          <HStack spacing={0} modifiers={[clipShape("roundedRectangle", 14)]}>
            {ordered([face(latest.before, 58, "before"), face(latest.after, 58, "after")])}
          </HStack>
          <ZStack modifiers={[padding({ all: 5 })]}>{chip}</ZStack>
        </ZStack>
        <HStack spacing={4}>
          {ordered([
            mark(14),
            <Text key="product" modifiers={[font({ size: 12, weight: "medium" }), foregroundStyle(c.text), lineLimit(1)]}>
              {latest.product}
            </Text>,
          ])}
        </HStack>
        <Text modifiers={[font({ size: 10 }), foregroundStyle(c.muted), lineLimit(1)]}>{latest.date}</Text>
      </VStack>
    );
  }

  const capsule = (label: string, icon: string, url: string, primary: boolean) => (
    <Link destination={url}>
      <HStack spacing={4} modifiers={[padding({ horizontal: 10, vertical: 6 }), background(primary ? c.brand : c.card, shapes.capsule())]}>
        {ordered([
          <Image key="icon" systemName={icon as "leaf"} size={11} color={primary ? c.onBrand : c.mark} />,
          <Text key="label" modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(primary ? c.onBrand : c.heading), lineLimit(1)]}>
            {label}
          </Text>,
        ])}
      </HStack>
    </Link>
  );

  const picture = (
    <Link key="picture" destination={latest.url}>
      <ZStack alignment={rtl ? "topTrailing" : "topLeading"}>
        <HStack spacing={0} modifiers={[clipShape("roundedRectangle", 14)]}>
          {ordered([face(latest.before, 46, "before"), face(latest.after, 46, "after")])}
        </HStack>
        <ZStack modifiers={[padding({ all: 5 })]}>{chip}</ZStack>
      </ZStack>
    </Link>
  );

  const details = (
    <VStack key="details" alignment={align} spacing={3} modifiers={[fill]}>
      <HStack spacing={5}>
        {ordered([
          mark(18),
          <Text key="title" modifiers={[font({ size: 15, weight: "semibold", design: "serif" }), foregroundStyle(c.heading), lineLimit(1)]}>
            {props.title}
          </Text>,
        ])}
      </HStack>
      <Text modifiers={[font({ size: 12, weight: "medium" }), foregroundStyle(c.text), lineLimit(1), multilineTextAlignment(align)]}>{latest.product}</Text>
      <HStack spacing={6}>
        {ordered([
          <Text key="date" modifiers={[font({ size: 11 }), foregroundStyle(c.muted), lineLimit(1)]}>
            {latest.date}
          </Text>,
          ...(props.earlier
            ? [
                <Link key="earlier" destination={props.earlier.url}>
                  <HStack spacing={4}>
                    {ordered([
                      <Text key="dot" modifiers={[font({ size: 11 }), foregroundStyle(c.muted)]}>
                        ·
                      </Text>,
                      props.earlier.after ? (
                        <Image key="thumb" uiImage={props.earlier.after} modifiers={[resizable(), aspectRatio({ contentMode: "fill" }), frame({ width: 16, height: 16 }), background(c.studio), clipShape("circle")]} />
                      ) : (
                        <Image key="thumb" systemName="clock.arrow.circlepath" size={11} color={c.muted} />
                      ),
                      <Text key="label" modifiers={[font({ size: 11 }), foregroundStyle(c.muted), lineLimit(1)]}>
                        {props.labels.earlier}
                      </Text>,
                    ])}
                  </HStack>
                </Link>,
              ]
            : []),
        ])}
      </HStack>
    </VStack>
  );

  // The actions get the full width, so "Download report" fits in every language.
  return (
    <VStack alignment={align} spacing={10} modifiers={[canvas, fill, margins]}>
      <HStack spacing={12}>{ordered([picture, details])}</HStack>
      <HStack spacing={8}>
        {ordered([
          <ZStack key="report">{capsule(props.labels.downloadReport, "arrow.down.doc", props.urls.report, true)}</ZStack>,
          <ZStack key="history">{capsule(props.labels.viewHistory, "clock.arrow.circlepath", props.urls.history, false)}</ZStack>,
          <Spacer key="spacer" minLength={0} />,
        ])}
      </HStack>
    </VStack>
  );
};

export default createWidget("NeemSimulations", SimulationsWidget);
