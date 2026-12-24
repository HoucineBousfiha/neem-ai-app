import { requireOptionalNativeModule } from "expo";
import { getLocales } from "expo-localization";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Keyboard, Linking, Platform } from "react-native";
import { type SharedValue, useSharedValue } from "react-native-reanimated";

import { currentLanguage, type Language } from "@/i18n";
import { readPreferences, writePreferences } from "@/lib/preferences";
import { alerts } from "@/lib/alerts";

type SpeechModule = typeof import("expo-speech-recognition")["ExpoSpeechRecognitionModule"];
type Subscription = { remove: () => void };

/**
 * The speech recognition module, or null on a build made before it was added (the assistant tab
 * loads at startup, so a top-level import would crash the app there). Looked up without throwing.
 */
function speechModule(): SpeechModule | null {
  if (!requireOptionalNativeModule("ExpoSpeechRecognition")) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("expo-speech-recognition") as typeof import("expo-speech-recognition")).ExpoSpeechRecognitionModule ?? null;
}

/** The languages the user can speak in, whatever the app's language. */
export const VOICE_LANGUAGES = ["en", "fr", "ar"] as const satisfies readonly Language[];
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number];
const isVoiceLanguage = (value: unknown): value is VoiceLanguage => VOICE_LANGUAGES.some((l) => l === value);

// A spoken message stops on its own after this long (assistant messages are short).
const MAX_LISTEN_MS = 60_000;
// After Done or Cancel, the engine's end is waited for at most this long.
const END_GRACE_MS = 3_000;
// The speech engines' default region for each language, when the phone's own isn't supported.
const DEFAULT_LOCALE: Record<VoiceLanguage, string> = { en: "en-US", fr: "fr-FR", ar: "ar-SA" };

const same = (a: string, b: string) => a.toLowerCase().replace("_", "-") === b.toLowerCase().replace("_", "-");
const languageOf = (tag: string) => tag.toLowerCase().split(/[-_]/)[0];

/**
 * How to listen for `language`: the phone's region if the engine has it (else the default), on the
 * device when it's installed there (the audio never leaves the phone), and on Android 14+ with every
 * voice language installed, Google's automatic switch between them, so mixing languages just works.
 */
async function recognitionSetup(module: SpeechModule, language: VoiceLanguage) {
  const region = getLocales()[0]?.regionCode;
  const fallback = DEFAULT_LOCALE[language];
  const preferred = region ? `${language}-${region}` : fallback;
  try {
    const { locales, installedLocales } = await module.getSupportedLocales({});
    const locale = locales.some((l) => same(l, preferred)) ? preferred : fallback;
    const onDevice = module.supportsOnDeviceRecognition() && installedLocales.some((l) => same(l, locale));
    // One installed locale per voice language; the switch fails when a language's model is missing.
    const installed = VOICE_LANGUAGES.map((l) => installedLocales.find((tag) => languageOf(tag) === l));
    const autoSwitch = Platform.OS === "android" && Number(Platform.Version) >= 34 && installed.every(Boolean) ? (installed as string[]) : null;
    return { locale, onDevice, autoSwitch };
  } catch {
    return { locale: fallback, onDevice: false, autoSwitch: null };
  }
}

/** The language voice input starts in: the one last spoken in, else the app's. */
function initialVoiceLanguage(): VoiceLanguage {
  const saved = readPreferences().voiceLanguage;
  return isVoiceLanguage(saved) ? saved : currentLanguage();
}

export type DictationStatus = "idle" | "listening" | "stopping";

/**
 * Voice input: speech turned into text on the phone (Apple's or Google's speech recognition, on the
 * device when the language is installed there), with the live transcript and the microphone level
 * for a waveform. The spoken language is chosen apart from the app's (English, French or Arabic,
 * remembered; switching mid-sentence keeps what was already said). `start` asks for permission the
 * first time. Whenever listening ends (Done, the time limit, the engine's own end), `onResult` gets
 * what was said, unless it was cancelled. Nothing is recorded or sent anywhere by Neem.
 */
export function useDictation(onResult: (text: string) => void) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<DictationStatus>("idle");
  const [transcript, setTranscript] = useState("");
  const [language, setLanguage] = useState<VoiceLanguage>(initialVoiceLanguage);
  /** The microphone level, 0 (silent) to 1 (loud), for the waveform. */
  const level: SharedValue<number> = useSharedValue(0);
  const subscriptions = useRef<Subscription[]>([]);
  const committed = useRef("");
  const interim = useRef("");
  const cancelled = useRef(false);
  const handler = useRef(onResult);
  useEffect(() => {
    handler.current = onResult;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(false);
  // The engine was started (until then there is no end event to wait for).
  const started = useRef(false);
  // A language picked mid-sentence: the engine's end restarts it in that language instead of finishing.
  const restartIn = useRef<VoiceLanguage | null>(null);
  const languageRef = useRef(language);
  const finishRef = useRef<(() => void) | null>(null);

  const text = () => `${committed.current} ${interim.current}`.replace(/\s+/g, " ").trim();

  const teardown = useCallback(() => {
    subscriptions.current.forEach((s) => s.remove());
    subscriptions.current = [];
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    active.current = false;
    started.current = false;
    restartIn.current = null;
    finishRef.current = null;
    level.set(0);
  }, [level]);

  // Leaving the screen mid-sentence drops it.
  useEffect(
    () => () => {
      if (active.current) speechModule()?.abort();
      teardown();
    },
    [teardown],
  );

  const settingsAlert = useCallback(
    (title: string, body: string) =>
      alerts.warning({
        id: "voice",
        title,
        message: body,
        action: { label: t("assistant.voice.openSettings"), onPress: () => void Linking.openSettings() },
      }),
    [t],
  );

  /** Makes sure the microphone (and on iOS, speech recognition) may be used; asks the first time. */
  const permitted = useCallback(
    async (module: SpeechModule) => {
      const current = await module.getPermissionsAsync();
      if (current.granted) return true;
      const asked = current.canAskAgain ? await module.requestPermissionsAsync() : current;
      if (asked.granted) return true;
      settingsAlert(t("assistant.voice.permissionTitle"), t("assistant.voice.permissionBody"));
      return false;
    },
    [settingsAlert, t],
  );

  /** Starts (or restarts) the engine in `voice`. */
  const launch = useCallback(async (module: SpeechModule, voice: VoiceLanguage) => {
    const { locale, onDevice, autoSwitch } = await recognitionSetup(module, voice);
    // Done or Cancel was tapped before the engine started: the session is already closed.
    if (!active.current) return;
    started.current = true;
    module.start({
      lang: locale,
      interimResults: true,
      continuous: true,
      requiresOnDeviceRecognition: onDevice,
      addsPunctuation: true,
      iosTaskHint: "dictation",
      volumeChangeEventOptions: { enabled: true, intervalMillis: 70 },
      ...(autoSwitch && {
        androidIntentOptions: {
          EXTRA_ENABLE_LANGUAGE_SWITCH: "balanced",
          EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES: autoSwitch,
          EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES: autoSwitch,
        },
      }),
    });
  }, []);

  const start = useCallback(async () => {
    if (active.current) return;
    const module = speechModule();
    if (!module) {
      alerts.warning({ id: "voice", title: t("assistant.voice.unavailableTitle"), message: t("assistant.voice.rebuild") });
      return;
    }
    if (!(await permitted(module))) return;
    if (!module.isRecognitionAvailable()) {
      settingsAlert(t("assistant.voice.unavailableTitle"), Platform.OS === "ios" ? t("assistant.voice.unavailableIos") : t("assistant.voice.unavailableAndroid"));
      return;
    }

    Keyboard.dismiss();
    committed.current = "";
    interim.current = "";
    cancelled.current = false;
    setTranscript("");
    active.current = true;
    setStatus("listening");

    const finishWith = () => {
      if (!active.current) return;
      const result = cancelled.current ? "" : text();
      teardown();
      setStatus("idle");
      setTranscript("");
      if (result) handler.current(result);
    };
    subscriptions.current = [
      module.addListener("result", (event) => {
        const said = event.results[0]?.transcript ?? "";
        // A final result closes one stretch of speech (Android sends one per pause); the next starts fresh.
        if (event.isFinal) {
          committed.current = `${committed.current} ${said}`;
          interim.current = "";
        } else {
          interim.current = said;
        }
        setTranscript(text());
      }),
      module.addListener("volumechange", (event) => {
        // -2 to 10, below 0 inaudible.
        level.set(Math.max(0, Math.min(1, event.value / 10)));
      }),
      // Android's automatic switch heard another voice language: the pill follows it.
      module.addListener("languagedetection", (event) => {
        const detected = languageOf(event.detectedLanguage);
        if (isVoiceLanguage(detected) && event.confidence >= 0.8 && detected !== languageRef.current) {
          languageRef.current = detected;
          setLanguage(detected);
          writePreferences({ voiceLanguage: detected });
        }
      }),
      module.addListener("error", (event) => {
        // Cancelling, a language switch, or silence needs no message; the rest explain what to do.
        if (event.error === "aborted" || event.error === "no-speech" || event.error === "speech-timeout") return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          settingsAlert(t("assistant.voice.permissionTitle"), t("assistant.voice.permissionBody"));
        } else if (event.error === "language-not-supported") {
          alerts.warning({ id: "voice", title: t("assistant.voice.unavailableTitle"), message: t("assistant.voice.languageBody") });
        } else if (event.error === "network") {
          alerts.error({ id: "voice", title: t("assistant.voice.unavailableTitle"), message: t("assistant.voice.networkBody") });
        } else {
          console.warn("Voice input failed:", event.error, event.message);
        }
      }),
      // Always the last event, after a stop, an error or the engine's own end.
      module.addListener("end", () => {
        const next = restartIn.current;
        if (next && active.current && !cancelled.current) {
          // A language switch: carry on in the new language, keeping what was said.
          restartIn.current = null;
          started.current = false;
          void launch(module, next).catch((err) => {
            console.warn("Voice input couldn't restart:", err);
            finishWith();
          });
          return;
        }
        finishWith();
      }),
    ];
    finishRef.current = finishWith;

    try {
      await launch(module, languageRef.current);
      timer.current = setTimeout(() => module.stop(), MAX_LISTEN_MS);
    } catch (err) {
      console.warn("Voice input couldn't start:", err);
      teardown();
      setStatus("idle");
    }
  }, [launch, level, permitted, settingsAlert, t, teardown]);

  /** Closes the session once the engine has ended, or after a grace period if it never says so. */
  const endSoon = useCallback(() => {
    if (!started.current) {
      finishRef.current?.();
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => finishRef.current?.(), END_GRACE_MS);
  }, []);

  /** Stops listening; what was said goes to `onResult` once the engine has its final words. */
  const finish = useCallback(() => {
    if (!active.current) return;
    restartIn.current = null;
    setStatus("stopping");
    if (started.current) speechModule()?.stop();
    endSoon();
  }, [endSoon]);

  /** Stops listening and drops what was said. */
  const cancel = useCallback(() => {
    if (!active.current) return;
    cancelled.current = true;
    restartIn.current = null;
    if (started.current) speechModule()?.abort();
    endSoon();
  }, [endSoon]);

  /** The language to speak in; while listening, carries on in it, keeping what was already said. */
  const chooseLanguage = useCallback((next: VoiceLanguage) => {
    if (next === languageRef.current) return;
    languageRef.current = next;
    setLanguage(next);
    writePreferences({ voiceLanguage: next });
    if (!active.current || !started.current) return;
    // What was heard so far stays; the engine restarts in the new language once it has stopped.
    committed.current = text();
    interim.current = "";
    restartIn.current = next;
    speechModule()?.abort();
  }, []);

  return { status, transcript, level, language, chooseLanguage, start, finish, cancel };
}
