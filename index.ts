// App entry: background notification handlers and the Android widgets' task first (Android runs
// them without any screen), then Expo Router.
import "./src/lib/notifications/background";
import "./src/widgets/android/register";
import "expo-router/entry";
