// Server-only: import from API routes and Inngest functions, never from app screens.
// The private key signs uploads and delivery URLs; it never leaves the server.
import { createHmac, randomUUID } from "node:crypto";

import { WIDTH_BUCKETS } from "../image-widths.ts";

function config() {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  const publicKey = process.env.IMAGEKIT_PUBLIC_KEY;
  const endpoint = process.env.IMAGEKIT_URL_ENDPOINT;
  if (!privateKey || !publicKey || !endpoint) {
    throw new Error("IMAGEKIT_PRIVATE_KEY, IMAGEKIT_PUBLIC_KEY and IMAGEKIT_URL_ENDPOINT must be set");
  }
  return { privateKey, publicKey, endpoint: endpoint.replace(/\/$/, "") };
}

const basicAuth = (privateKey: string) => `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;

/** Every file that belongs to a user lives under this folder, so deleting the account deletes it whole. */
export const userFolder = (userId: string) => `neem/users/${userId}`;

/**
 * Upload auth for one client upload (ImageKit's signed client uploads): valid for 10 minutes. The app
 * uploads product photos as private files into the user's folder; the server checks the folder after.
 */
export function uploadAuth(userId: string, folder: "scans" | "chats" = "scans") {
  const { privateKey, publicKey } = config();
  const token = randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 600;
  const signature = createHmac("sha1", privateKey).update(token + String(expire)).digest("hex");
  return { token, expire, signature, publicKey, folder: `/${userFolder(userId)}/${folder}` };
}

// Signed URLs expire at the end of the next whole day: within a day the same image always gets the
// same URL, so the app's image cache and ImageKit's CDN keep hitting the same entries.
const DAY_S = 86_400;
const signedExpiry = (now = Date.now()) => (Math.floor(now / 1000 / DAY_S) + 2) * DAY_S;

/** Delivery URL for a private file, resized to `width` physical pixels (one of WIDTH_BUCKETS). */
export function signedImageUrl(path: string, width: number, now = Date.now()) {
  const { privateKey, endpoint } = config();
  const px = WIDTH_BUCKETS.find((w) => w >= width) ?? WIDTH_BUCKETS[WIDTH_BUCKETS.length - 1];
  // c-at_max: never upscale (generated frames are 1024 px wide).
  const pathWithQuery = `${path.replace(/^\//, "")}?tr=w-${px},c-at_max,q-80,f-auto`;
  const expire = signedExpiry(now);
  const signature = createHmac("sha1", privateKey).update(pathWithQuery + String(expire)).digest("hex");
  return `${endpoint}/${pathWithQuery}&ik-t=${expire}&ik-s=${signature}`;
}

/**
 * A small WebP copy for the PDF report (embedded in the document, so its format must be known and
 * transparency kept). Private files are signed like signedImageUrl; public face photos aren't.
 */
export function reportImageUrl(path: string, width: number, isPublic = false, now = Date.now()) {
  const px = WIDTH_BUCKETS.find((w) => w >= width) ?? WIDTH_BUCKETS[WIDTH_BUCKETS.length - 1];
  const transform = `w-${px},c-at_max,q-75,f-webp`;
  if (isPublic) return publicImageUrl(path, transform);
  const { privateKey, endpoint } = config();
  const pathWithQuery = `${path.replace(/^\//, "")}?tr=${transform}`;
  const expire = signedExpiry(now);
  const signature = createHmac("sha1", privateKey).update(pathWithQuery + String(expire)).digest("hex");
  return `${endpoint}/${pathWithQuery}&ik-t=${expire}&ik-s=${signature}`;
}

/** Full-size signed URL (no resize), for reading a file back on the server or handing it to OpenAI. */
export function signedOriginalUrl(path: string, transform = "orig-true") {
  const { privateKey, endpoint } = config();
  const pathWithQuery = `${path.replace(/^\//, "")}?tr=${transform}`;
  const expire = Math.floor(Date.now() / 1000) + 900;
  const signature = createHmac("sha1", privateKey).update(pathWithQuery + String(expire)).digest("hex");
  return `${endpoint}/${pathWithQuery}&ik-t=${expire}&ik-s=${signature}`;
}

/** A private document as it was uploaded (a PDF): the same address within a day. */
export function signedFileUrl(path: string, now = Date.now()) {
  const { privateKey, endpoint } = config();
  const pathWithQuery = `${path.replace(/^\//, "")}?tr=orig-true`;
  const expire = signedExpiry(now);
  const signature = createHmac("sha1", privateKey).update(pathWithQuery + String(expire)).digest("hex");
  return `${endpoint}/${pathWithQuery}&ik-t=${expire}&ik-s=${signature}`;
}

/** Public delivery URL (face models are intentionally public). */
export function publicImageUrl(path: string, transform = "orig-true") {
  return `${config().endpoint}/${path.replace(/^\//, "")}?tr=${transform}`;
}

/** Downloads an image's bytes (the original file, untouched). */
export async function downloadImage(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`ImageKit download failed: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Uploads a private file at exactly `path` (folders are created as needed): bytes, or base64 text,
 * which ImageKit takes as is, so a generated image never gets decoded here.
 */
export async function uploadPrivateFile(path: string, content: Uint8Array | string) {
  return uploadFileAt(path, content, true);
}

/** Uploads a public file at exactly `path`, e.g. a catalog product photo (shown to every buyer). */
export async function uploadPublicFile(path: string, content: Uint8Array | string) {
  return uploadFileAt(path, content, false);
}

async function uploadFileAt(path: string, content: Uint8Array | string, isPrivate: boolean) {
  const { privateKey } = config();
  const slash = path.lastIndexOf("/");
  const form = new FormData();
  if (typeof content === "string") form.append("file", content);
  else form.append("file", new Blob([content as BlobPart]), path.slice(slash + 1));
  form.append("fileName", path.slice(slash + 1));
  form.append("folder", `/${path.slice(0, slash)}`);
  form.append("useUniqueFileName", "false");
  form.append("overwriteFile", "true");
  form.append("isPrivateFile", isPrivate ? "true" : "false");
  const response = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
    method: "POST",
    headers: { Authorization: basicAuth(privateKey) },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`ImageKit upload failed: ${response.status}`);
  const file = (await response.json()) as { filePath: string };
  return file.filePath.replace(/^\//, "");
}

/** Copies a file into `folder` under the same name (server side, nothing downloaded); returns its path. */
export async function copyFile(path: string, folder: string) {
  const { privateKey } = config();
  const source = path.replace(/^\//, "");
  const response = await fetch("https://api.imagekit.io/v1/files/copy", {
    method: "POST",
    headers: { Authorization: basicAuth(privateKey), "Content-Type": "application/json" },
    body: JSON.stringify({ sourceFilePath: `/${source}`, destinationPath: `/${folder.replace(/^\/|\/$/g, "")}/`, includeFileVersions: false }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`ImageKit copy failed: ${response.status}`);
  return `${folder.replace(/^\/|\/$/g, "")}/${source.slice(source.lastIndexOf("/") + 1)}`;
}

/** A file's stored path and size, by its ImageKit file id; null when it doesn't exist. */
export async function fileDetails(fileId: string) {
  const { privateKey } = config();
  if (!/^[a-z0-9]{10,40}$/i.test(fileId)) return null;
  const response = await fetch(`https://api.imagekit.io/v1/files/${fileId}/details`, {
    headers: { Authorization: basicAuth(privateKey) },
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`ImageKit file details failed: ${response.status}`);
  const file = (await response.json()) as { filePath: string; size: number; mime?: string; fileType?: string; width?: number; height?: number };
  return { path: file.filePath.replace(/^\//, ""), size: file.size, fileType: file.fileType ?? null, width: file.width ?? null, height: file.height ?? null };
}

/**
 * Deletes one file, with every version ImageKit kept of it; a missing file counts as deleted.
 * ImageKit deletes by id, so the file is looked up in its folder by name first.
 */
export async function deleteFile(path: string) {
  const { privateKey } = config();
  const filePath = `/${path.replace(/^\//, "")}`;
  const slash = filePath.lastIndexOf("/");
  const query = new URLSearchParams({
    path: filePath.slice(0, slash) || "/",
    searchQuery: `name = ${JSON.stringify(filePath.slice(slash + 1))}`,
    fileType: "all",
  });
  const list = await fetch(`https://api.imagekit.io/v1/files?${query}`, {
    headers: { Authorization: basicAuth(privateKey) },
    signal: AbortSignal.timeout(15_000),
  });
  if (!list.ok) throw new Error(`ImageKit file lookup failed: ${list.status}`);
  const files = (await list.json()) as { fileId: string; filePath: string }[];
  for (const file of files.filter((f) => f.filePath === filePath)) {
    const response = await fetch(`https://api.imagekit.io/v1/files/${file.fileId}`, {
      method: "DELETE",
      headers: { Authorization: basicAuth(privateKey) },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok && response.status !== 404) throw new Error(`ImageKit file delete failed: ${response.status}`);
  }
}

/** One page of files matching an ImageKit search query (e.g. `path : "/neem/" AND createdAt < "1d"`). */
export async function searchFiles(searchQuery: string, skip: number, limit: number) {
  const { privateKey } = config();
  const query = new URLSearchParams({ searchQuery, skip: String(skip), limit: String(limit) });
  const response = await fetch(`https://api.imagekit.io/v1/files?${query}`, {
    headers: { Authorization: basicAuth(privateKey) },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`ImageKit file search failed: ${response.status}`);
  const files = (await response.json()) as { fileId: string; filePath: string }[];
  return files.map((f) => ({ fileId: f.fileId, path: f.filePath.replace(/^\//, "") }));
}

/** Deletes one file by its ImageKit id; a missing file counts as deleted. */
export async function deleteFileById(fileId: string) {
  const { privateKey } = config();
  const response = await fetch(`https://api.imagekit.io/v1/files/${fileId}`, {
    method: "DELETE",
    headers: { Authorization: basicAuth(privateKey) },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok && response.status !== 404) throw new Error(`ImageKit file delete failed: ${response.status}`);
}

/** Deletes a folder and everything in it; a missing folder counts as deleted. */
export async function deleteFolder(path: string) {
  const { privateKey } = config();
  const response = await fetch("https://api.imagekit.io/v1/folder", {
    method: "DELETE",
    headers: { Authorization: basicAuth(privateKey), "Content-Type": "application/json" },
    body: JSON.stringify({ folderPath: `/${path.replace(/^\//, "")}` }),
  });
  if (!response.ok && response.status !== 404) throw new Error(`ImageKit folder delete failed: ${response.status}`);
}
