// Photos and documents sent from a computer: a new product's, the ones behind the Verified badge, a chat's.
// Made smaller in the browser first (which also drops where they were taken), then sent straight to
// ImageKit as private files with the server's signature, as the app does.

import { ApiError } from "./api";

const MAX_SIDE = 2000;
const UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";

export type Photo = { id: string; file: Blob; url: string; width: number; height: number };

/** What a file picker offers; an iPhone turns its own format into JPEG for these. */
export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";

/** The chosen file as a JPEG of a sensible size; throws when the browser can't read it. */
export async function readPhoto(file: File): Promise<Photo> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  // A cut-out product keeps a white ground: a JPEG has no transparency.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error("Photo not read");
  return { id: crypto.randomUUID(), file: blob, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height };
}

type UploadAuth = { token: string; expire: number; signature: string; publicKey: string; folder: string };

type Ask = <T>(path: string) => Promise<T>;

/** Uploads one file to the account's private folder; gives its ImageKit file id. */
export async function uploadFile(api: Ask, file: Blob, name: string, path = "uploads/auth"): Promise<string> {
  const auth = await api<UploadAuth>(path);
  const form = new FormData();
  form.append("file", file, name);
  form.append("fileName", name);
  form.append("publicKey", auth.publicKey);
  form.append("signature", auth.signature);
  form.append("expire", String(auth.expire));
  form.append("token", auth.token);
  form.append("folder", auth.folder);
  form.append("isPrivateFile", "true");
  form.append("useUniqueFileName", "true");
  const response = await fetch(UPLOAD_URL, { method: "POST", body: form, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new ApiError(response.status, "upload_failed");
  return ((await response.json()) as { fileId: string }).fileId;
}

export const uploadPhoto = (api: Ask, photo: Photo) => uploadFile(api, photo.file, "product.jpg");

const sent = new Map<string, Promise<string>>();

/** The same photo, uploaded once: read by the AI, then sent with its product. A failed upload can be tried again. */
export function uploadOnce(api: Ask, photo: Photo): Promise<string> {
  const before = sent.get(photo.id);
  if (before) return before;
  const sending = uploadPhoto(api, photo);
  sent.set(photo.id, sending);
  sending.catch(() => sent.delete(photo.id));
  return sending;
}
