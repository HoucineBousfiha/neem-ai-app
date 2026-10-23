import { widgetColors } from "@/lib/widgets/colors";
import { routineView, type WidgetLogo, type WidgetSnapshot, widgetUrl } from "@/lib/widgets/model";
import { fill, formatWidgetDate, formatWidgetDay, isRtl, type WidgetLanguage, widgetStrings } from "@/lib/widgets/strings";

import type { QuickActionsWidgetProps, RoutineWidgetProps, SimulationsWidgetProps, WidgetWelcome } from "./types";

const logoProps = (logo: WidgetLogo | undefined) => ({ light: logo?.light ?? "", dark: logo?.dark ?? "" });

const urls = {
  home: widgetUrl({ kind: "home" }),
  signIn: widgetUrl({ kind: "signin" }),
  assistant: widgetUrl({ kind: "assistant" }),
  scan: widgetUrl({ kind: "scan" }),
  history: widgetUrl({ kind: "history" }),
  report: widgetUrl({ kind: "report" }),
};

/** Signed out: the widget's welcome (its own title and line), null when signed in. */
function welcomeProps(snapshot: WidgetSnapshot, language: WidgetLanguage, widget: "routine" | "actions" | "simulations"): WidgetWelcome | null {
  if (snapshot.userId !== null) return null;
  const s = widgetStrings(language);
  const copy = {
    routine: { title: s.signedOutTitle, body: s.signedOutBody },
    actions: { title: s.signedOutActionsTitle, body: s.signedOutActionsBody },
    simulations: { title: s.signedOutSimulationsTitle, body: s.signedOutSimulationsBody },
  }[widget];
  return {
    ...copy,
    signIn: s.signIn,
    discover: s.discover,
    short: s.signInToNeem,
    features: [
      { icon: "checkmark.circle", label: s.featureRoutine },
      { icon: "sparkles", label: s.featureSimulations },
      { icon: "bubble.left.and.text.bubble.right", label: s.featureAssistant },
    ],
    backdrop: {
      square: logoProps(snapshot.backdrop?.square),
      wide: logoProps(snapshot.backdrop?.wide),
      tall: logoProps(snapshot.backdrop?.tall),
    },
    // Discover opens the app, which shows its welcome when signed out.
    urls: { signIn: urls.signIn, discover: urls.home },
  };
}

/** The Daily Routine widget at `at` (one timeline entry), with the widget's unsent ticks on top. */
export function routineProps(
  snapshot: WidgetSnapshot,
  at: Date,
  ticks: Record<string, boolean>,
  language: WidgetLanguage,
): RoutineWidgetProps {
  const s = widgetStrings(language);
  const view = routineView(snapshot, at, ticks);
  const base = {
    logo: logoProps(snapshot.logo),
    welcome: welcomeProps(snapshot, language, "routine"),
    userId: snapshot.userId,
    rtl: isRtl(language),
    colors: widgetColors,
    slot: "morning" as const,
    steps: [],
    done: {},
    // Kept in every entry, so they are read back whichever entry is showing.
    toggled: ticks,
    labels: { progress: s.progress, allDone: s.allDone, assistant: s.assistant, scan: s.scan, more: s.more },
    urls: { open: urls.home, assistant: urls.assistant, scan: urls.scan },
  };
  switch (view.state) {
    case "signedOut":
      return { ...base, state: view.state, title: s.signedOutTitle, body: s.signedOutBody };
    case "noRoutine":
      return { ...base, state: view.state, title: s.noRoutineTitle, body: s.noRoutineBody };
    case "stale":
      return { ...base, state: view.state, title: s.staleTitle, body: s.staleBody };
    case "rest":
      return { ...base, state: view.state, title: s.restTitle, body: s.restBody };
    case "steps":
      return {
        ...base,
        state: view.state,
        slot: view.slot,
        title: view.slot === "morning" ? s.morning : s.evening,
        body: formatWidgetDay(view.date, language),
        steps: view.steps.map((step) => ({
          key: step.key,
          name: step.name,
          brand: step.brand ?? "",
          image: step.image ?? "",
          url: widgetUrl({ kind: "routine", routineId: step.routineId }),
          markDone: fill(s.markDone, { name: step.name }),
          markNotDone: fill(s.markNotDone, { name: step.name }),
        })),
        done: Object.fromEntries(view.steps.map((step) => [step.key, step.done])),
      };
  }
}

export function quickActionsProps(snapshot: WidgetSnapshot, language: WidgetLanguage): QuickActionsWidgetProps {
  const s = widgetStrings(language);
  return {
    logo: logoProps(snapshot.logo),
    welcome: welcomeProps(snapshot, language, "actions"),
    rtl: isRtl(language),
    colors: widgetColors,
    labels: { assistant: s.assistant, askNeem: s.askNeem, scan: s.scan, scanProduct: s.scanProduct },
    urls: { assistant: urls.assistant, scan: urls.scan },
  };
}

const productLabel = (simulation: WidgetSnapshot["simulations"][number]) =>
  [simulation.productBrand, simulation.productName].filter(Boolean).join(" ");

export function simulationsProps(snapshot: WidgetSnapshot, language: WidgetLanguage): SimulationsWidgetProps {
  const s = widgetStrings(language);
  const [latest, earlier] = snapshot.simulations;
  const signedOut = snapshot.userId === null;
  return {
    logo: logoProps(snapshot.logo),
    welcome: welcomeProps(snapshot, language, "simulations"),
    state: signedOut ? "signedOut" : latest ? "ready" : "empty",
    rtl: isRtl(language),
    colors: widgetColors,
    title: signedOut ? s.signedOutTitle : latest ? s.simulationsTitle : s.noSimulationsTitle,
    body: signedOut ? s.signedOutBody : s.noSimulationsBody,
    latest: latest
      ? {
          product: productLabel(latest),
          date: formatWidgetDate(latest.createdAt, language),
          before: latest.before ?? "",
          after: latest.after ?? "",
          url: widgetUrl({ kind: "simulation", simulationId: latest.id }),
        }
      : null,
    earlier: earlier ? { after: earlier.after ?? "", url: widgetUrl({ kind: "simulation", simulationId: earlier.id }) } : null,
    labels: {
      ai: s.aiIllustration,
      day0: s.day0,
      day90: s.day90,
      viewHistory: s.viewHistory,
      downloadReport: s.downloadReport,
      report: s.report,
      earlier: s.earlier,
    },
    urls: { open: signedOut ? urls.home : widgetUrl({ kind: "scan" }), history: urls.history, report: urls.report },
  };
}
