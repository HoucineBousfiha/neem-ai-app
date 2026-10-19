const { getSentryExpoConfig } = require("@sentry/react-native/metro");
const { withNativeWind } = require("nativewind/metro");

// Sentry's Expo config extends expo/metro-config's defaults (adds debug IDs for source maps).
const config = getSentryExpoConfig(__dirname);

// The marketing site (website/, a separate Next.js project) is not part of the app bundle.
config.resolver.blockList = [/\/website\/.*/];

module.exports = withNativeWind(config, { input: "./global.css" });
