import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * app.json plus the Firebase config files (Firebase Cloud Messaging for routine reminders).
 * Locally they sit at the project root; on EAS, upload them as file environment variables named
 * GOOGLE_SERVICES_PLIST and GOOGLE_SERVICES_JSON, which hold the uploaded files' paths.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  ios: {
    ...config.ios,
    googleServicesFile: process.env.GOOGLE_SERVICES_PLIST ?? "./GoogleService-Info.plist",
  },
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
  },
});
