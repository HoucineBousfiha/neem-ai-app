This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Tech stack

| Area | Tool | Notes |
|---|---|---|
| App | React Native + Expo (SDK in `package.json`), Expo Router | Development builds via `expo-dev-client`, not Expo Go |
| Styling | NativeWind v4 (Tailwind CSS 3) | Theme tokens in `global.css` + `tailwind.config.js` |
| Auth | Clerk (`@clerk/expo`) | Server verifies the Clerk session JWT on every API request |
| Database | Neon (serverless PostgreSQL) | Accessed only from server code (API routes, Inngest functions) |
| ORM | Drizzle ORM | Schema, queries and migrations (`drizzle-kit`) for the Neon database |
| Background jobs | Inngest | Background jobs and scheduled tasks; Inngest Dev Server locally |
| Images | ImageKit | Storage, upload and URL transformations (see rule 3) |
| Errors & monitoring | Sentry (`@sentry/react-native`) | Initialized in `src/app/_layout.tsx` |
| Code review | CodeRabbit | Reviews every GitHub pull request |

### Navigation: native tabs (iOS only for now)

- The main tab bar on **iOS** uses Expo Router **native tabs** (`NativeTabs` from `expo-router/unstable-native-tabs`). Put it in a `_layout.ios.tsx` file.
- The **Android** navigation has not been designed yet. Don't build Android tabs; keep a minimal `_layout.tsx` next to the iOS file (Expo Router needs a non-platform fallback) until the Android design exists.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

**Never run the app yourself** — no `expo start`, `expo run:ios`, `expo run:android`, or `eas build --local`. The user always runs the dev server in their own terminal. If you need something confirmed in the running app, ask the user to check rather than starting your own instance.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build. Tell the user a rebuild is needed (they run `npx expo run:ios|android` themselves, or `eas build --profile development`) — never run it yourself.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Project rules — check these before implementing every feature

Read this section again before starting each feature in `PLAN.md`. A feature is not done until it meets every rule below.

### 1. Light, dark and system appearance
- Every screen, component and UI change must support **Light**, **Dark**, and **System** (follows the device setting).
- Never hard-code colors in components. Use the theme tokens (palette in `design/ui-design-system.png`), with a light and a dark value for each.
- Check in both modes: text stays readable, surfaces and borders switch, icons stay visible, and bright images get a scrim when needed.

### 2. Three languages: English, French, Arabic
- Every feature must ship in **English, French and Arabic**. No hard-coded user-facing strings; every string goes through the i18n layer with all three translations added in the same change.
- Arabic is **right-to-left**. Use logical layout (`start`/`end`, not `left`/`right`). Flip directional icons and arrows. Make sure sliders, swipes and before/after compares go the right way in RTL.
- AI-generated text (skin profile, product analysis, relevance, timeline summaries) is produced in the user's selected language.

### 3. Images live in ImageKit
- Every image used in the app (face models, product photos, simulation frames, illustrations and other remote images) is stored in and served from **ImageKit**. Never ship images from other hosts, and don't bundle large images in the app.
- Server-side code uses `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_PUBLIC_KEY` and `IMAGEKIT_URL_ENDPOINT` from `.env`. The client only uses `EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT`. The private key must never reach the app bundle.
- Client uploads use server-signed upload auth. Serve images through ImageKit URL transformations (size, format, quality) sized for the device.
- Exception: the app icon and splash screen stay as local assets, since `app.json` requires them.

### 4. UI development workflow

When building or modifying a UI screen:

1. **Reference the design.** Open the matching design file in `design/` (`ui-screens-inspiration.png` for screens, `ui-design-system.png` for tokens and components) to understand the target layout, spacing, colors and components.
2. **Take a simulator screenshot.** After each round of changes, capture the current state of the screen in the running app (e.g. `xcrun simctl io booted screenshot <path>`).
3. **Compare and iterate.** Compare the screenshot against the design file. If the UI doesn't match, identify the differences (spacing, colors, typography, alignment, component structure, etc.), make corrections, and take another screenshot. **Repeat this loop until the implementation matches the design.**
4. **Check dark mode too.** Switch to Dark (in the app's Settings, or `xcrun simctl ui <udid> appearance dark` while the app is on System) and screenshot again. Look for unreadable text, white or light surfaces that didn't switch, invisible borders or icons, and bright images without a scrim. Then switch back.
5. **Check Arabic too.** Switch to العربية in Settings (the app restarts right to left) and screenshot again. Look for English left behind, arrows pointing the wrong way, swipes or slides going the wrong way, and text that overflows. Then switch back.
6. **Do not declare the task done** until the simulator screenshot closely matches the design provided by the app owner *and* the screen reads well in dark mode and in Arabic. Pixel-perfection is not required, but layout, visual hierarchy, colors and component structure must match.

The user runs the dev server — never start it yourself. If the simulator is not available or the app is not running, ask the user to start it before beginning the visual QA loop.

### 5. Progress tracking
- After a feature is implemented and verified, tick its item `[x]` in `PLAN.md` in the same change.
- Don't start implementing until the user says so.
