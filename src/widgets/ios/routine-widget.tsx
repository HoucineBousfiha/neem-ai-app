import { Button, HStack, Image, Link, Rectangle, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  clipShape,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  multilineTextAlignment,
  padding,
  resizable,
  aspectRatio,
  background,
  shapes,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type { RoutineWidgetProps, RoutineWidgetStep } from "./types";

/**
 * Daily Routine (Home Screen, small to large): the time of day's tasks with their product photos,
 * progress, and a tick per task (iOS 17+). A tick changes the widget at once and is kept in its
 * timeline until the app sends it to the server (src/lib/widgets/sync.ts). Medium and large add
 * Neem AI and Scan. Everything is mirrored by hand in Arabic: the widget extension lays out left to
 * right whatever the app's language.
 */
const RoutineWidget = (props: RoutineWidgetProps, environment: WidgetEnvironment) => {
  "widget";
  const family = environment.widgetFamily;
  const dark = environment.colorScheme === "dark";
  // Until the app's first sync (and in the widget gallery) there are no props: the theme's own
  // canvas and marks, and the Neem leaf.
  const fallback = dark
    ? { canvas: "#0B110E", card: "#18221D", heading: "#F1ECE0", text: "#F5F3EC", muted: "#A7B0AA", subtle: "#78847D", mark: "#8FB898", brand: "#2C744E", onBrand: "#F7F2E8", accent: "#2E6B4F", warm: "#C48D5C", studio: "#1E2622", rim: "rgba(255, 255, 255, 0.14)", veil: "rgba(11, 17, 14, 0.92)", veilClear: "rgba(11, 17, 14, 0)" }
    : { canvas: "#F7F2E8", card: "#FCF9F2", heading: "#0B3A24", text: "#1F2937", muted: "#475569", subtle: "#94A3B8", mark: "#1C683E", brand: "#1F6B40", onBrand: "#F7F2E8", accent: "#A7C4A0", warm: "#8B5A2B", studio: "#EFE9DE", rim: "rgba(15, 81, 50, 0.10)", veil: "rgba(247, 242, 232, 0.86)", veilClear: "rgba(247, 242, 232, 0)" };
  const c = props.colors ? (dark ? props.colors.dark : props.colors.light) : fallback;
  const rtl = !!props.rtl;
  const align = rtl ? "trailing" : "leading";
  const ordered = <T,>(items: T[]) => (rtl ? items.slice().reverse() : items);
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: rtl ? "topTrailing" : "topLeading" });
  const canvas = containerBackground(c.canvas, "widget");
  // Content margins are off (app.json), so the welcome's photo can run to the edges; the other
  // layouts keep the system's 16pt margins themselves.
  const margins = padding({ all: 16 });
  const small = family === "systemSmall";
  // The Neem symbol, forest on cream and cream on the dark canvas; the SF leaf until it's downloaded.
  const logo = props.logo ? (dark ? props.logo.dark : props.logo.light) : "";
  const mark = (size: number, key = "logo") =>
    logo ? (
      <Image key={key} uiImage={logo} modifiers={[resizable(), aspectRatio({ contentMode: "fit" }), frame({ width: size, height: size })]} />
    ) : (
      <Image key={key} systemName="leaf.fill" size={size * 0.8} color={c.mark} />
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
      <VStack spacing={6} modifiers={[canvas, widgetURL("neemaiapp://widget/home")]}>
        <Image systemName="leaf.fill" size={26} color={c.mark} />
        <Text modifiers={[font({ size: 17, weight: "semibold", design: "serif" }), foregroundStyle(c.heading)]}>Neem</Text>
      </VStack>
    );
  }

  const action = (systemName: string | null, label: string, url: string) => (
    <Link destination={url}>
      <HStack spacing={5} modifiers={[padding({ horizontal: 10, vertical: 6 }), background(c.card, shapes.capsule())]}>
        {ordered([
          systemName ? <Image key="icon" systemName={systemName as "leaf"} size={12} color={c.mark} /> : mark(14, "icon"),
          <Text key="label" modifiers={[font({ size: 12, weight: "medium" }), foregroundStyle(c.heading), lineLimit(1)]}>
            {label}
          </Text>,
        ])}
      </HStack>
    </Link>
  );
  const actions = (
    <HStack spacing={8}>
      {ordered([
        <ZStack key="assistant">{action(null, props.labels.assistant, props.urls.assistant)}</ZStack>,
        <ZStack key="scan">{action("barcode.viewfinder", props.labels.scan, props.urls.scan)}</ZStack>,
        <Spacer key="spacer" />,
      ])}
    </HStack>
  );

  if (props.state !== "steps") {
    return (
      <VStack alignment={align} spacing={6} modifiers={[canvas, fill, margins, widgetURL(props.urls.open)]}>
        {mark(26)}
        <Spacer />
        <Text modifiers={[font({ size: small ? 15 : 17, weight: "semibold", design: "serif" }), foregroundStyle(c.heading), multilineTextAlignment(align), lineLimit(2)]}>
          {props.title}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(c.muted), multilineTextAlignment(align), lineLimit(3)]}>{props.body}</Text>
        {!small && props.state !== "signedOut" ? actions : null}
      </VStack>
    );
  }

  const done = props.done ?? {};
  const total = props.steps.length;
  const doneCount = props.steps.filter((step) => done[step.key]).length;
  const progress = props.labels.progress.replace("{{done}}", String(doneCount)).replace("{{total}}", String(total));
  // The next tasks first, so a tick never hides what's left; then the ticked ones, while they fit.
  const rows = small ? 2 : family === "systemMedium" ? 3 : 6;
  const ordering = props.steps.filter((step) => !done[step.key]).concat(props.steps.filter((step) => done[step.key]));
  const shown = ordering.slice(0, rows);
  const hidden = total - shown.length;
  const thumb = small ? 0 : family === "systemMedium" ? 30 : 38;

  const tick = (step: RoutineWidgetStep) => {
    const isDone = !!done[step.key];
    return (
      <Button
        key="tick"
        target={step.key}
        onPress={() => ({ done: { ...props.done, [step.key]: !isDone }, toggled: { ...props.toggled, [step.key]: !isDone } })}
        modifiers={[buttonStyle("plain"), accessibilityLabel(isDone ? step.markNotDone : step.markDone)]}
      >
        <Image systemName={isDone ? "checkmark.circle.fill" : "circle"} size={small ? 18 : 22} color={isDone ? c.mark : c.subtle} />
      </Button>
    );
  };

  const photo = (step: RoutineWidgetStep) =>
    step.image ? (
      <Image key="photo" uiImage={step.image} modifiers={[resizable(), aspectRatio({ contentMode: "fill" }), frame({ width: thumb, height: thumb }), background(c.studio), clipShape("roundedRectangle", 9)]} />
    ) : (
      <ZStack key="photo" modifiers={[frame({ width: thumb, height: thumb }), background(c.studio, shapes.roundedRectangle({ cornerRadius: 9 }))]}>
        <Image systemName="drop.fill" size={thumb * 0.4} color={c.accent} />
      </ZStack>
    );

  const label = (step: RoutineWidgetStep, isDone: boolean) => (
    <VStack key="label" alignment={align} spacing={1}>
      <Text modifiers={[font({ size: small ? 12 : 13, weight: "medium" }), foregroundStyle(isDone ? c.muted : c.text), lineLimit(1), multilineTextAlignment(align)]}>
        {step.name}
      </Text>
      {!small && step.brand ? (
        <Text modifiers={[font({ size: 11 }), foregroundStyle(c.muted), lineLimit(1), multilineTextAlignment(align)]}>{step.brand}</Text>
      ) : null}
    </VStack>
  );

  const row = (step: RoutineWidgetStep) => {
    const isDone = !!done[step.key];
    // Small widgets take one link for the whole widget, so only the tick is its own target there.
    const body = small ? (
      label(step, isDone)
    ) : (
      <Link key="link" destination={step.url}>
        <HStack spacing={8}>{ordered([photo(step), label(step, isDone), <Spacer key="spacer" minLength={0} />])}</HStack>
      </Link>
    );
    return (
      <HStack key={step.key} spacing={small ? 6 : 8}>
        {ordered([tick(step), <ZStack key="body">{body}</ZStack>, ...(small ? [<Spacer key="spacer" minLength={0} />] : [])])}
      </HStack>
    );
  };

  const header = (
    <HStack spacing={5}>
      {ordered([
        mark(small ? 18 : 20, "icon"),
        <Text key="title" modifiers={[font({ size: small ? 13 : 15, weight: "semibold", design: "serif" }), foregroundStyle(c.heading), lineLimit(1)]}>
          {props.title}
        </Text>,
        <Spacer key="spacer" />,
        ...(small
          ? []
          : [
              <Text key="date" modifiers={[font({ size: 11 }), foregroundStyle(c.muted), lineLimit(1)]}>
                {props.body}
              </Text>,
            ]),
      ])}
    </HStack>
  );

  const allDone = doneCount === total;
  const status = (
    <HStack spacing={5}>
      {ordered([
        <Image key="slot" systemName={props.slot === "morning" ? "sun.max.fill" : "moon.stars.fill"} size={11} color={c.warm} />,
        <Text key="progress" modifiers={[font({ size: 11, weight: "medium" }), foregroundStyle(allDone ? c.mark : c.muted), lineLimit(1)]}>
          {allDone ? props.labels.allDone : progress}
        </Text>,
        <Spacer key="spacer" />,
        ...(hidden > 0
          ? [
              <Text key="more" modifiers={[font({ size: 11 }), foregroundStyle(c.muted)]}>
                {props.labels.more.replace("{{count}}", String(hidden))}
              </Text>,
            ]
          : []),
      ])}
    </HStack>
  );

  return (
    <VStack alignment={align} spacing={small ? 6 : 8} modifiers={[canvas, fill, margins, ...(small ? [widgetURL(props.urls.open)] : [])]}>
      {header}
      {status}
      {shown.map(row)}
      <Spacer minLength={0} />
      {small ? null : actions}
    </VStack>
  );
};

export default createWidget("NeemRoutine", RoutineWidget);
