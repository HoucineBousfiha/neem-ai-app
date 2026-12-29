import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";
import * as Updates from "expo-updates";

// The marketplace's lists as they were last read, kept on the phone so the next launch opens on
// products instead of skeletons; each is read again as it opens. Only what is the same for everyone:
// never a product or shop someone opened, a search in words, or anything of an account.

const OPEN_LISTS = /^\/api\/marketplace\/(home|meta|shops|search)(\?|$)/;
/** Words searched for, one shop's products, pages past the first. */
const PERSONAL = /[?&](q|shop|wish|page)=/;
/** Older than this, prices may have moved too much to show even for a moment. */
const MAX_AGE_MS = 3 * 24 * 3600_000;
const MAX_LISTS = 12;
const SAVE_AFTER_MS = 1500;

/** Another version of the app may read these answers differently: it starts with none. */
const VERSION = `${Constants.expoConfig?.version ?? ""}:${Updates.updateId ?? ""}`;

export type KeptList = { path: string; at: number; text: string };
export const isKeptList = (path: string) => OPEN_LISTS.test(path) && !PERSONAL.test(path);

// In the cache folder: the system may empty it, and it is never backed up.
let cachedFile: File | undefined;
const getFile = () => (cachedFile ??= new File(Paths.cache, "market-lists.json"));

let lists: KeptList[] | undefined;
/** Newest first. Read at once, so the first frame has them. */
export function keptLists(): KeptList[] {
  if (lists) return lists;
  lists = [];
  try {
    const file = getFile();
    const saved = file.exists ? (JSON.parse(file.textSync()) as { version: string; lists: KeptList[] }) : null;
    const now = Date.now();
    if (saved?.version === VERSION) lists = saved.lists.filter(({ at }) => at <= now && now - at < MAX_AGE_MS);
  } catch {
    // Unreadable, or not on a phone (the API's build loads this too): nothing kept.
  }
  return lists;
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Keeps a list just read, a moment later: several come together when a page opens. */
export function keepList(path: string, at: number, text: string) {
  if (!isKeptList(path)) return;
  lists = [{ path, at, text }, ...keptLists().filter((list) => list.path !== path)].slice(0, MAX_LISTS);
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      getFile().write(JSON.stringify({ version: VERSION, lists }));
    } catch (err) {
      console.warn("Keeping the marketplace's lists failed:", err);
    }
  }, SAVE_AFTER_MS);
}
