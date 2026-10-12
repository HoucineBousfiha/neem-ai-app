import { File, Paths } from "expo-file-system";

// Small synchronous key/value store for app preferences (language, appearance).
// Read synchronously at startup so the first frame already uses the saved values.
type Preferences = {
  language?: string;
};

const file = new File(Paths.document, "preferences.json");

export function readPreferences(): Preferences {
  try {
    return file.exists ? (JSON.parse(file.textSync()) as Preferences) : {};
  } catch {
    return {};
  }
}

export function writePreferences(patch: Partial<Preferences>) {
  const next = { ...readPreferences(), ...patch };
  if (!file.exists) file.create();
  file.write(JSON.stringify(next));
}
