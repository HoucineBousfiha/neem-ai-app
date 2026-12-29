This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Tech stack

| Area | Tool | Notes |
|---|---|---|
| App | React Native + Expo (SDK in `package.json`), Expo Router | Development builds via `expo-dev-client`, not Expo Go |
| Styling | NativeWind v4 (Tailwind CSS 3) | Theme tokens in `global.css` + `tailwind.config.js` |
| Surfaces | `src/components/glass/` (`expo-glass-effect` over photos only) | Flat, solid cards on the canvas; glass only over photos (see rule 5) |
| Auth | Clerk (`@clerk/expo`) | Server verifies the Clerk session JWT on every API request |
| Database | Neon (serverless PostgreSQL) | Accessed only from server code (API routes, Inngest functions) |
| ORM | Drizzle ORM | Schema, queries and migrations (`drizzle-kit`) for the Neon database |
| Background jobs | Inngest | Background jobs and scheduled tasks; Inngest Dev Server locally |
| Live updates | socket.io (`realtime/`, its own small Node server) | Tells open screens what changed; see "Live updates" |
| Images | ImageKit | Storage, upload and URL transformations (see rule 3) |
| Errors & monitoring | Sentry (`@sentry/react-native`) | Initialized in `src/app/_layout.tsx` |
| Code review | CodeRabbit | Reviews every GitHub pull request |

### Navigation: five fixed tabs

- The tab bar holds the marketplace's places (PLAN.md 7.9): **Home, Categories** (route `explore`), **Simulate, Cart** (route `basket`, with a count badge) and **Profile** (route `account`). It never hides, shrinks or moves, and nothing floats over the pages, except Categories' Clear all while a filter is on (`ClearFiltersButton`, bottom middle of the products), and Home's card for a product waiting to be tried (`FloatingTry`, just above the bar; owner's call).
- On **iOS** the bar uses Expo Router **native tabs** (`NativeTabs` from `expo-router/unstable-native-tabs`) in `_layout.ios.tsx`. On **Android** (and any non-iOS fallback) it is `src/components/tabs/tab-bar.tsx` in `_layout.tsx`. Keep both in step when tabs change.
- The native bar ignores the app's RTL switch, so in Arabic the tabs are listed in reverse (Home at the right edge). A native `Badge` shows even with `hidden` when it has children: give an empty one no children.
- Tab screens leave `useTabBarSpace()` at their end (inside native tab screens the bottom safe area already includes the bar) and wrap their main scroll view in `TabScrollMarker`.
- **Profile and Settings are separate.** Profile holds the person's things (orders, messages, favorites with the shops followed, browsing history, routine, simulations, their shop). `src/app/settings.tsx` holds appearance, language, notifications, account and legal.
- **Neem Plus** (the assistant) opens from "Ask Neem" tiles and rows, never from a floating button. It names only products its search returned, shown with the shop's own `ProductCard`.
- **Search** is one page, opened from any search bar: the bar moves up into place (`SearchField`, `src/components/market/search-overlay.tsx`). Don't add a second search screen.
- **Explore lists products or shops** (PLAN.md 7.16): the Products and Shops tabs of the one page (`openExplore({ shops: true })`, `/explore?show=shops`), keeping the category from one to the other. Shops have no tab or header entry of their own; Home's "Shops you can trust" opens them with See all. Searching words always finds products.
- **Buying is short:** a card's cart button opens the quick-add sheet (`src/app/quick-add.tsx`: size and quantity) without leaving the page, then Cart, then one checkout page. Payment is cash on delivery only. The cart shows similar products (`src/lib/server/marketplace/recommend.ts`).
- **The product page** is full-width blocks set apart by the canvas. Past the photos, its bar shows the blocks as tabs that follow the scroll (`SectionTabs`, `src/components/market/section-tabs.tsx`); a new block gets a tab. The bottom bar (price, shop, Add to cart) always stays. Photos open full screen (`PhotoGallery`). In Arabic a sideways pager's offsets run from the left edge: convert them as that file does.
- **Pull to refresh** is one look everywhere (`src/components/refresh/neem-refresh.tsx`): the mark in a round badge whose ring fills with the pull. A page with a photo at the top wraps it in `PullStretch` and puts `PullIndicator over` after the scroll view, so no gap opens above the photo.
- Every page uses the one header, `PageHeader` (`src/components/page/page-header.tsx`): Back at the start, the name in the middle, its action at the end.
- The app is **guest-first**: first launch is the language picker, then Home with no sign-in. Actions that need an account (Simulate, Favorites, Neem Plus, Open your shop) go through `useRequireAccount()` (`src/lib/require-account.ts`), which opens sign-in and runs the action once the account is ready.
- **Create flows are step flows**: opening a shop, adding a product and similar multi-field forms go one step at a time over the whole screen (no tab bar), with `StepFlow` (`src/components/flow/step-flow.tsx`: progress bar, steps sliding in from the side, mirrored in RTL, action pinned at the bottom) and the `STEP_FLOW` stack options (full-screen modal rising from the bottom). Each step checks its own fields before Continue.
- **The AI Product Studio** is the new-product flow itself (app and web), not a separate screen: Neem reads the photos in the background and fills in the steps. What it may keep is decided in `src/shared/marketplace/product-draft.ts` (a claim must quote the pack), never in the prompt alone; what it isn't sure of blocks Continue until the seller confirms it, and every step also works filled in by hand.

### The web marketplace (`website/components/market/`)

- Same rules as the app (flat cards, text-only main buttons, three languages, Light and Dark, no spinners), laid out for a browser: `PAGE` width, `GRID` columns, and one sticky header.
- Anything sticky sits under the header with the CSS variable `--bar` and above the phone's bottom bar with `--tabs` (`website/app/globals.css`), never with a fixed number.
- Explore's filters are a column beside the results (a sheet on phones), the same `ExploreFilters` in both. Each choice's count follows the other filters (`facets` in `search-read.ts`), its place never moves, and one that would leave nothing is off. The column scrolls with the page (`useFollowScroll`), never on its own.
- "Deals" always carries the flame (`DealFlame`), as in the app.
- The green `TopBar` above the header holds one true line for buyers, the language and the appearance, and scrolls away with the page. Those two settings live only there, not in the header or footer.
- Buttons answer the cursor (`website/app/globals.css`): the hand everywhere, a hover and a pressed look on each, no change on a disabled one. A hovered choice stays lighter than the chosen one. Focus rings show for the keyboard only (`data-input`, set by `inputScript`).
- Page titles use `TITLE` (`parts.tsx`). An order's progress is `OrderSteps`, in the app too (`src/components/market/order-steps.tsx`): one look, changed on both sides. A page that would end with nothing (empty cart, no orders, not found) ends with `MoreProducts`. The market has its own short footer, `MarketFooter`; the landing pages keep the full one.
- Sideways rows use `Scroller` (arrows for a mouse, swipe for a finger); links to products use `ReadyLink`; each new page gets a `loading.tsx` skeleton in both route trees.
- **The seller area** (`website/components/seller/`, `/seller`): the same cards, buttons and notices as the shop. Text comes from the app's own `market.*` and `alerts.*` plus a few `web.*` (`website/lib/seller/strings.ts`). `useShopData()` keeps the shop and its products while sections change: saves go through it, show at once and offer Try again when they fail. Longer forms use `StepFrame` (no sidebar) or `DialogFrame`, and ask before losing what was typed (`useLeave`). A list's filter and its open item live in the address. The phone's bottom bar holds six sections, each as wide as its word: check French at 360 px when one changes.
- **Promotions** (PLAN.md 7.6): a price shown or charged to a buyer is read from `offer_variants_now` (`offerVariantsNow`), never `offer_variants`, which holds the shop's usual price for its own forms.
- **A shop's page shows its deals first** (`splitDeals`), and never the same product again below them under "All".
- **A price list brought in at once** (`bulk-upload.tsx`, rules in `src/shared/marketplace/bulk.ts`): never saves a line whose product or size isn't sure, and never touches what the list leaves out.
- **Accounts on the web:** sign-in and sign-up are one pop-up over the page (`SignInDialog`, `website/components/account/`), always with the age and terms sentence. Its picture is one scene: why to sign in (a `SignInReason`, with the product or shop tapped) over the Day 0 / Day 90 face, whose line moves on with the form's steps; a new reason gets its words in `website/lib/auth-strings.ts`. Never open Clerk's own window. What needs an account calls `requireAccount(reason, run)` from `useMarket()`, which runs it right after signing in. `/sign-in?next=` (through `returnPath`) is only for links from outside, and the seller area has its own page. Anything saved for a signed-in person first awaits `ensureAccount` (`website/lib/account.ts`; `accountFetch` does it), or a new account's cart, order or shop is refused.
- **The same five places as the app** (Home, Categories, Simulate, Cart, Profile): the header on a computer, the bottom bar on phones. Profile (`/account`) has orders, messages, favorites, browsing history, notifications, routine and settings; simulations are under Simulate. Starting a simulation or setting up a routine stays in the app.
- **What the account has** is read with `useResource(path)` and changed with `changeResource` (`website/lib/market/resource.ts`), so every part of a page shares one copy and live updates reach it.
- Code shared with the app is copied by `npm run web:sync`: edit it in `src/`, never in `website/neem/`.

### Reporting (PLAN.md 7.11)

- **Whatever people see from someone else or from AI can be reported where it's shown**, in the app and on the website: a new kind of content needs its kind and reasons in `src/shared/marketplace/reports.ts` ("offensive" always among them), its reading in `src/lib/server/content-reports.ts`, its words under `report.*`, and an entry (`openReport` in `src/lib/report.ts`, `ReportButton` in `website/components/market/report.tsx`).
- A report goes to Sentry and to `content_reports`, which the admin's Reports tab reads. Marketplace content needs no account to report; who reported is never told.
- Report sits near the top of a page, beside the name (`ReportFlag` in the app), never at its end.
- A person blocked from writing reviews (`review-blocks.ts`) is blocked by account and phone number, and can still order.
- A shop's own team can't review it, by account or by a phone number of theirs (`own-shop.ts`).

### Chat between buyers and shops (PLAN.md 7.12)

- One conversation per buyer and shop. The app's screens are in `src/components/chat/`, the website's in `website/components/chat/`; both sides (`buyer`, `shop`) share them. Message buttons go through `MessageShop` (website) or `src/lib/marketplace/message-shop.ts` (app).
- **What can be brought in is a card kind** in `src/shared/marketplace/chat.ts`: a new kind needs its check on the server, its card in the app and on the website, its line in the list ("Photo"), its reading in the reports, and words in three languages.
- A card's price and stock are read when the chat is read, never stored in the message. No price made for one buyer.
- Ready answers come only from the shop's own data, and a person always sends them. No AI writes messages.
- The shop never sees a buyer's full name, phone (outside an order), face, simulations, or whether an invitation was used.
- Online, typing and seen are only for people in the same conversation (`usePresence`, `tellTyping`).

### See it on me before I buy it (PLAN.md 7.15)

- This is what sets Neem apart: a person sees a product on a face with their own concerns before paying. Keep the way to it short from every product, on the app and the website.
- **A simulation is about what the product is for** (`src/lib/simulation-focus.ts`, shared with the admin): its reviewed concerns, else a well-known ingredient, else its category. The person says how much of each they have (`src/app/simulate/focus.tsx`) and nothing else. Work a model doesn't have to do stays in code. Only a product with no focus goes the longer way (describe the skin, relevance).
- **One free simulation a day for everyone** (`freeDailySimulations`, Morocco's day), with a Neem product or a scan. One flow for everyone, `src/app/simulate/`; the old free flow and its credit are gone. The same product, answers and model face as a finished simulation is copied, never paid for twice (`findTwin`).
- **My routine only takes delivered products** (`routine-products.ts`, checked by the server). The day it arrives is offered as Day 0 (`ReadyCard`).
- **Simulations and routines start in the app only.** The website hands the product over: `/try/<slug>` (QR code, or the app opened on a phone), "Send it to my app" (`products_to_try`), or a 6-character code.
- "My own face" will be a choice beside the model faces. Not built.

### Emails (Resend)

- Sent with `sendEmail` (`src/lib/server/resend.ts`), always with an idempotency key. The look, colours and logo come from `email-layout.ts` (`logoTile`); words are in the reader's app language.
- The shop's morning email (PLAN.md 7.14) goes out only with `SELLER_DAILY_EMAIL=on`. A new thing a shop must act on gets its row in `src/shared/marketplace/daily-email.ts`. Emails never carry a buyer's name, phone or message.

### Live updates (`realtime/`, PLAN.md 7.10)

- A change on the phone, the website, a shop or the admin dashboard shows on every open screen within a second or two. A message only says **what changed**; the screen then reads it from the API.
- Database triggers note each change in `live_events` (never write a note by hand); the API nudges the live server after a successful write (`src/lib/server/live.ts`); it tells who may know. **A new table people see on two devices needs its trigger**, in a migration like `drizzle/0038_live_events.sql`.
- App: `useLive((change) => …)` with `aboutMe` / `aboutShop`, and `useWatch(keys)` for public pages (`src/lib/live.ts`). `useCatalog` follows its page by itself, and a list (Home, Categories) the products it shows; a list on a tab also calls `useFreshOnReturn`, since tabs stay open. Website: the same two hooks (`website/lib/live.ts`), `LiveAccount`, `LivePage`, `useLiveAdmin`. `null` means "read everything shown again".
- **One catalog (PLAN.md 7.13):** Home and every list of products follow `CATALOG` (`src/shared/live/protocol.ts`; on the website `listKeys` and `useChanged`), so new products show by themselves. A new way for a product to appear or leave needs its trigger, as in `drizzle/0045_one_catalog.sql`. Search never drops a match silently: what isn't delivered to the cities shown comes back as `elsewhere`.
- **Many cities, one delivery city (PLAN.md 7.17):** the person sees products from one city, several or all, and their orders go to one. Both are one word (`Area`, `src/shared/marketplace/area.ts`), kept on the account. A read of products sends the word (`useShownCities` in the app, `shown` from `useMarket()`, `currentArea()` on the website's server); fees, the cart, the checkout and the chat take the delivery city (`useMarketCity`, `city`); favorites, follows and history take every city (`useEveryCity`, `everyCityWord`). Change it only through `src/lib/marketplace/city.ts`, or `setArea` / `setCity` from `useMarket()`. City names and "Delivers to …" come from `useCityNames` (app) and `areaNames` (website).
- A card with `cities` isn't delivered to the buyer: it says where it goes and has no cart button, and its page offers to send orders there. A person's location never leaves their device: no reverse geocoding, which sends it to Apple or Google.
- **The Privacy Policy** (`website/content/legal/privacy/`, three languages) lists every cookie and what the browser keeps: a new one is added there in the same change (`src/shared/privacy-promises.test.ts`), with `legal.privacyUpdated` and the evidence in `website/LEGAL_REVIEW.md`. A cookie lasts 6 months at most. The first visit says what cookies are for in one line, nothing to accept (`CookieLine`); a cookie for ads, tracking or social sharing would need a real consent choice first.
- What is read must also be fast: rule 9.
- Never let an update undo what the person just did: skip or merge while a save is on its way.
- Nothing may depend on it: a screen still reads when it opens.
- `npm run live:dev` runs it here (port 8090), `npm run live:test` tests it. Settings are in `realtime/README.md`.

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

Run lint and typecheck before declaring any task done. GitHub runs them too, with the tests and the website's (`.github/workflows/ci.yml`, no secrets).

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
4. **Check dark mode too.** Switch to Dark (in the app's side menu, under Appearance, or `xcrun simctl ui <udid> appearance dark` while the app is on System) and screenshot again. Look for unreadable text, white or light surfaces that didn't switch, invisible borders or icons, and bright images without a scrim. Then switch back.
5. **Check Arabic too.** Switch to العربية in the side menu's Language picker (the app restarts right to left) and screenshot again. Look for English left behind, arrows pointing the wrong way, swipes or slides going the wrong way, and text that overflows. Then switch back.
6. **Do not declare the task done** until the simulator screenshot closely matches the design provided by the app owner *and* the screen reads well in dark mode and in Arabic. Pixel-perfection is not required, but layout, visual hierarchy, colors and component structure must match.

The user runs the dev server — never start it yourself. If the simulator is not available or the app is not running, ask the user to start it before beginning the visual QA loop.

### 5. Clean marketplace design language
Neem follows the norms people know from marketplace apps: easy to read, easy to find things, few steps, for every kind of user, including people with little phone experience. (Dec 2026, owner's call: this replaces the earlier luxury glass look.)

- **Flat surfaces:** solid white cards on the ivory canvas (solid dark cards in dark mode) with a hairline edge. `GlassSurface` with the default `canvas` tone is that card. Real glass (`tone="photo"` or `"night"`) is only for panels over photos: sign-in, paywall, camera, simulation frames.
- `GlassIconButton` is for controls over photos; in headers use `HeaderButton`. `GLASS_LITE` is the flat pale fill for chips and secondary buttons.
- **Main buttons are text only:** no icon in Continue, Checkout, Place order, Add a product and so on. The main action is the solid green `PrimaryButton`, one per screen.
- **One typeface:** Inter everywhere. Playfair only for brand moments (welcome, sign-in, paywall, the logo).
- **No decoration behind content:** the soft leaves stand behind Home only (`src/components/market/home-leaves.tsx`, owner's call); every other ordinary page keeps the plain canvas.
- Icons always come with a word, except the few everyone knows (back, close, search, heart, cart).
- Text fields use `src/components/text-input.tsx` (reading side in Arabic, words centred in one-line fields), never React Native's `TextInput` directly.
- **Honest selling:** never invent sold counts, scarcity, countdowns, ratings, ingredients or claims.
- Check every screen in Light, Dark and Arabic (rule 4).

### 6. Instant buttons: no spinner on the button
- Tapping a button responds at once: never show a loading spinner on the button while a request runs. The app moves to the next screen (or shows the result) immediately, and any wait is shown **on the screen it leads to**, in context (e.g. the scan sweep over the face on the skin profile, the step list on Preparing).
- How: update the UI optimistically and send the request in the background. The step that actually needs the server result waits for it there (pattern: `saveFaceModel` / `faceModelSaved`, `confirmSkinProfileSoon` / `profileConfirmed`, `readProfile` in the flow draft). A failed background write is retried once at that step, which then shows its usual error.
- Only exception: actions whose outcome must be known before anything can happen (sign-in and verification codes, purchases and restores). Keep those as short as possible.

### 7. Alerts: tell the user how an important action went
- Every feature that has an important action (save, send, submit, cancel, delete, purchase, upload, a background write that can fail) tells the user how it went with the **in-app alert**: `alerts.success`, `alerts.error`, `alerts.warning` or `alerts.info` from `src/lib/alerts.ts`. A feature is not done without them.
- Pick the variant from what happened: **success** (it worked: saved, sent for review, cancelled), **error** (it didn't: a failed save, offline, refused), **warning** (it worked or can't go on, but needs care: a limit reached, a permission off, a slow save that may still land), **info** (good to know, nothing went wrong: nothing to restore, already exists).
- Write a short title (what happened) and, when useful, a message (why, or what to do next). Strings go through i18n in all three languages, like any other text (rule 2). Lib code without `t` uses `i18n.t`.
- Give an `action` when there is one obvious next step: **Retry** on a failed background save (with rule 6, the retry function the store already keeps), **Settings** for a denied permission, **View** for something to open. Pass an `id` for alerts about the same thing (e.g. `offer:<slug>`), so a later alert replaces the earlier one (a success that turns into an error) instead of queueing a copy.
- With rule 6: show the success alert at once with the optimistic update, then let the background save replace it with an error alert (same `id`) if it fails.
- `AlertHost` (`src/components/alerts/alert-host.tsx`) is mounted once in `src/app/_layout.tsx` and draws above every screen, full-screen flows and sheets included, so call `alerts.*` from anywhere (screens, stores, after `router.back()`). Never build another toast, banner or snackbar.
- **One card, app and website:** a solid badge with its own sign for each kind, a pale tint, a close button, and the action under the text when there is a message. The website's side is `notify` (`useMarket()`) or `say` (seller area), drawn by `Notices` (`website/components/market/notices.tsx`) with the tones `good`, `bad`, `warning`, `info`; the admin's toasts use it too. Change both sides together.
- How long one stays comes from `src/shared/alert-time.ts` (its kind, its length, its button): don't pass a `duration` without a reason. It waits while it is touched or pointed at; on the website, a failure with a button stays until closed.
- Native dialogs (`Alert.alert`) are only for **questions that need an answer** before anything happens (delete? cancel the order? leave without saving?). Never use them to report a result.
- Don't alert what the screen already shows clearly (a toggle that flips, a field error under its field), or every small tap: alerts are for outcomes that matter. An alert that follows something already felt (add to cart: "Added to cart · View cart" once the flight lands) passes `quiet: true` so it adds no second haptic.

### 8. Progress tracking
- After a feature is implemented and verified, tick its item `[x]` in `PLAN.md` in the same change.
- Don't start implementing until the user says so.

### 9. Fast data: every feature that reads or saves data
The database is an ocean away: a trip takes about 130 ms, a query about 1 ms. Count the trips, not the queries (PLAN.md 7.20). A feature that fetches data is not done until it meets these:

**On the server**
- **One trip:** reads that don't need each other's answer leave together (`Promise.all`). When a second read only needs an id from the first, find it with a subselect (by slug, by token) instead of waiting. Never a query per row of a list. Copy `productDetail` (`src/lib/server/marketplace/catalog.ts`).
- A route with a small, fixed number of queries and no `db.transaction` goes in `FEW_QUERIES` (`src/lib/server/router.ts`). A guest route that only reads uses `withRateLimitRead`; one that writes keeps `withRateLimit`.
- **Public and the same for everyone** (catalog, shops, reviews): answer with `keptPage` (`src/lib/server/kept-pages.ts`), its `key` naming everything the answer depends on. On the website, read through `keep` (`website/lib/data/marketplace.ts`) and give the page `<LivePage keys old={showsOldCopy()} />`.
- **Never kept in a server's memory:** an account's data, a cart, a checkout, an order, a shop's own dashboard. Prices and stock are read fresh whenever something is paid for.
- Long lists come a page at a time. Slow work (AI, emails, images) goes to Inngest, never inside the request.

**On the screen**
- App: read with `useCatalog`, website: `useResource` for the account's data. They share one copy, show what is known at once and read again behind it. No `fetch` in an effect of its own.
- **Show what we already know on the first frame:** a page opened from a card or a row starts with its photo, name and price, exactly where the page puts them (`openProduct` in the app, `noteOpened` on the website), and a skeleton only for the rest. Nothing jumps when the rest arrives.
- A public list that opens a tab may stay on the phone for the next launch (`kept-lists.ts`): never words searched, pages opened or account data. Anything new kept on a device goes in the Privacy Policy.
- A new API read that never looks at who is asking goes in `OPEN_READS` (`src/lib/api.ts`), so it doesn't wait for the sign-in service.
- Saves show at once (rule 6), and what can change elsewhere follows the live updates.

**Before calling it done**
- Time it, first read and second, and say the numbers. On this computer the dev server alone adds about 95 ms: a first read well over 300 ms means trips are waiting on each other.
- When a query that decides prices, stock or orders is rewritten, compare its answers with the old one's before removing the old one. Use made-up accounts, never real ones.
