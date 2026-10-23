"use no memo";
// The widget tree is read as plain data (react-native-android-widget calls these functions itself),
// so the React Compiler must leave this file alone.

import {
  type ColorProp,
  FlexWidget,
  ImageWidget,
  type ImageWidgetSource,
  OverlapWidget,
  SvgWidget,
  TextWidget,
  type WidgetInfo,
  type WidgetRepresentation,
} from "react-native-android-widget";

import { type WidgetColors, widgetColors } from "@/lib/widgets/colors";
import { readPendingFile, readSnapshotFile } from "@/lib/widgets/files";
import { routineView, type RoutineStepView, type WidgetSnapshot, widgetUrl } from "@/lib/widgets/model";
import { fill, formatWidgetDate, formatWidgetDay, isRtl, type WidgetLanguage, widgetLanguage, type WidgetStrings, widgetStrings } from "@/lib/widgets/strings";

import { icon, type IconName } from "./icons";

/** Widget names: app.json's react-native-android-widget entries use the same ones. */
export const ANDROID_WIDGETS = { routine: "NeemRoutine", quickActions: "NeemQuickActions", simulations: "NeemSimulations" } as const;

/** Click action of a step's tick (handled in the background, see task-handler.ts). */
export const TOGGLE_STEP = "TOGGLE_STEP";

// Bundled by the plugin (app.json `fonts`), named after their files.
const SERIF = "PlayfairDisplay_600SemiBold";
const SANS = "Inter_400Regular";
const SANS_MEDIUM = "Inter_500Medium";

// The theme's hex and rgba() colors, in the library's color type.
type Palette = { [K in keyof WidgetColors]: ColorProp };

type Layout = {
  c: Palette;
  s: WidgetStrings;
  language: WidgetLanguage;
  /** The app is in Arabic: text sits on the right. */
  rtl: boolean;
  /**
   * Rows run the other way round from how the launcher lays them out. Android mirrors widget rows
   * itself when the phone is in a right-to-left language; Neem's language can differ from the phone's.
   */
  mirror: boolean;
  width: number;
  height: number;
  /** The Neem symbol for this color scheme (a local file), or null until downloaded. */
  logo: string | null;
  /** The cream symbol, for the forest tile. */
  logoOnForest: string | null;
  /** Signed out: the leaf photo behind the welcome for this color scheme, or null until downloaded. */
  backdrop: string | null;
};

const RTL_LOCALES = /^(ar|fa|he|iw|ur)\b/;
const phoneIsRtl = () => RTL_LOCALES.test(Intl.DateTimeFormat().resolvedOptions().locale);

const ordered = (l: Layout, items: React.JSX.Element[]) => (l.mirror ? [...items].reverse() : items);
/** The app's start side, in the launcher's relative gravity. */
const start = (l: Layout) => (l.mirror ? "flex-end" : "flex-start");
const open = (uri: string) => ({ clickAction: "OPEN_URI", clickActionData: { uri } });
// Files are supported at runtime (BitmapFactory.decodeFile); the type only lists remote sources.
const file = (uri: string) => uri as ImageWidgetSource;

function Label({ l, text, size, color, font = SANS, lines = 1 }: { l: Layout; text: string; size: number; color: ColorProp; font?: string; lines?: number }) {
  return (
    <TextWidget
      text={text}
      maxLines={lines}
      truncate="END"
      style={{ width: "match_parent", fontSize: size, color, fontFamily: font, textAlign: l.rtl ? "right" : "left" }}
    />
  );
}

/** The Neem symbol; the line leaf until its file is downloaded. */
function Logo({ l, size, onForest = false }: { l: Layout; size: number; onForest?: boolean }) {
  const uri = onForest ? l.logoOnForest : l.logo;
  return uri ? (
    <ImageWidget image={file(uri)} imageWidth={size} imageHeight={size} resizeMode="contain" />
  ) : (
    <Icon name="leaf" color={onForest ? l.c.onBrand : l.c.mark} size={size} />
  );
}

function Icon({ name, color, size, onColor }: { name: IconName; color: string; size: number; onColor?: string }) {
  return <SvgWidget svg={icon(name, color, onColor)} style={{ width: size, height: size }} />;
}

/** A secondary (card) or primary (forest) capsule that opens `uri`. */
function Capsule({ l, iconName, text, uri, primary = false }: { l: Layout; iconName: IconName | null; text: string; uri: string; primary?: boolean }) {
  const ink = primary ? l.c.onBrand : l.c.heading;
  return (
    <FlexWidget
      {...open(uri)}
      accessibilityLabel={text}
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexGap: 5,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: primary ? l.c.brand : l.c.card,
        ...(primary ? {} : { borderWidth: 1, borderColor: l.c.rim }),
      }}
    >
      {ordered(l, [
        iconName ? (
          <Icon key="icon" name={iconName} color={primary ? l.c.onBrand : l.c.mark} size={13} />
        ) : (
          <Logo key="icon" l={l} size={15} onForest={primary} />
        ),
        <TextWidget key="text" text={text} maxLines={1} truncate="END" style={{ fontSize: 12, color: ink, fontFamily: SANS_MEDIUM }} />,
      ])}
    </FlexWidget>
  );
}

/** A widget that only has something to say (signed out, nothing yet, out of date), opening `uri`. */
function Message({ l, title, body, uri }: { l: Layout; title: string; body: string; uri: string }) {
  return (
    <FlexWidget
      {...open(uri)}
      style={{
        width: "match_parent",
        height: "match_parent",
        backgroundColor: l.c.canvas,
        borderRadius: 22,
        padding: 16,
        flexDirection: "column",
        alignItems: start(l),
        justifyContent: "space-between",
      }}
    >
      <Logo l={l} size={26} />
      <FlexWidget style={{ width: "match_parent", flexDirection: "column", flexGap: 2 }}>
        <Label l={l} text={title} size={16} color={l.c.heading} font={SERIF} lines={2} />
        <Label l={l} text={body} size={12} color={l.c.muted} lines={3} />
      </FlexWidget>
    </FlexWidget>
  );
}

// ---- Signed out -----------------------------------------------------------------------------------

/** Sign in (forest, with its arrow) or Discover Neem (a light glass capsule). */
function WelcomePill({ l, text, uri, primary, small }: { l: Layout; text: string; uri: string; primary: boolean; small: boolean }) {
  const { c } = l;
  return (
    <FlexWidget
      {...open(uri)}
      accessibilityLabel={text}
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexGap: 6,
        paddingHorizontal: small ? 12 : 14,
        paddingVertical: small ? 7 : 8,
        borderRadius: 999,
        backgroundColor: primary ? c.brand : c.card,
        ...(primary ? {} : { borderWidth: 1, borderColor: c.rim }),
      }}
    >
      {ordered(l, [
        <TextWidget key="text" text={text} maxLines={1} truncate="END" style={{ fontSize: small ? 12 : 13, color: primary ? c.onBrand : c.heading, fontFamily: SANS_MEDIUM }} />,
        ...(primary ? [<Icon key="arrow" name={l.rtl ? "arrowLeft" : "arrowRight"} color={c.onBrand} size={small ? 12 : 13} />] : []),
      ])}
    </FlexWidget>
  );
}

/**
 * Signed out (or never signed in): the widget welcomes the user over the leaf photo, sunlit or at
 * night, and offers Sign in, with Discover Neem where there's room and what Neem does on a tall
 * widget. A one-row widget is a single Sign in line.
 */
function Welcome({ l, title, body }: { l: Layout; title: string; body: string }) {
  const { c, s } = l;
  const signIn = widgetUrl({ kind: "signin" });
  // Discover opens the app, which shows its welcome when signed out.
  const discover = widgetUrl({ kind: "home" });
  const oneRow = l.height < 100;
  const compact = !oneRow && (l.width < 200 || l.height < 150);
  const large = l.width >= 250 && l.height >= 280;
  // The words sit on the start side at the bottom; the leaves hang on the other side at the top.
  const scrim = { from: c.veil, to: c.veilClear, orientation: oneRow ? (l.rtl ? "RIGHT_LEFT" : "LEFT_RIGHT") : l.rtl ? "BR_TL" : "BL_TR" } as const;
  const fill = { width: "match_parent", height: "match_parent", borderRadius: 22 } as const;

  const content = oneRow ? (
    <FlexWidget style={{ ...fill, flexDirection: "row", alignItems: "center", flexGap: 8, paddingHorizontal: 14 }}>
      {ordered(l, [
        <Logo key="logo" l={l} size={22} />,
        <FlexWidget key="text" style={{ flex: 1 }}>
          <Label l={l} text={s.signInToNeem} size={14} color={c.heading} font={SANS_MEDIUM} />
        </FlexWidget>,
        <Icon key="arrow" name={l.rtl ? "arrowLeft" : "arrowRight"} color={c.mark} size={16} />,
      ])}
    </FlexWidget>
  ) : (
    <FlexWidget style={{ ...fill, flexDirection: "column", justifyContent: "space-between", padding: 16 }}>
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", justifyContent: start(l) }}>
        <FlexWidget style={{ flexDirection: "row", alignItems: "center", flexGap: 6 }}>
          {ordered(l, [
            <Logo key="logo" l={l} size={22} />,
            <TextWidget key="name" text="Neem" style={{ fontSize: 15, color: c.heading, fontFamily: SERIF }} />,
          ])}
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ width: "match_parent", flexDirection: "column", flexGap: compact ? 6 : 8 }}>
        <Label l={l} text={title} size={compact ? 16 : large ? 24 : 20} color={c.heading} font={SERIF} lines={compact ? 3 : 2} />
        {compact ? <FlexWidget style={{ height: 0 }} /> : <Label l={l} text={body} size={13} color={c.muted} lines={2} />}
        {large ? (
          <FlexWidget style={{ width: "match_parent", flexDirection: "column", flexGap: 8, paddingVertical: 6 }}>
            {(
              [
                ["checkCircle", s.featureRoutine],
                ["sparkles", s.featureSimulations],
                ["chat", s.featureAssistant],
              ] as const
            ).map(([name, text]) => (
              <FlexWidget key={name} style={{ width: "match_parent", flexDirection: "row", alignItems: "center", flexGap: 10 }}>
                {ordered(l, [
                  <FlexWidget
                    key="icon"
                    style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.card, borderWidth: 1, borderColor: c.rim, alignItems: "center", justifyContent: "center" }}
                  >
                    <Icon name={name} color={c.mark} size={15} />
                  </FlexWidget>,
                  <FlexWidget key="text" style={{ flex: 1 }}>
                    <Label l={l} text={text} size={14} color={c.text} font={SANS_MEDIUM} />
                  </FlexWidget>,
                ])}
              </FlexWidget>
            ))}
          </FlexWidget>
        ) : (
          <FlexWidget style={{ height: 0 }} />
        )}
        <FlexWidget style={{ width: "match_parent", flexDirection: "row", justifyContent: start(l), flexGap: 8, marginTop: compact ? 2 : 4 }}>
          {ordered(l, [
            <WelcomePill key="signIn" l={l} text={s.signIn} uri={signIn} primary small={compact} />,
            ...(compact ? [] : [<WelcomePill key="discover" l={l} text={s.discover} uri={discover} primary={false} small={false} />]),
          ])}
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );

  return (
    // A small widget is one tap target: the whole widget signs in.
    <OverlapWidget {...open(compact || oneRow ? signIn : discover)} style={{ ...fill, backgroundColor: c.canvas, overflow: "hidden" }}>
      {l.backdrop ? (
        <ImageWidget image={file(l.backdrop)} imageWidth={l.width} imageHeight={l.height} radius={22} resizeMode="cover" />
      ) : (
        // Until the photo is downloaded: a soft glow where the leaves would hang.
        <FlexWidget style={{ ...fill, backgroundGradient: { from: c.studio, to: c.canvas, orientation: l.rtl ? "TL_BR" : "TR_BL" } }} />
      )}
      <FlexWidget style={{ ...fill, backgroundGradient: scrim }} />
      {content}
    </OverlapWidget>
  );
}

// ---- Daily Routine --------------------------------------------------------------------------------

function StepRow({ l, step, compact }: { l: Layout; step: RoutineStepView; compact: boolean }) {
  const { c, s } = l;
  const thumb = 32;
  const photo = step.image ? (
    <ImageWidget key="photo" image={file(step.image)} imageWidth={thumb} imageHeight={thumb} radius={9} resizeMode="cover" />
  ) : (
    <FlexWidget key="photo" style={{ width: thumb, height: thumb, borderRadius: 9, backgroundColor: c.studio, alignItems: "center", justifyContent: "center" }}>
      <Icon name="drop" color={c.accent} size={14} />
    </FlexWidget>
  );
  const items = [
    <FlexWidget
      key="tick"
      clickAction={TOGGLE_STEP}
      clickActionData={{ key: step.key, done: step.done }}
      accessibilityLabel={fill(step.done ? s.markNotDone : s.markDone, { name: step.name })}
      style={{ padding: 6 }}
    >
      {step.done ? <Icon name="check" color={c.mark} onColor={c.canvas} size={22} /> : <Icon name="circle" color={c.subtle} size={22} />}
    </FlexWidget>,
    ...(compact ? [] : [photo]),
    <FlexWidget key="text" {...open(widgetUrl({ kind: "routine", routineId: step.routineId }))} style={{ flex: 1, flexDirection: "column" }}>
      <Label l={l} text={step.name} size={13} color={step.done ? c.muted : c.text} font={SANS_MEDIUM} />
      {!compact && step.brand ? <Label l={l} text={step.brand} size={11} color={c.muted} /> : <FlexWidget style={{ height: 0 }} />}
    </FlexWidget>,
  ];
  return <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center", flexGap: 6 }}>{ordered(l, items)}</FlexWidget>;
}

function RoutineWidget({ l, snapshot, ticks }: { l: Layout; snapshot: WidgetSnapshot | null; ticks: Record<string, boolean> }) {
  const { c, s } = l;
  const view = routineView(snapshot, new Date(), ticks);
  const home = widgetUrl({ kind: "home" });
  switch (view.state) {
    case "signedOut":
      return <Welcome l={l} title={s.signedOutTitle} body={s.signedOutBody} />;
    case "noRoutine":
      return <Message l={l} title={s.noRoutineTitle} body={s.noRoutineBody} uri={home} />;
    case "stale":
      return <Message l={l} title={s.staleTitle} body={s.staleBody} uri={home} />;
    case "rest":
      return <Message l={l} title={s.restTitle} body={s.restBody} uri={home} />;
  }

  const compact = l.width < 200;
  // Tasks come first: the actions only join once a 4×2 widget is stretched taller.
  const withActions = !compact && l.height >= 220;
  // Padding ~28dp, header and progress ~48dp with their gaps, the actions ~44dp; each task row ~42dp.
  const rows = Math.max(1, Math.min(6, Math.floor((l.height - 28 - 48 - (withActions ? 44 : 0)) / 42)));
  // The next tasks first, so a tick never hides what's left; then the ticked ones, while they fit.
  const shown = [...view.steps.filter((step) => !step.done), ...view.steps.filter((step) => step.done)].slice(0, rows);
  const hidden = view.total - shown.length;
  const allDone = view.done === view.total;

  return (
    <FlexWidget
      style={{
        width: "match_parent",
        height: "match_parent",
        backgroundColor: c.canvas,
        borderRadius: 22,
        padding: 14,
        flexDirection: "column",
        flexGap: 6,
      }}
    >
      <FlexWidget {...open(home)} style={{ width: "match_parent", flexDirection: "row", alignItems: "center", flexGap: 6 }}>
        {ordered(l, [
          <Logo key="icon" l={l} size={18} />,
          <FlexWidget key="title" style={{ flex: 1 }}>
            <Label l={l} text={view.slot === "morning" ? s.morning : s.evening} size={15} color={c.heading} font={SERIF} />
          </FlexWidget>,
          ...(compact
            ? []
            : [<TextWidget key="date" text={formatWidgetDay(view.date, l.language)} maxLines={1} style={{ fontSize: 11, color: c.muted, fontFamily: SANS }} />]),
        ])}
      </FlexWidget>
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center", flexGap: 5 }}>
        {ordered(l, [
          <Icon key="slot" name={view.slot === "morning" ? "sun" : "moon"} color={c.warm} size={12} />,
          <FlexWidget key="progress" style={{ flex: 1 }}>
            <Label
              l={l}
              text={allDone ? s.allDone : fill(s.progress, { done: view.done, total: view.total })}
              size={11}
              color={allDone ? c.mark : c.muted}
              font={SANS_MEDIUM}
            />
          </FlexWidget>,
          ...(hidden > 0 ? [<TextWidget key="more" text={fill(s.more, { count: hidden })} style={{ fontSize: 11, color: c.muted, fontFamily: SANS }} />] : []),
        ])}
      </FlexWidget>
      {shown.map((step) => (
        <StepRow key={step.key} l={l} step={step} compact={compact} />
      ))}
      {withActions ? (
        <FlexWidget style={{ width: "match_parent", flexDirection: "row", justifyContent: start(l), flexGap: 8, marginTop: 2 }}>
          {ordered(l, [
            <Capsule key="assistant" l={l} iconName={null} text={s.assistant} uri={widgetUrl({ kind: "assistant" })} />,
            <Capsule key="scan" l={l} iconName="scan" text={s.scan} uri={widgetUrl({ kind: "scan" })} />,
          ])}
        </FlexWidget>
      ) : null}
    </FlexWidget>
  );
}

// ---- Quick Actions --------------------------------------------------------------------------------

/**
 * Neem AI and Scan side by side: tiles with the icon above the words when there's room, compact
 * capsules on a one-row widget (and on the lock screen of the phones that allow widgets there).
 */
function QuickActionsWidget({ l, snapshot }: { l: Layout; snapshot: WidgetSnapshot | null }) {
  const { c, s } = l;
  if (!snapshot?.userId) return <Welcome l={l} title={s.signedOutActionsTitle} body={s.signedOutActionsBody} />;
  const tall = l.height >= 100;
  const tile = (key: string, iconName: IconName | null, text: string, uri: string, primary: boolean) => (
    <FlexWidget
      key={key}
      {...open(uri)}
      accessibilityLabel={text}
      style={{
        flex: 1,
        height: "match_parent",
        backgroundColor: primary ? c.brand : c.card,
        borderRadius: tall ? 20 : 999,
        padding: tall ? 12 : 8,
        flexDirection: tall ? "column" : "row",
        alignItems: tall ? start(l) : "center",
        justifyContent: tall ? "space-between" : "center",
        flexGap: 6,
        ...(primary ? {} : { borderWidth: 1, borderColor: c.rim }),
      }}
    >
      {iconName ? (
        <Icon name={iconName} color={primary ? c.onBrand : c.mark} size={tall ? 24 : 18} />
      ) : (
        <Logo l={l} size={tall ? 28 : 20} onForest={primary} />
      )}
      <TextWidget
        text={text}
        maxLines={tall ? 2 : 1}
        truncate="END"
        style={{
          ...(tall ? { width: "match_parent" as const } : {}),
          fontSize: tall ? 15 : 13,
          color: primary ? c.onBrand : c.heading,
          fontFamily: tall ? SERIF : SANS_MEDIUM,
          textAlign: l.rtl ? "right" : "left",
        }}
      />
    </FlexWidget>
  );
  return (
    <FlexWidget
      style={{ width: "match_parent", height: "match_parent", backgroundColor: c.canvas, borderRadius: 24, padding: 6, flexDirection: "row", flexGap: 6 }}
    >
      {ordered(l, [
        tile("assistant", null, tall ? s.askNeem : s.assistant, widgetUrl({ kind: "assistant" }), false),
        tile("scan", "scan", tall ? s.scanProduct : s.scan, widgetUrl({ kind: "scan" }), true),
      ])}
    </FlexWidget>
  );
}

// ---- Simulations & Report -------------------------------------------------------------------------

function Face({ l, uri, width }: { l: Layout; uri: string | null; width: number }) {
  const height = Math.round(width * 1.2);
  return uri ? (
    <ImageWidget image={file(uri)} imageWidth={width} imageHeight={height} radius={12} resizeMode="cover" />
  ) : (
    <FlexWidget style={{ width, height, borderRadius: 12, backgroundColor: l.c.studio, alignItems: "center", justifyContent: "center" }}>
      <Icon name="person" color={l.c.muted} size={16} />
    </FlexWidget>
  );
}

function SimulationsWidget({ l, snapshot }: { l: Layout; snapshot: WidgetSnapshot | null }) {
  const { c, s } = l;
  if (!snapshot?.userId) return <Welcome l={l} title={s.signedOutSimulationsTitle} body={s.signedOutSimulationsBody} />;
  const [latest, earlier] = snapshot.simulations;
  if (!latest) return <Message l={l} title={s.noSimulationsTitle} body={s.noSimulationsBody} uri={widgetUrl({ kind: "scan" })} />;

  const compact = l.width < 240;
  const face = compact ? 40 : 46;
  const product = [latest.productBrand, latest.productName].filter(Boolean).join(" ");
  return (
    <FlexWidget
      style={{ width: "match_parent", height: "match_parent", backgroundColor: c.canvas, borderRadius: 22, padding: 14, flexDirection: "column", justifyContent: "space-between" }}
    >
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", flexGap: 12 }}>
        {ordered(l, [
          <FlexWidget key="picture" {...open(widgetUrl({ kind: "simulation", simulationId: latest.id }))} style={{ flexDirection: "row", flexGap: 2 }}>
            {ordered(l, [<Face key="before" l={l} uri={latest.before} width={face} />, <Face key="after" l={l} uri={latest.after} width={face} />])}
          </FlexWidget>,
          <FlexWidget key="details" style={{ flex: 1, flexDirection: "column", flexGap: 2 }}>
            <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center", flexGap: 5 }}>
              {ordered(l, [
                <Logo key="logo" l={l} size={18} />,
                <FlexWidget key="title" style={{ flex: 1 }}>
                  <Label l={l} text={s.simulationsTitle} size={15} color={c.heading} font={SERIF} />
                </FlexWidget>,
              ])}
            </FlexWidget>
            <Label l={l} text={product} size={12} color={c.text} font={SANS_MEDIUM} />
            <Label l={l} text={formatWidgetDate(latest.createdAt, l.language)} size={11} color={c.muted} />
            {/* Simulations are always labelled as AI illustrations, as in the app. */}
            <FlexWidget style={{ width: "match_parent", flexDirection: "row", justifyContent: start(l) }}>
              <TextWidget
                text={s.aiIllustration}
                style={{ fontSize: 9, color: c.warm, fontFamily: SANS_MEDIUM, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: c.rim }}
              />
            </FlexWidget>
            {earlier && !compact ? (
              <FlexWidget
                {...open(widgetUrl({ kind: "simulation", simulationId: earlier.id }))}
                style={{ width: "match_parent", flexDirection: "row", justifyContent: start(l), alignItems: "center", flexGap: 4 }}
              >
                {ordered(l, [
                  earlier.after ? (
                    <ImageWidget key="thumb" image={file(earlier.after)} imageWidth={16} imageHeight={16} radius={8} resizeMode="cover" />
                  ) : (
                    <Icon key="thumb" name="history" color={c.muted} size={12} />
                  ),
                  <TextWidget key="label" text={s.earlier} style={{ fontSize: 11, color: c.muted, fontFamily: SANS }} />,
                ])}
              </FlexWidget>
            ) : null}
          </FlexWidget>,
        ])}
      </FlexWidget>
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", justifyContent: start(l), flexGap: 8 }}>
        {ordered(l, [
          <Capsule key="report" l={l} iconName="report" text={compact ? s.report : s.downloadReport} uri={widgetUrl({ kind: "report" })} primary />,
          <Capsule key="history" l={l} iconName="history" text={s.viewHistory} uri={widgetUrl({ kind: "history" })} />,
        ])}
      </FlexWidget>
    </FlexWidget>
  );
}

// ---- Entry ----------------------------------------------------------------------------------------

/** Draws one of Neem's widgets from the snapshot the app last wrote, in light and dark. */
export function renderNeemWidget(name: string, info: Pick<WidgetInfo, "width" | "height">): WidgetRepresentation {
  const snapshot = readSnapshotFile();
  const pending = readPendingFile();
  // Only the snapshot's own account's unsent ticks.
  const ticks = snapshot?.userId && pending?.userId === snapshot.userId ? pending.ticks : {};
  const language = widgetLanguage();
  const rtl = isRtl(language);
  const base = { s: widgetStrings(language), language, rtl, mirror: rtl !== phoneIsRtl(), width: info.width, height: info.height };
  const logo = snapshot?.logo;
  // The backdrop crop closest to the widget's shape (drawn to cover, so a near match is enough).
  const ratio = info.width / Math.max(1, info.height);
  const backdrop = snapshot?.backdrop?.[ratio >= 1.5 ? "wide" : ratio < 0.97 ? "tall" : "square"];
  const draw = (c: WidgetColors, dark: boolean) => {
    const l: Layout = {
      ...base,
      c: c as Palette,
      logo: (dark ? logo?.dark : logo?.light) ?? null,
      logoOnForest: logo?.dark ?? null,
      backdrop: (dark ? backdrop?.dark : backdrop?.light) ?? null,
    };
    if (name === ANDROID_WIDGETS.quickActions) return <QuickActionsWidget l={l} snapshot={snapshot} />;
    if (name === ANDROID_WIDGETS.simulations) return <SimulationsWidget l={l} snapshot={snapshot} />;
    return <RoutineWidget l={l} snapshot={snapshot} ticks={ticks} />;
  };
  return { light: draw(widgetColors.light, false), dark: draw(widgetColors.dark, true) };
}
