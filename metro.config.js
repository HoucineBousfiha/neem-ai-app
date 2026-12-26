const { getSentryExpoConfig } = require("@sentry/react-native/metro");
const { withNativeWind } = require("nativewind/metro");

// Sentry's Expo config extends expo/metro-config's defaults (adds debug IDs for source maps).
const config = getSentryExpoConfig(__dirname);

// The marketing site (website/, a separate Next.js project) and the live server (realtime/) are not part of the app bundle.
// Only those two folders: packages have folders with these names too.
const own = __dirname.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&");
config.resolver.blockList = [new RegExp(`^${own}/(website|realtime)/.*`)];

module.exports = withNativeWind(config, { input: "./global.css" });
