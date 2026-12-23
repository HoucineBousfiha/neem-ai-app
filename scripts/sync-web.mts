// Brings the website up to date with the app's shared code (PLAN.md 7.3):
//   website/app/tokens.css   the theme's colours (global.css + src/theme/palette.ts)
//   website/neem/…           copies of the Drizzle schema and the shared marketplace rules
//   npm run web:sync
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { renderWebCopy, WEB_COPIES, WEB_COPY_DIR } from "../src/shared/web-copies.ts";
import { palette } from "../src/theme/palette.ts";
import { renderWebTokens, WEB_TOKENS_PATH } from "../src/theme/web-tokens.ts";

writeFileSync(WEB_TOKENS_PATH, renderWebTokens(readFileSync("global.css", "utf8"), palette));

const wanted = new Set<string>(WEB_COPIES);
for (const path of WEB_COPIES) {
  const target = join(WEB_COPY_DIR, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, renderWebCopy(path, readFileSync(join("src", path), "utf8")));
}
// Copies of files taken off the list.
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]));
for (const file of files(WEB_COPY_DIR)) if (!wanted.has(relative(WEB_COPY_DIR, file))) rmSync(file);

console.log(`Wrote ${WEB_TOKENS_PATH} and ${WEB_COPIES.length} files in ${WEB_COPY_DIR}.`);
