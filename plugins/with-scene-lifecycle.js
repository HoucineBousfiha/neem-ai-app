// iOS 27 aborts at launch unless the app adopts the UIScene life cycle. Expo ships
// `ExpoAppSceneDelegate` for this, but the SDK 57 template still creates the window in
// AppDelegate. This plugin registers the scene delegate and hands window creation to it.
// Remove once the Expo template adopts scenes itself.
const { withAppDelegate, withInfoPlist } = require("expo/config-plugins");

const withSceneManifest = (config) =>
  withInfoPlist(config, (config) => {
    config.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: "Default Configuration",
            // Objective-C name of Expo's `ExpoAppSceneDelegate`.
            UISceneDelegateClassName: "EXExpoAppSceneDelegate",
          },
        ],
      },
    };
    return config;
  });

const withSceneAppDelegate = (config) =>
  withAppDelegate(config, (config) => {
    if (config.modResults.language !== "swift") {
      throw new Error("with-scene-lifecycle only supports a Swift AppDelegate");
    }
    let contents = config.modResults.contents;

    // The scene delegate reads the factory and window through this protocol.
    if (!contents.includes("ExpoReactNativeFactoryProvider")) {
      contents = contents.replace(
        "class AppDelegate: ExpoAppDelegate {",
        "class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {",
      );
    }

    // The scene delegate creates the window and starts React Native, so drop the app-delegate copy.
    // Each line goes on its own: other plugins insert code between them (React Native Firebase puts
    // `FirebaseApp.configure()` right above `startReactNative`), and that code has to stay.
    contents = contents.replace(/\n[ \t]*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n/, "\n");
    contents = contents.replace(/\n[ \t]*factory\.startReactNative\([\s\S]*?\)\n/, "\n");

    if (
      !contents.includes("ExpoReactNativeFactoryProvider") ||
      contents.includes("UIScreen.main.bounds") ||
      contents.includes("factory.startReactNative(")
    ) {
      throw new Error("with-scene-lifecycle could not patch AppDelegate.swift; the template has changed");
    }
    config.modResults.contents = contents;
    return config;
  });

module.exports = (config) => withSceneAppDelegate(withSceneManifest(config));
