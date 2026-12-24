import { randomUUID } from "expo-crypto";
import { createContext, type ReactNode, use, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { useApi } from "@/lib/api";
import { type CheckpointDraft, photoStillThere, readCheckpoint, writeCheckpoint } from "@/lib/free-flow-checkpoint";
import { createSkinProfile } from "@/lib/simulation-client";
import type { SkinConcern } from "@/lib/skin-concerns";

/** The product photo from the scan step: a local file until it is uploaded for analysis. */
export type ProductPhoto = { uri: string; width: number; height: number; source: "camera" | "library" };

/** The analysis of the current photo: one request id per photo, so retries never read it twice. */
type Scan = { photoUri: string; requestId: string; scanId: string | null };

/** Simulate on a listing: the marketplace product (one request id per product, so its scan is made once). */
export type Listing = { slug: string; requestId: string; scanId: string | null };

/** The description being read into a profile: in progress, or failed (with the error to show). */
export type ProfileReading = { inputKey: string; status: "reading" } | { inputKey: string; status: "failed"; error: unknown };

type Draft = {
  description: string;
  setDescription: (text: string) => void;
  concerns: ReadonlySet<SkinConcern>;
  toggleConcern: (concern: SkinConcern) => void;
  /** Starts the input from a saved profile (editing it). */
  fillInput: (description: string, concerns: readonly SkinConcern[]) => void;
  /** The profile read from the current description and chips (`inputKey` tells when they changed). */
  profile: { id: string; inputKey: string } | null;
  setProfile: (profile: { id: string; inputKey: string } | null) => void;
  /**
   * Reads the current description and chips into a profile in the background (the describe step
   * moves on at once; the profile step shows the reading). Does nothing if that input is already
   * read or being read.
   */
  readProfile: () => void;
  /** The read in progress or failed, for the current input; null once the profile exists. */
  reading: ProfileReading | null;
  productPhoto: ProductPhoto | null;
  setProductPhoto: (photo: ProductPhoto | null) => void;
  /** The scan of the current photo (created on the analysis step). */
  scan: Scan | null;
  setScanId: (photoUri: string, scanId: string) => void;
  /** The listing being simulated instead of a photo (Simulate on a marketplace product). */
  listing: Listing | null;
  /** Simulates this listing (a new product clears the photo); the same slug keeps its request. */
  setListing: (slug: string) => void;
  setListingScanId: (slug: string, scanId: string) => void;
  /** Forgets the listing (it can't be simulated), so the flow doesn't reopen on it. */
  clearListing: () => void;
};

const DraftContext = createContext<Draft | null>(null);

/** Identifies a description + chips input: a new profile is read only when it changes. */
export const profileInputKey = (description: string, concerns: ReadonlySet<SkinConcern>) =>
  JSON.stringify([description.trim(), [...concerns].sort()]);

/** The draft saved with the account's checkpoint, minus a photo the system has since cleared. */
function restoreDraft(userId: string): CheckpointDraft | null {
  const draft = readCheckpoint(userId).draft;
  if (!draft?.productPhoto || photoStillThere(draft.productPhoto.uri)) return draft;
  // Without its photo an unfinished analysis can't run again; a finished one (scanId) still opens.
  return { ...draft, productPhoto: null, scan: draft.scan?.scanId ? draft.scan : null };
}

/** Typing is saved this long after the last keystroke (and at once when the app goes away). */
const SAVE_DELAY_MS = 300;

/**
 * What the user entered across the simulation steps. Lives in the flow's layout, so going back a
 * step and returning keeps it. Used by the free simulation and by later simulations (Plus).
 * With `persistFor` (the free simulation's account) it is also kept on the device, so after the
 * app is closed the flow reopens with everything as the user left it.
 */
export function FreeSimulationDraftProvider({ children, persistFor = null }: { children: ReactNode; persistFor?: string | null }) {
  const api = useApi();
  // Read once, synchronously, so the first frame already shows what was typed.
  const [restored] = useState(() => (persistFor ? restoreDraft(persistFor) : null));
  const [description, setDescription] = useState(restored?.description ?? "");
  const [concerns, setConcerns] = useState<ReadonlySet<SkinConcern>>(() => new Set(restored?.concerns ?? []));
  const [profile, setProfile] = useState<{ id: string; inputKey: string } | null>(restored?.profile ?? null);
  const [productPhoto, setPhoto] = useState<ProductPhoto | null>(restored?.productPhoto ?? null);
  const [scan, setScan] = useState<Scan | null>(restored?.scan ?? null);
  const [listing, setListingState] = useState<Listing | null>(restored?.listing ?? null);
  const [reading, setReading] = useState<ProfileReading | null>(null);
  // The input read last: an older read that finishes late doesn't replace it.
  const latestRead = useRef<string | null>(null);

  // Kept on the device as it changes: shortly after typing stops, and at once when the app is
  // sent to the background (the system may end it there without warning).
  const latest = useRef<CheckpointDraft | null>(null);
  useEffect(() => {
    if (!persistFor) return;
    const draft: CheckpointDraft = { description, concerns: [...concerns], profile, productPhoto, scan, listing };
    latest.current = draft;
    const timer = setTimeout(() => writeCheckpoint(persistFor, { draft }), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [persistFor, description, concerns, profile, productPhoto, scan, listing]);
  useEffect(() => {
    if (!persistFor) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" && latest.current) writeCheckpoint(persistFor, { draft: latest.current });
    });
    return () => subscription.remove();
  }, [persistFor]);

  const readProfile = () => {
    const inputKey = profileInputKey(description, concerns);
    if (profile?.inputKey === inputKey) return;
    if (reading?.inputKey === inputKey && reading.status === "reading") return;
    latestRead.current = inputKey;
    setReading({ inputKey, status: "reading" });
    createSkinProfile(api, description.trim(), [...concerns]).then(
      (created) => {
        if (latestRead.current !== inputKey) return;
        setProfile({ id: created.id, inputKey });
        setReading(null);
      },
      (error: unknown) => {
        if (latestRead.current === inputKey) setReading({ inputKey, status: "failed", error });
      },
    );
  };

  const toggleConcern = (concern: SkinConcern) =>
    setConcerns((current) => {
      const next = new Set(current);
      if (!next.delete(concern)) next.add(concern);
      return next;
    });

  const setProductPhoto = (photo: ProductPhoto | null) => {
    setPhoto(photo);
    // A photo is the product now, not a listing.
    if (photo) setListingState(null);
    // A new photo is a new analysis request; the same photo keeps its request (and its scan).
    setScan((current) => (photo && current?.photoUri === photo.uri ? current : photo ? { photoUri: photo.uri, requestId: randomUUID(), scanId: null } : null));
  };

  const setScanId = (photoUri: string, scanId: string) =>
    setScan((current) => (current?.photoUri === photoUri ? { ...current, scanId } : current));

  const setListing = (slug: string) => {
    setListingState((current) => (current?.slug === slug ? current : { slug, requestId: randomUUID(), scanId: null }));
    setPhoto(null);
    setScan(null);
  };
  const setListingScanId = (slug: string, scanId: string) =>
    setListingState((current) => (current?.slug === slug ? { ...current, scanId } : current));

  return (
    <DraftContext
      value={{
        description,
        setDescription,
        concerns,
        toggleConcern,
        fillInput: (text: string, chips: readonly SkinConcern[]) => {
          setDescription(text);
          setConcerns(new Set(chips));
        },
        profile,
        setProfile,
        readProfile,
        reading: reading && reading.inputKey === profileInputKey(description, concerns) ? reading : null,
        productPhoto,
        setProductPhoto,
        scan,
        setScanId,
        listing,
        setListing,
        setListingScanId,
        clearListing: () => setListingState(null),
      }}
    >
      {children}
    </DraftContext>
  );
}

export function useFreeSimulationDraft() {
  const value = use(DraftContext);
  if (!value) throw new Error("useFreeSimulationDraft must be used inside a simulation flow layout");
  return value;
}
