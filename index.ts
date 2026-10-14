// App entry: background notification handlers first (Android runs them without any screen),
// then Expo Router.
import "./src/lib/notifications/background";
import "expo-router/entry";
