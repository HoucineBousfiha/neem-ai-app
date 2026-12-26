import { randomUUID } from "expo-crypto";
import { File } from "expo-file-system";
import { fetch as expoFetch } from "expo/fetch";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, useWindowDimensions } from "react-native";

import type { ProductScanDto } from "@/lib/server/product-scans";
import type { SimulationDto } from "@/lib/server/simulations";
import type { SkinProfileDto } from "@/lib/server/skin-profiles";
import { currentLanguage } from "@/i18n";
import { ApiError, READING_TIMEOUT_MS, RequestTimeout, timeoutSignal, useApi } from "@/lib/api";
import { sameData } from "@/lib/same-data";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import type { ProductReportIssue } from "@/lib/product-analysis";
import { faceModelSaved } from "@/lib/face-models";
import { imageWidthBucket } from "@/lib/imagekit";
import { usePlus } from "@/lib/purchases";
import type { SkinConcern } from "@/lib/skin-concerns";
import type { ProfileEdit } from "@/lib/skin-profile";
import { requestWidgetRefresh } from "@/lib/widgets/refresh";

export type { ProductScanDto, SimulationDto, SkinProfileDto };

type Api = ReturnType<typeof useApi>;

/**
 * The widths (physical pixels) the app asks the server to sign generated images for: the viewer
 * (drawn wider than the screen) and the thumbnails. Bucketed, so URLs stay identical across screens.
 */
export function useImageWidths() {
  const { width } = useWindowDimensions();
  return { full: imageWidthBucket(width * 1.4), thumb: imageWidthBucket(110) };
}

const widthQuery = (widths: { full: number; thumb: number }) => `w=${widths.full}&t=${widths.thumb}`;

/** The app language the server writes AI text in. */
const locale = () => currentLanguage();

const UPLOAD_TIMEOUT_MS = 60_000;

// ---- Skin profile --------------------------------------------------------------------------------

export async function createSkinProfile(api: Api, description: string, concerns: SkinConcern[]) {
  // The profile is made for the account's face: make sure the one just picked is saved.
  await faceModelSaved(api);
  const response = await api("/api/skin-profiles", {
    method: "POST",
    json: { description, concerns, locale: locale() },
    timeoutMs: READING_TIMEOUT_MS,
  });
  return (await response.json()) as SkinProfileDto;
}

export async function editSkinProfile(api: Api, id: string, edit: ProfileEdit) {
  const response = await api(`/api/skin-profiles/${id}`, { method: "PATCH", json: edit });
  return (await response.json()) as SkinProfileDto;
}

export async function confirmSkinProfile(api: Api, id: string) {
  const response = await api(`/api/skin-profiles/${id}/confirm`, { method: "POST" });
  return (await response.json()) as SkinProfileDto;
}

// The profile confirmed last, while (or after) the confirmation is sent.
let pendingConfirm: { id: string; promise: Promise<unknown> } | null = null;

/**
 * "Scan a product": confirms the profile in the background so the screen moves on at once. Starting
 * the simulation (the step that needs it) waits for it: see profileConfirmed.
 */
export function confirmSkinProfileSoon(api: Api, id: string) {
  const promise = confirmSkinProfile(api, id);
  pendingConfirm = { id, promise };
  promise.catch((err) => console.warn("Confirming the skin profile failed (retried before it's needed):", err));
}

/** Resolves once the last confirmation is on the server; a failed one is sent once more. */
async function profileConfirmed(api: Api) {
  const pending = pendingConfirm;
  if (!pending) return;
  try {
    await pending.promise;
  } catch {
    if (pendingConfirm === pending) {
      const retry = confirmSkinProfile(api, pending.id);
      pendingConfirm = { id: pending.id, promise: retry };
      await retry;
    }
  }
}

/**
 * The latest confirmed profile, or null when the user has never confirmed one. `unconfirmed`: the
 * latest profile at all.
 */
export async function latestSkinProfile(api: Api, unconfirmed = false) {
  // A confirmation still on its way counts: the profile just confirmed is the latest.
  await profileConfirmed(api).catch(() => {});
  try {
    const response = await api(`/api/skin-profiles/latest${unconfirmed ? "?unconfirmed=1" : ""}`);
    return (await response.json()) as SkinProfileDto;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/**
 * The skin profile new simulations start from (the latest confirmed one), reloaded each time the
 * screen comes into focus, so it shows an edit made on another screen. `profile` is null when the
 * user has none yet.
 */
export function useCurrentSkinProfile() {
  const api = useApi();
  const [state, setState] = useState<{ status: "loading" } | { status: "ready"; profile: SkinProfileDto | null } | { status: "error" }>({
    status: "loading",
  });
  // Just described again: the face with the new skin is still being made, so check back for it.
  const facePending = state.status === "ready" && state.profile?.face?.status === "pending";

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const load = () =>
        latestSkinProfile(api)
          .then((profile) => !cancelled && setState((current) => (current.status === "ready" && sameData(current.profile, profile) ? current : { status: "ready", profile })))
          .catch((err) => {
            console.warn("Loading the skin profile failed:", err);
            // Keep what is shown through a passing network error.
            if (!cancelled) setState((current) => (current.status === "ready" ? current : { status: "error" }));
          });
      void load();
      const timer = facePending ? setInterval(() => void load(), 3000) : null;
      return () => {
        cancelled = true;
        if (timer) clearInterval(timer);
      };
    }, [api, facePending]),
  );

  return state;
}

/** Loads one profile; `reload` after an error. */
export function useSkinProfile(id: string | undefined) {
  const api = useApi();
  const [state, setState] = useState<{ id: string; profile: SkinProfileDto } | { id: string; error: true } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api(`/api/skin-profiles/${id}`)
      .then((r) => r.json() as Promise<SkinProfileDto>)
      .then((profile) => !cancelled && setState({ id, profile }))
      .catch((err) => {
        console.warn("Loading the skin profile failed:", err);
        if (!cancelled) setState({ id, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [api, id, attempt]);

  const current = state && state.id === id ? state : null;
  const loaded = current && "profile" in current ? current.profile : null;

  // While the face with the user's skin is being made, check again every few seconds (a failed
  // check keeps what's shown and tries again).
  const facePending = loaded?.face?.status === "pending";
  const loadedKey = loaded ? `${loaded.id}:${JSON.stringify(loaded.concerns)}` : null;
  useEffect(() => {
    if (!id || !facePending) return;
    let cancelled = false;
    const timer = setInterval(() => {
      api(`/api/skin-profiles/${id}`)
        .then((r) => r.json() as Promise<SkinProfileDto>)
        .then((profile) => {
          // Only if it's still the profile shown (an edit may have replaced it meanwhile).
          if (!cancelled)
            setState((prev) =>
              prev && "profile" in prev && `${prev.profile.id}:${JSON.stringify(prev.profile.concerns)}` === `${profile.id}:${JSON.stringify(profile.concerns)}` && !sameData(prev.profile, profile)
                ? { id, profile }
                : prev,
            );
        })
        .catch(() => {});
    }, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [api, id, facePending, loadedKey]);

  return {
    profile: loaded,
    error: !!current && "error" in current,
    reload: () => setAttempt((n) => n + 1),
    replace: (profile: SkinProfileDto) => setState({ id: profile.id, profile }),
  };
}

// ---- Product photo upload and analysis -------------------------------------------------------------------

type UploadAuth = { token: string; expire: number; signature: string; publicKey: string; folder: string };

/**
 * Uploads a product photo straight to ImageKit with server-signed auth, as a private file in the
 * user's folder. Returns the ImageKit file id, which the server checks before reading the photo.
 */
export async function uploadProductPhoto(api: Api, photo: ProductPhoto) {
  const auth = (await (await api("/api/uploads/auth")).json()) as UploadAuth;
  const form = new FormData();
  // Expo's fetch takes files as Blobs; expo-file-system's File is one (RN's { uri } parts are refused).
  form.append("file", new File(photo.uri), "product.jpg");
  form.append("fileName", "product.jpg");
  form.append("publicKey", auth.publicKey);
  form.append("signature", auth.signature);
  form.append("expire", String(auth.expire));
  form.append("token", auth.token);
  form.append("folder", auth.folder);
  form.append("isPrivateFile", "true");
  form.append("useUniqueFileName", "true");
  // A photo of a few MB on a slow connection: a minute, then the usual "check your connection".
  const timeout = timeoutSignal(UPLOAD_TIMEOUT_MS);
  let response: Awaited<ReturnType<typeof expoFetch>>;
  try {
    response = await expoFetch("https://upload.imagekit.io/api/v1/files/upload", { method: "POST", body: form, signal: timeout.signal });
  } catch (err) {
    if (timeout.timedOut()) throw new RequestTimeout("Photo upload timed out");
    throw err;
  } finally {
    timeout.clear();
  }
  if (!response.ok) throw new ApiError(`Photo upload failed: ${response.status}`, response.status, "upload_failed");
  const file = (await response.json()) as { fileId: string };
  return file.fileId;
}

/** Upload-and-read for a new product photo. `requestId` stays the same across retries of one photo. */
export async function analyzeProductPhoto(
  api: Api,
  input: { requestId: string; photo: ProductPhoto; skinProfileId: string | null; thumb: number },
) {
  const fileId = await uploadProductPhoto(api, input.photo);
  const response = await api(`/api/product-scans?t=${input.thumb}`, {
    method: "POST",
    json: { requestId: input.requestId, fileId, skinProfileId: input.skinProfileId, locale: locale() },
    timeoutMs: READING_TIMEOUT_MS,
  });
  return (await response.json()) as ProductScanDto;
}

/** Recovery: add a photo of the ingredient label to a scan. */
export async function addLabelPhoto(api: Api, scanId: string, photo: ProductPhoto, skinProfileId: string | null, thumb: number) {
  const fileId = await uploadProductPhoto(api, photo);
  const response = await api(`/api/product-scans/${scanId}/label?t=${thumb}`, {
    method: "POST",
    json: { fileId, skinProfileId, locale: locale() },
    timeoutMs: READING_TIMEOUT_MS,
  });
  return (await response.json()) as ProductScanDto;
}

/** Recovery: type the product's brand and name. */
export async function enterProductManually(
  api: Api,
  scanId: string,
  input: { brand: string; name: string },
  skinProfileId: string | null,
  thumb: number,
) {
  const response = await api(`/api/product-scans/${scanId}/manual?t=${thumb}`, {
    method: "POST",
    json: { ...input, skinProfileId, locale: locale() },
    timeoutMs: READING_TIMEOUT_MS,
  });
  return (await response.json()) as ProductScanDto;
}

/** Simulate on a listing: the product scan made from a marketplace product's facts (no photo, no reading). */
export async function createListingScan(api: Api, input: { requestId: string; slug: string; thumb: number }) {
  const response = await api(`/api/product-scans/listing?t=${input.thumb}`, {
    method: "POST",
    json: { requestId: input.requestId, slug: input.slug, locale: locale() },
  });
  return (await response.json()) as ProductScanDto;
}

export async function loadScan(api: Api, scanId: string, thumb: number) {
  const response = await api(`/api/product-scans/${scanId}?t=${thumb}`);
  return (await response.json()) as ProductScanDto;
}

export async function scanRelevance(api: Api, scanId: string, skinProfileId: string, thumb: number) {
  const response = await api(`/api/product-scans/${scanId}/relevance?t=${thumb}`, {
    method: "POST",
    json: { skinProfileId, locale: locale() },
    timeoutMs: READING_TIMEOUT_MS,
  });
  return (await response.json()) as ProductScanDto;
}

// ---- Simulations ---------------------------------------------------------------------------------------------

// The latest copy of each simulation the app has received: the next screen to open it draws it at
// once (then refreshes it) instead of waiting for its own first request.
const known = new Map<string, SimulationDto>();
const remember = (simulation: SimulationDto) => {
  // Saved just now (seen while it was being made): the simulations widget shows it.
  if (simulation.savedAt && known.get(simulation.id)?.savedAt === null) requestWidgetRefresh();
  known.set(simulation.id, simulation);
  return simulation;
};

export async function startSimulation(
  api: Api,
  input: { requestId: string; skinProfileId: string; productScanId: string },
  widths: { full: number; thumb: number },
) {
  await Promise.all([faceModelSaved(api), profileConfirmed(api)]);
  const response = await api(`/api/simulations?${widthQuery(widths)}`, {
    method: "POST",
    json: { ...input, locale: locale() },
  });
  return remember((await response.json()) as SimulationDto);
}

export async function retrySimulation(api: Api, id: string, widths: { full: number; thumb: number }) {
  const response = await api(`/api/simulations/${id}/retry?${widthQuery(widths)}`, { method: "POST" });
  return remember((await response.json()) as SimulationDto);
}

/**
 * The routine step is behind the user (routine saved, or skipped): from now on History opens the
 * timeline only. Shown at once (the copy the app keeps says so); the request goes out in the
 * background, once more if it fails (saving a routine records it on the server too).
 */
export function finishRoutineStep(api: Api, id: string) {
  const current = known.get(id);
  if (current) known.set(id, { ...current, routineStepDone: true });
  const send = () => api(`/api/simulations/${id}/routine-step`, { method: "POST" });
  send()
    .catch(() => new Promise((resolve) => setTimeout(resolve, 1500)).then(send))
    .catch((err) => console.warn("Recording the routine step failed:", err));
}

/**
 * "Notify me when it's ready": a push goes to the user's devices when this simulation completes.
 * Resolves false when there is nothing left to wait for (it already finished).
 */
export async function requestReadyNotification(api: Api, id: string) {
  const response = await api(`/api/simulations/${id}/notify`, { method: "POST" });
  return ((await response.json()) as { pending: boolean }).pending;
}

/** The bell turned off again: no push when this simulation is ready. */
export async function cancelReadyNotification(api: Api, id: string) {
  await api(`/api/simulations/${id}/notify`, { method: "DELETE" });
}

/** Neem Plus: generates the free simulation's locked days (Day 30 and 60). */
export async function unlockSimulation(api: Api, id: string, widths: { full: number; thumb: number }) {
  const response = await api(`/api/simulations/${id}/unlock?${widthQuery(widths)}`, { method: "POST" });
  return remember((await response.json()) as SimulationDto);
}

export async function listSimulations(api: Api, which: "saved" | "open", widths: { full: number; thumb: number }) {
  const response = await api(`/api/simulations?which=${which}&${widthQuery(widths)}`, {
    headers: { "Cache-Control": "no-cache" },
  });
  return ((await response.json()) as { simulations: SimulationDto[] }).simulations.map(remember);
}

/** One simulation by id (kept for its screen, so it draws at once), or null when it no longer exists. */
export async function loadSimulation(api: Api, id: string, widths: { full: number; thumb: number }) {
  try {
    const response = await api(`/api/simulations/${id}?${widthQuery(widths)}`, { headers: { "Cache-Control": "no-cache" } });
    return remember((await response.json()) as SimulationDto);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export const isActive = (status: SimulationDto["status"]) => status === "queued" || status === "planning" || status === "generating";

// Generation takes tens of seconds: poll every 2 s while it runs.
const POLL_MS = 2000;

/**
 * One simulation, kept fresh while it is being generated: polls every 2 s while the screen is
 * focused and the app is in the foreground, and reloads at once on returning to the app (the
 * pipeline keeps running on the server while the app is away). Stops polling once finished.
 */
export function useSimulation(id: string | undefined) {
  const api = useApi();
  const widths = useImageWidths();
  const [state, setState] = useState<{ id: string; simulation: SimulationDto } | { id: string; error: "not_found" | "failed" } | null>(() => {
    const simulation = id ? known.get(id) : undefined;
    return id && simulation ? { id, simulation } : null;
  });
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!id) return;
    const request = ++latest.current;
    try {
      const response = await api(`/api/simulations/${id}?${widthQuery(widths)}`, { headers: { "Cache-Control": "no-cache" } });
      const simulation = remember((await response.json()) as SimulationDto);
      // Polls that bring nothing new keep the simulation shown, so the screen doesn't draw again.
      if (request === latest.current)
        setState((current) => (current && current.id === id && "simulation" in current && sameData(current.simulation, simulation) ? current : { id, simulation }));
    } catch (err) {
      if (request !== latest.current) return;
      const notFound = err instanceof ApiError && err.status === 404;
      if (!notFound) console.warn("Loading the simulation failed:", err);
      // Keep showing what we had through a passing network error.
      setState((current) => (current && "simulation" in current && !notFound ? current : { id, error: notFound ? "not_found" : "failed" }));
    }
  }, [api, id, widths.full, widths.thumb]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = state && state.id === id ? state : null;
  const simulation = current && "simulation" in current ? current.simulation : null;
  const running = !simulation || isActive(simulation.status);

  useFocusEffect(
    useCallback(() => {
      void load();
      if (!running) return;
      let timer: ReturnType<typeof setInterval> | null = setInterval(() => void load(), POLL_MS);
      const sub = AppState.addEventListener("change", (next) => {
        if (next === "active") {
          void load();
          timer ??= setInterval(() => void load(), POLL_MS);
        } else if (timer) {
          clearInterval(timer);
          timer = null;
        }
      });
      return () => {
        if (timer) clearInterval(timer);
        sub.remove();
      };
    }, [load, running]),
  );

  return {
    simulation,
    error: current && "error" in current ? current.error : null,
    reload: load,
    replace: (next: SimulationDto) => setState({ id: next.id, simulation: remember(next) }),
  };
}

// Unlocks in flight, by simulation: the viewer and the summary can both be open; only one asks.
const unlocking = new Set<string>();
// Right after a purchase the store knows before the server does: wait a little and ask again.
const UNLOCK_RETRY_MS = [2000, 4000, 8000, 15000];

/**
 * Once the user has Neem Plus, a free simulation's locked days (Day 30 and 60) are generated on
 * their own: back from the paywall (or opening the simulation later), the screen asks the server
 * once, and `replace` takes the queued simulation, so the screen polls while those days are made.
 * A refused or failed request is retried a few times (the server may not see the purchase yet).
 */
export function useUnlockWithPlus(simulation: SimulationDto | null, replace: (next: SimulationDto) => void) {
  const api = useApi();
  const widths = useImageWidths();
  const plus = usePlus();
  const replaceRef = useRef(replace);
  useEffect(() => {
    replaceRef.current = replace;
  });
  // Only while it is settled (a run in progress finishes first; this runs again when it does).
  const id = simulation && plus && simulation.locked && !isActive(simulation.status) ? simulation.id : null;

  useEffect(() => {
    if (!id || unlocking.has(id)) return;
    unlocking.add(id);
    let cancelled = false;
    void (async () => {
      try {
        for (const delay of [0, ...UNLOCK_RETRY_MS]) {
          if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
          if (cancelled) return;
          try {
            replaceRef.current(await unlockSimulation(api, id, widths));
            return;
          } catch (err) {
            // Not found means there is nothing to unlock; anything else is worth another try.
            if (err instanceof ApiError && err.status === 404) return;
            console.warn("Unlocking the full timeline failed, retrying:", err);
          }
        }
      } finally {
        unlocking.delete(id);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, api]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A new request id per user action; kept across retries of that same action. */
export const newRequestId = () => randomUUID();

/**
 * Tells the server a product analysis is wrong, so a shared product is held back until it's checked.
 * Tried twice; if both fail, the same report has still reached the team through Sentry.
 */
export async function reportScan(api: Api, scanId: string, report: { issue: ProductReportIssue; note: string }) {
  const send = () => api(`/api/product-scans/${scanId}/report`, { method: "POST", json: report });
  await send()
    .catch(send)
    .catch((err) => console.warn("The product report was not recorded:", err));
}
