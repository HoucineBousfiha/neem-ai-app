// The copy of a person's data, made in their own browser: the private link's key gives the data and
// the photos' addresses, and everything goes into one ZIP. Nothing is kept on Neem's side.
import { zip, type ZipFile } from "@neem/shared/zip";

import { asGuest, marketFetch, twice } from "./api";

type Answer = { data: Record<string, unknown>; images: { file: string; url: string }[] };
export type DataCopyProgress = { done: number; total: number };

/** Photos fetched at the same time. */
const AT_ONCE = 4;

async function photo(url: string) {
  const response = await fetch(url, { referrerPolicy: "no-referrer", signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Photo: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** The ZIP, its name, and how many photos couldn't be added (tried twice each). Throws ApiError 404 when the link is over. */
export async function makeDataCopy(token: string, readme: string, onProgress: (progress: DataCopyProgress) => void) {
  const { data, images } = await twice(() => marketFetch<Answer>("data-copy", asGuest, { method: "POST", json: { token } }));
  const files: (ZipFile | null)[] = images.map(() => null);
  let next = 0;
  let done = 0;
  onProgress({ done, total: images.length });
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, images.length) }, async () => {
      while (next < images.length) {
        const index = next++;
        const { file, url } = images[index];
        const bytes = await photo(url)
          .catch(() => photo(url))
          .catch(() => null);
        if (bytes) files[index] = { name: file, bytes };
        onProgress({ done: ++done, total: images.length });
      }
    }),
  );
  const photos = files.filter((file) => file !== null);
  const text = (name: string, content: string): ZipFile => ({ name, bytes: new TextEncoder().encode(content) });
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
  const pieces = zip([text("README.txt", readme), text("neem-data.json", JSON.stringify(data, null, 2)), ...photos], now);
  return { name: `neem-data-${day}.zip`, blob: new Blob(pieces as BlobPart[], { type: "application/zip" }), missing: images.length - photos.length };
}

/** Hands the file to the browser's downloads. */
export function saveFile(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari reads the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
