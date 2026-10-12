// Uploads a local image to ImageKit at a fixed path, unless a file is already there.
//   npm run imagekit:upload -- <local file> <imagekit path>
// e.g. npm run imagekit:upload -- design/describe-skin-ng-img.png neem/free-simulation/describe-skin-bg-v1.png
// Version the path (…-v2.png) to replace an image: the CDN caches each path.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

process.loadEnvFile();

const { IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT } = process.env;
if (!IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) {
  throw new Error("IMAGEKIT_PRIVATE_KEY and IMAGEKIT_URL_ENDPOINT must be set in .env");
}

export async function uploadIfMissing(localFile: string, path: string) {
  const head = await fetch(`${IMAGEKIT_URL_ENDPOINT}/${path}`, { method: "HEAD" });
  if (head.ok) return console.log(`✓ ${path} already in ImageKit`);

  const slash = path.lastIndexOf("/");
  const form = new FormData();
  form.append("file", new Blob([readFileSync(localFile)]), path.slice(slash + 1));
  form.append("fileName", path.slice(slash + 1));
  form.append("folder", `/${path.slice(0, slash)}`);
  form.append("useUniqueFileName", "false");
  form.append("overwriteFile", "true");

  const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${IMAGEKIT_PRIVATE_KEY}:`).toString("base64")}` },
    body: form,
  });
  if (!res.ok) throw new Error(`ImageKit upload of ${path} failed: ${res.status} ${await res.text()}`);
  console.log(`↑ uploaded ${path}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [localFile, path] = process.argv.slice(2);
  if (!localFile || !path) throw new Error("Usage: npm run imagekit:upload -- <local file> <imagekit path>");
  await uploadIfMissing(localFile, path);
}
