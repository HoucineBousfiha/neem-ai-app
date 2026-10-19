import type { useUser } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { useSyncExternalStore } from "react";

type ClerkUser = NonNullable<ReturnType<typeof useUser>["user"]>;

/**
 * Profile edits shown before Clerk confirms them (instant buttons): the new name or photo appears
 * at once everywhere the account is shown, and the request runs behind it. When Clerk answers, the
 * pending value is dropped and Clerk's own copy (now the same) takes over; if it fails, the old one
 * comes back and the caller tells the user.
 */
type Pending = {
  name?: { firstName: string; lastName: string };
  /** A local image URI while the new photo uploads, or null while it's being removed. */
  image?: string | null;
};

let pending: Pending = {};
const listeners = new Set<() => void>();
const set = (next: Pending) => {
  pending = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function usePendingProfile() {
  return useSyncExternalStore(subscribe, () => pending);
}

/** The name to show: the one being saved, else Clerk's. */
export function shownName(user: { firstName?: string | null; lastName?: string | null } | null | undefined, p: Pending) {
  return p.name ?? { firstName: user?.firstName ?? "", lastName: user?.lastName ?? "" };
}

/** Saves the name. Resolves false when Clerk refused it (the old name is back on screen). */
export async function saveName(user: ClerkUser, firstName: string, lastName: string) {
  set({ ...pending, name: { firstName, lastName } });
  try {
    await user.update({ firstName, lastName });
    return true;
  } catch (err) {
    console.warn("Updating the name failed:", err);
    Sentry.captureException(err, { tags: { area: "profile" } });
    return false;
  } finally {
    const { name: _done, ...rest } = pending;
    set(rest);
  }
}

/**
 * Sets the profile photo from a picked image (`base64` JPEG), or removes it (`null`). The picked
 * image shows at once from its local file. Resolves false when Clerk refused it.
 */
export async function savePhoto(user: ClerkUser, image: { uri: string; base64: string } | null) {
  set({ ...pending, image: image ? image.uri : null });
  try {
    await user.setProfileImage({ file: image ? `data:image/jpeg;base64,${image.base64}` : null });
    // setProfileImage answers with the image; the user's imageUrl/hasImage follow on reload.
    await user.reload();
    return true;
  } catch (err) {
    console.warn("Updating the profile photo failed:", err);
    Sentry.captureException(err, { tags: { area: "profile" } });
    return false;
  } finally {
    const { image: _done, ...rest } = pending;
    set(rest);
  }
}
