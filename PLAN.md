# Neem — AI Skincare Simulator · V1 Spec Summary

## Context
Greenfield build of "Neem" on the existing Expo template (SDK 57, RN 0.86, React 19.2, Expo Router, npm). Template screens are already deleted; `design/` contains the full screen flow + design system (Playfair Display / Inter, forest/sage green palette). This doc captures the alignment reached in the interview. It is the input to the implementation plan, not the plan itself.

---

## 1. Product
- **Promise:** "See what your skincare journey could look like before you start."
- **Core loop:** Choose face → Describe skin → Scan product → Simulate → Explore Day 0/30/60/90 → Try another product.
- **User:** skincare-curious consumers deciding whether a product is worth trying. No face upload in v1.
- **Marketplace (v2):** Neem is becoming a Morocco skincare marketplace built around this simulation engine. See **section 7**, which overrides this section where they differ.
- **Out of scope (v1):** own-face upload, diagnosis/medical advice, marketplace/purchasing (now planned in section 7), social, treatment plans, web app. (A Neem Plus **assistant** was added later, with voice input (also used to describe the skin) and a PDF **Skincare Report**: see M7 and M9.) (Push notifications were brought into v1: routine reminders and "your result is ready".) A static marketing and legal **website** exists (`website/`, see the checklist), but no web version of the app.
- **Platforms:** iOS + Android (dev builds via EAS; Expo Go not sufficient).
- **Languages:** English, French, Arabic (full RTL). Picked on the welcome screen **before auth**; AI-generated text is produced in the selected language (brand/product names as printed, ingredients in INCI).

## 2. Core flows (matches `design/ui-screens-inspiration.png`)
1. **Welcome**: language picker + "Get Started".
2. **Auth** (Clerk): Sign in with Apple, Google, email (verified). First sign-up creates a `users` row. *(Dec 2026: the single free credit became one free simulation a day, see 7.15.)*
3. **Choose model**: Women/Men tabs, ~6 + 6 synthetic faces from DB. (The mockup's "Skip for now" button is removed, because a face is required.)
4. **Describe skin**: free text (and optional dictation) and/or concern chips → OpenAI structured output → profile.
5. **Skin profile review**: concern list with severity (mild/moderate/high) and areas; editable.
6. **Scan product**: camera (expo-camera) or gallery. Front photo, optional back/ingredients photo.
7. **Product analysis**: name, brand, category, key ingredients, benefits, "Verified" badge only for high-confidence results. Guided recovery: not skincare → friendly reject (no credit used); low confidence → scan back label; still unclear → type the name / edit fields.
8. **Relevance**: overall score (x/10) and a per-concern % with a short explanation, labelled "AI-based relevance, not medical advice".
9. **Preparing simulation**: real step status from the server, polling every ~2s; frames appear as they finish.
10. **Simulation viewer**: 4 frames. Dragging the slider crossfades between neighbouring frames and snaps to 0/30/60/90. Before/after split-line compare against Day 0. Disclaimer chip.
11. **Timeline summary**: a short text line for each day.
12. **Saved automatically** to History once Day 90 exists. Then "Set up my routine", for every simulation (pre-filled, and editing it, when the product is already on the schedule); saving or skipping it finishes the simulation's flow. A new simulation → paywall if the user has no credits and no Plus.
13. **History / Compare** (Plus): list of saved simulations; side-by-side compare of 2 saved simulations (any face; one on another face is marked "Different face" and its About text says the face differs too).
14. **Profile/Settings**: language, subscription management, restore purchases, **delete account** (App Store requirement).

## 3. Monetization
- **Free:** *(Dec 2026: now one simulation a day, see 7.15.)* 1 simulation credit, reserved at start and **consumed only on successful completion** (refunded on failure). The saved result stays viewable forever. To keep the free credit cheap, the free simulation generates **Day 0 and Day 90 only**: Day 30 and 60 are created `locked` (not paid for), shown blurred with a lock, and lead to the paywall, whose first step compares Free and Neem Plus in a table. Subscribing unlocks them: back on the simulation, the app calls `POST /api/simulations/<id>/unlock`, which generates just those two days from the same Day 0 and plan, then the flow continues as usual (summary, save, routine, Home with Plus).
- **After the credit is used:** the paywall appears on any new-simulation action (new product, new face, edit concerns and re-run, compare). It can be dismissed ("Maybe later").
- **Plus:** annual (recommended, "Best value") + monthly, no store trial. Prices set in RevenueCat/App Store Connect/Play Console.
- **Billing:** RevenueCat (`react-native-purchases`). Custom paywall screen built in the Neem design system, driven by RevenueCat Offerings.
- **Neem Plus daily limit:** 5 new simulations in any rolling 24 hours (each frees its slot 24 h after it started; a failed one doesn't count; no monthly cap), shown to the member in the menu and on the profile, plus at most 1 generation running per user at a time.

## 4. Architecture
```
Expo app (src/app, Expo Router)
 ├─ Clerk Expo SDK (session JWT) · RevenueCat SDK · expo-camera · expo-image · Sentry RN
 ├─ on the device only: expo-print + expo-sharing (Skincare Report PDF) · expo-speech-recognition (voice input: assistant and skin description)
 └─ calls → one Expo Router API route (src/app/api/[...path]+api.ts) dispatching to src/lib/server/router.ts, on EAS Hosting
              ├─ verify Clerk JWT on every request
              ├─ Neon Postgres (serverless driver)
              ├─ ImageKit: signed client uploads; private storage + signed delivery URLs
              ├─ OpenAI: vision/text (structured output) + image edits
              ├─ /api/inngest  → Inngest functions (durable steps, retries)
              ├─ /api/webhooks/revenuecat → entitlement mirror
              ├─ /api/webhooks/clerk      → user created/deleted
              ├─ /api/app-version         → minimum store version per platform (public; older installs must update)
              ├─ /api/health              → uptime check: database + paused features (public, no data)
              ├─ Apple: Sign in with Apple token revocation on account deletion (src/lib/server/apple.ts)
              └─ Sentry (server): errors, logs, AI spans with cost per call (src/lib/server/sentry.ts)

website/ (separate Next.js project, static export on Cloudflare Workers)
 └─ landing page, /terms, /privacy, /support, /contact, /about (the app's legal and help links)
```
- **Business logic lives server-side**: credits, entitlements, caps and prompts. The client stores no keys or secrets.
- **Synchronous endpoints** (a few seconds each): parse skin description, analyze product scan.
- **Async (Inngest) `simulation/requested`**, idempotency key = simulation id, concurrency of 1 per user:
  1. Check entitlement or reserve the free credit; check the Neem Plus daily limit (5 per rolling 24 h).
  2. Compute relevance (OpenAI) for the profile against the product (capped by evidence: label ingredient > label claim > category).
  3. Day 0 is the user's personalized face: the face model's original ImageKit photo (itself never modified) edited to show the skin profile (GPT Image 2.5 Sunburst), checked for the same person and the described concerns, one extra paid try if they're too faint. It is made in the background (`personalize-face`) as soon as the profile exists or changes, shown on the skin profile screen with an original-vs-yours compare (while it is made, the edit's streamed partial images show under the scan line), cached per face + concerns (`personalized_faces`; an identical face + concerns another user already has, checked in full, is copied instead of made), and reused as Day 0. If no edit keeps the person, Day 0 falls back to the original photo.
  4. Plan in code (`src/lib/simulation-plan.ts`): per-concern change for Day 30, 60 and 90 from relevance × evidence × each concern's pace (improvement only, untargeted concerns unchanged, capped, conservative when nothing is supported).
  5. Day 90 first (the only day of the free simulation, until Plus unlocks the rest): an edit of the Day 0 photo with its day's plan (no mask), checked against Day 0 by a vision model, with corrected tries if the check fails. Day 30 and 60 are then steps between Day 0 and Day 90: blended from the two at the day's planned share of Day 90's change (`frame-blend.ts`; unpaid, at once, always in order, a 1–3 px shift of the edit undone first), or, when the two don't line up, generated with Day 90 as a guide and held to their step of what Day 90 showed (`holdToFinal`). A day with no planned change shows Day 0 (unpaid).
  6. Upload each frame to ImageKit (private) and update its row. Finalize: completed when all three frames exist; otherwise failed, keeping finished frames (Retry regenerates only the missing ones). The free credit is used when the free simulation is saved and its routine step finished (unchanged).
- **Entitlement source of truth:** RevenueCat. The DB mirrors it via webhook. The server also falls back to the RevenueCat REST API when the mirror says "not Plus" (covers the moments right after a purchase).
- **Funnel metrics:** no analytics vendor. An `events` table written by the server (`src/lib/server/events.ts`; the app reports only paywall views through `POST /api/events`), read with `npm run db:funnel`, plus RevenueCat charts and Sentry.
- **Observability (Sentry, org `imhcndev`):** `neem-app` (React Native: errors, tracing, masked replays, logs, user feedback) and `neem-server` (API routes + Inngest: errors, logs, AI spans). Every OpenAI call is a `gen_ai` span with model, task, tokens and a cost in USD computed from our price table (Sentry doesn't price image generation). Billing events are logged with `area:billing`.

## 5. Data model (Neon)
As built (`src/db/schema.ts`, migrations in `drizzle/`):

| Table | Key fields |
|---|---|
| `users` | id (Clerk user id) PK, email, names, image_url, locale, free_credits, free_credit_status (pending/granted/ineligible), free_simulation_completed_at, face_model_id, disclaimer_accepted_at, created_at, deleted_at |
| `free_credit_claims` | email_hash PK, user_id, claimed_at (one free credit per person, across re-sign-ups) |
| `entitlements` | user_id PK, is_pro, product_id, period, expires_at, store, environment, updated_at (RevenueCat mirror) |
| `face_models` | id, slug unique, gender, skin_tone, base_image_path (ImageKit), framing, sort_order, active |
| `skin_profiles` | id, user_id, face_model_id, raw_description, selected_concerns, locale, concerns jsonb `[{concern, severity, areas[]}]`, source, model, confirmed_at |
| `personalized_faces` | id, user_id, key (face + concerns), reference_image_path, concerns, status, image_path, check (the personalized Day 0; replaces the planned `day0_renders`) |
| `reference_inventories` | image_path PK, inventory (what a Day 0 photo shows, area by area; read once by the flagship vision model) |
| `products` | id, normalized_key unique, brand, name, category, image_path, usage_directions, sharing (shared cache, high-confidence products only) |
| `product_scans` | id, user_id, request_id, front_image_path, label_image_path, status (identified/partial/unreadable/not_skincare), extraction jsonb (incl. the AI usage plan), verified, product_id, relevance jsonb + relevance_profile_id |
| `simulations` | id, user_id, request_id, face_model_id, reference_image_path, day_zero_image_path, skin_profile_id, product_scan_id, status (queued/planning/generating/completed/failed), product_snapshot, relevance, plan, summaries, locale, used_free_credit, notify_when_ready, image model/quality/size, text_model, saved_at, completed_at. Each simulation keeps its own face photo, its (then locked) skin profile, its product snapshot and the relevance its plan used, so later profile or scan changes never alter it. |
| `simulation_frames` | simulation_id + day (30/60/90) PK, status (pending/generating/completed/failed/locked), image_path, attempts, check, usage |
| `routines` | id, user_id, product (id/key/name/brand/category/image), simulation_id, morning, evening, frequency (label/custom), weekdays, usage_plan, morning/evening reminder, status (active/paused), starts_on, paused_on |
| `routine_completions` | routine_id + date + slot, user_id, completed_at |
| `push_devices` | id, user_id, token, platform, locale, time_zone |
| `reminder_deliveries` | routine_id + device_id + date + minutes, claimed_at, sent_at (each reminder sent once) |
| `assistant_conversations` | id, user_id, archived_at (the Neem Assistant's conversations; "New conversation" archives the open one) |
| `assistant_messages` | id, conversation_id, user_id, role, content, request_id (user messages, idempotent), reply_to (one reply each), attachments jsonb (references to actions, simulations, products, a scan button) |
| `assistant_actions` | id, user_id, conversation_id, message_id, kind (start_simulation/pause_routine/resume_routine/complete_task), input jsonb, status (proposed/running/completed/failed/cancelled/expired), result (simulationId), error_code |

| `events` | id, user_id (no foreign key; set to null when the account is deleted), name, props jsonb, key (unique, so a retried write counts once), created_at. Funnel steps (signed up, skin described, product scanned, simulation started/completed/failed, free credit used, paywall viewed, Plus started/renewed/cancelled/ended, routine saved) |

`product_scans.photos_trimmed_at`: set when the 30-day photo trim ran (assumption 9).

| `ai_reads` | id, user_id, kind (product/skin), created_at (one row per paid reading, for the rolling 24-hour limits; swept nightly, deleted with the account) |
| `app_config` | key PK, value jsonb, updated_at (switches and daily limits changed without a deploy; defaults in `src/lib/server/app-config-values.ts`; `npm run config`) |

Enums: concern ∈ {acne, blackheads, excess_oil, dark_spots, uneven_tone, redness, dryness, uneven_texture, large_pores} (the chips), plus {flaking, dullness} read only from the description; severity ∈ {mild, moderate, high}.

## Progress checklist
Tick an item `[x]` as soon as that feature is implemented and verified (lint + typecheck pass). Implementation starts only when the owner says so. Last reviewed against the code on 2026-10-23: lint, typecheck, the unit tests (213) and expo-doctor (21/21) pass; EN, FR and AR have the same 1,248 strings.

**M0 — Foundations**
- [x] Spike: OpenAI image-edit identity/subtlety/cost test (1 face × 3 profiles × 3 products)
- [x] Project setup: design tokens (`global.css`, `tailwind.config.js`, `src/theme/colors.ts`, light + dark), fonts (Playfair Display / Inter), base UI components, luxury glass primitives (`src/components/glass/`)
- [x] i18n (EN/FR/AR) + RTL handling + language picker on welcome (also in the side menu)
- [x] Neon + Drizzle schema & migrations (`drizzle/0000`–`0029`)
- [x] Local backend: Expo API routes + Inngest Dev Server wiring
- [x] Sentry (client + API routes), org `imhcndev`: the app reports to `neem-app` (`src/app/_layout.tsx`); API routes and Inngest functions report to `neem-server` (`src/lib/server/sentry.ts`, runtime-neutral `@sentry/core`, works in Node and on EAS Hosting). Still needed: an `imhcndev` org token as `SENTRY_AUTH_TOKEN` for source maps

**M1 — Auth & users**
- [x] Clerk: Apple, Google, email (verified), with password reset
- [x] Clerk webhook → `users` row; the 1 free credit is granted once per person (`free_credit_claims`)
- [x] Welcome / sign-in / sign-up screens
- [x] "How Neem works" demo (`src/app/demo.tsx`, `src/components/demo/`): a short animated tour of the six steps (face, skin description, AI analysis, product scan, Day 0–90 simulation, routine), opened from Welcome before signing in and from the profile's Demo button; skeleton until drawn; EN/FR/AR. The same tour is embedded in the website's blog
- [x] First-launch hint on Welcome (`welcome-hint.tsx`): a faint hand taps the language pill, then the demo button, once (`welcomeHintSeen` in preferences); takes no touches

**M2 — Face & skin**
- [x] Face models seeded from ImageKit into `face_models` (`npm run db:seed`): 18 active faces (9 women, 9 men), each tab ordered from the lightest to the deepest skin (seed list order)
- [x] Choose model screen (Women/Men tabs)
- [x] Describe skin (text + chips, up to 500 characters with a counter near the limit) → OpenAI structured parse. The mic there dictates like the assistant (same live text, waveform and EN/FR/AR language pill, shared in `src/components/voice/`)
- [x] Skin profile review + edit
- [x] Changing the face without Plus once the skin is described offers Neem Plus instead (`face-plus-sheet.tsx`: "Get Neem Plus" or "Keep my face"); the server refuses the change too (`/api/me/face-model`)
- [x] Personalized Day 0: the face edited to show the user's skin, made in the background as soon as the profile exists (`personalize-face`), cached per face + concerns (`personalized_faces`), with an original-vs-yours compare

**M3 — Product**
- [x] Camera/gallery scan + signed ImageKit upload
- [x] Product analysis (vision) + shared product cache + guided recovery
- [x] Product analysis screen + relevance screen
- [x] AI usage plan per product (times of day, how often), used by "Follow product recommendations" in routines
- [x] Brand logos next to product names (`src/lib/brand-logos.ts`)

**M4 — Simulation**
- [x] Inngest `simulation/requested` pipeline (free-credit/Plus checks, personalized Day 0 from the immutable face photo, Day 90 edit with Day 30/60 blended between Day 0 and Day 90, retry of missing frames)
- [x] Fair-use cap + 1 concurrent generation per user
- [x] Neem Plus: 5 simulations per rolling 24 h (`src/lib/simulation-allowance.ts`), enforced on start and on retry from the simulation rows themselves (no counter; one run in progress per user and the request id make it race- and double-tap-safe), checked before product analysis on the Scan screen, and shown as a 5-segment meter in the menu and the profile (left, when the next one frees up); paywall, upgrade copy, website pricing/FAQ/support and Terms say 5 a day; the Neem Assistant knows the rule, gets the live count each turn (left, and how soon the next one frees up) and won't propose a simulation with none left
- [x] Preparing-simulation screen (polling, progressive frames), redesigned from `design/ai-simulation-screen` for both the free and the Plus flow (`preparing-view.tsx`): the Neem lockup, the face in a glowing neon ring with drifting light points and a sweeping arc, the product in its own glowing bubble (`scan-orb.tsx`), the run's real steps as a timeline (skin analysis = Day 0, product analysis = the plan, simulation = the days, results; `journey-steps.tsx`), the liquid-glass Notify me capsule with a switch (`notify-ready.tsx`) and "Advanced care. Personalized for you."; Neem Plus has Go home at the top end. Still with Reduce Motion; light, dark and RTL checked on the simulator with sample data (no simulation run). Neem Plus moves on to the result as soon as Day 90 exists (about 35 s); Day 30 and 60 fill in on the viewer
- [x] Simulation viewer (crossfade slider + split compare, RTL-safe). Its About sheet (ⓘ) shows the product simulated: the user's photo of it, its name and brand
- [x] Timeline summary + disclaimers

**M5 — Save, history, compare**
- [x] Save result + History list (every simulation is saved automatically once Day 90 exists)
- [x] History: a simulation whose flow is finished (routine saved or skipped; `simulations.routine_step_at`) is view-only: its timeline, then its summary, where the user can only go back or return to History and the other simulations (no routine step); one whose routine step is still ahead (e.g. the user left while it was made) goes on from the timeline to the summary and routine setup, from History, the ready push or Neem AI links alike
- [x] History redesign (design/History-screen-ui): no greeting header or menu; Back (to Home) and the full Skincare Report at the top end. Each card: date with New/Completed, Day 0 | Day 90 split thumbnail, the concerns it was made for, the product used with the user's photo, and "Download PDF": that simulation's own report (Neem Plus), in the Skincare Report's template (`selectSimulationReport`; cover, the simulation, its product, that product's routine), made at once in the report sheet
- [x] Compare two simulations (Plus): the button under the simulation's info button (Neem Free: the paywall) → pick another saved simulation (any face; one on another face is marked "Different face", and the About text then says part of the difference comes from the face) → Compare simulations: Overlay (drag the divider) or Side by side, both moved through the days by the shared day slider, product chips with the user's photo; fits the screen without scrolling (`src/components/compare/`)
- [x] Detailed timeline insights (Plus): "Detailed insights" under the timeline summary (a lock and the paywall on Free) → `simulate/insights`: for each concern its expected pace, the change by Day 30/60/90 and when it shows, from the simulation's own plan (`src/lib/timeline-insights.ts`, unit-tested; `GET /api/simulations/[id]/insights`, 402 on Free); EN/FR/AR; the paywall's timeline row mentions it again. Checked on the simulator in light mode; dark and Arabic still to check
- [x] Free simulation = Day 0 + Day 90 only; Day 30/60 locked and blurred, unlocked by Plus from the paywall's Free vs Plus table

**M6 — Monetization**
- [ ] RevenueCat setup (annual + monthly offerings): SDK and offerings code done (`src/lib/purchases.tsx`); development runs on RevenueCat's Test Store key (`ENABLE_MOCK_PURCHASES` in `.env` is no longer read). RevenueCat logs out on sign-out and account deletion. Hardened (2026-10-23): log in / log out serialized and re-checked before every purchase and restore, no second purchase while Plus is active (Google Play would run two subscriptions), failures told apart (offline, purchases turned off, store account on another Neem account → Restore, store problem; only unexpected ones become Sentry issues), billing-issue hint on the profile, Manage subscription per store with fallbacks, account deletion warns that it doesn’t cancel a renewing subscription. Still needed: products in App Store Connect / Play Console and the offering in RevenueCat, tested in sandbox
- [x] Custom paywall + gating rules + restore purchases (Free vs Plus comparison table on step 1: AI simulations, full timeline, Neem AI Assistant, Skincare Report PDF, compare side by side)
- [x] Plus flow: routine setup after a simulation returns to Home, on save or skip (also when it edits the product's existing routine)
- [x] Skin profile management: Skin Profile card on the face-model page; "Ready to scan" summary before the Scan tab camera; a floating card over the camera (face, skin description, full-screen face preview, "Update"); editor returns where it was opened; simulation snapshots
- [x] RevenueCat webhook → `entitlements` mirror (`sync-entitlement`) + REST fallback

**M6b — My Schedule (routines)** (not in the original spec)
- [x] Routine setup and edit: morning/evening, "Follow product recommendations" or my own days, pause and resume; the product shows the user's own photo from its scan or simulation
- [x] Home: today's tasks card, week strip, tasks per time of day with check-off, product shelf
- [x] Routine reminders: push notifications (Firebase Cloud Messaging) at the chosen times, with snooze; sent by `send-routine-reminders`
- [x] Notification inbox (`notifications` table, `/api/notifications`, `src/app/notifications.tsx`): every reminder and "simulation ready" push is kept once per user (facts only, written in the app's language); "Notifications" in the menu with an unread badge; read all and clear all at the bottom, and per notification open (marks read), mark read, delete, or swipe it away (either direction) to delete

**M7 — Settings & compliance**
- [x] Profile/settings: language and appearance (Light/Dark/System) in the side menu; subscription details, manage and restore on the profile; delete account (data + ImageKit images, `delete-user`)
- [x] `events` funnel logging (migration 0026): server-side events at each funnel step, Plus events from the RevenueCat sync, paywall views from the app; unlinked on account deletion; `npm run db:funnel` prints the funnel by day and the abuse signals (sign-ups per email domain, disposable domains, free credits used without a return)
- [x] Product photos trimmed after 30 days (migration 0027, Inngest cron `trim-scan-photos`, daily 03:30 UTC): the label photo is deleted and the front photo replaced by a 640 px copy, which simulations and routines then point to; safe to rerun. Privacy Policy and the privacy center say so
- [ ] Privacy/disclaimer copy, store metadata: in-app disclaimers done; Terms, Privacy Policy and Help & Support hosted on the website and linked from the app (`EXPO_PUBLIC_TERMS_URL` / `_PRIVACY_URL` / `_SUPPORT_URL`). Kept in step with the app (Skincare Report and single-simulation reports, voice input in the assistant and the skin description, AI-content reporting, Compare side by side, the History redesign; `website/LEGAL_REVIEW.md` audited 2026-10-21 and 2026-10-23 (age, medical acknowledgement, Apple revocation, update screen); iOS microphone and speech prompts in EN/FR/AR name both voice uses). Still needed: legal placeholders filled (entity, address, governing law, retention; `website/lib/site.ts`), attorney review, App Store privacy labels / Play Data safety (incl. how to declare on-device speech recognition), store metadata
- [x] Profile: change or remove the profile photo (stored by Clerk) and edit the name, shown at once while Clerk saves (`src/lib/profile-edits.ts`, `edit-profile`)
- [x] Change password (email accounts, Edit profile → Change password): current password + new twice, checked by Clerk on the server; or "Forgot your current password?" → 6-digit email code (Clerk session reverification) → new twice, accepted for 10 minutes after the code (`fva` claim); other devices signed out (`src/app/change-password.tsx`, `POST /api/me/password` in `src/lib/server/routes/me/password.ts`, rules in `src/lib/server/password-change.ts`, unit-tested). EN/FR/AR, Support page and LEGAL_REVIEW updated
- [x] "Remember me" on the email sign-in and sign-up (on by default): on fills in the email next time (app preferences, never the password) and keeps the session; off forgets it and signs out at the next launch, behind the splash, after unregistering the phone from reminders (`src/lib/remember-me.ts`, `src/app/_layout.tsx`). Apple and Google sign-ins always stay signed in. Privacy Policy (Stored only on your device) updated in EN/FR/AR
- [x] Sign-in and sign-up errors without a translated message are reported to Sentry with their Clerk code (`auth: unmapped_error`), so each gets its own message next
- [x] Menu: Support (Help & Support, Report a problem, Rate Neem, Share Neem), Privacy & legal, app version. "Rate Neem" opens the store's review page (hidden on iOS until `EXPO_PUBLIC_APP_STORE_ID` is set)
- [x] Privacy center: what Neem keeps, notifications, name and photo, request a copy of the data (email), legal documents, delete account (`privacy-center`)
- [x] Skincare Report (PDF, Neem Plus; `/api/report` answers 402 for Neem Free, whose menu row and History's report button open the paywall instead): "Skincare Report" in the menu (Your skin) and the report button at the top end of History open one bottom sheet (`skincare-report`, a transparent modal route drawing the app's own sheet: backdrop, slide-up, solid cream surface; closes from the backdrop, the ✕ or Android back, but not while a PDF is being made). Complete report (all history) or Periodic Journey Report (last 7/30/90 local days, 30 by default; the current profile and routine shown as a labelled snapshot). `GET /api/report` reads only the user's own records (no model calls, no generation; simulations use their frozen profile); the app embeds print-sized WebP images, lays out the HTML (`src/lib/report/`) and prints it on the phone with `expo-print`, then opens the share sheet (`expo-sharing`) or the system preview. The PDF: the Neem lockup with its tagline on the cover, one faint Neem watermark per page, and page-sized sheets laid out by a script in the print view (tables split by row with their header repeated; iOS sheets drawn at WebKit's 1.25 print scale; Android's print view runs no script and keeps the plain flow). Each run has its own private cache folder, deleted when the PDF is replaced or its screen or card closes; runs older than an hour are swept.
- [x] Skincare Report checked on an iPhone in EN, FR and AR (layout, pages, watermark, share sheet)
- [ ] Skincare Report on Android (plain flow without the watermark) and in Dark mode on the sheet
- [x] Report a problem: topic, description and optional screenshot sent as Sentry user feedback, with an email fallback (`report-problem`)

**M9 — Neem Assistant (Neem Plus)** (not in the original spec)
- [x] Tab bar: Home · Assistant · History in the native iOS bar; Scan as a round glass button floating above the bar's end (`scan-button.tsx`); Android's glass bar has Scan as a separate round button at its end
- [x] Neem Assistant tab (`(tabs)/assistant.tsx`, edge to edge above the native tab bar; Back leads to Home; the message field narrows on a spring to sit beside the floating Scan button): the Neem leaf as the assistant's sign (`leaf-badge.tsx`, `brand/neem-leaf.tsx`; also its tab icon, labelled "Neem AI"), the routine photo as backdrop (night version in dark mode), a glass top bar (Back, Neem with its state, "⋯" options), conversation with suggestions, thinking state, failed-message retry (same request id), action cards (confirm, working, done, failed, cancelled, expired), simulation/product/scan cards, new conversation; for Neem Free the tab opens the paywall directly (no in-between screen; reached another way, it goes to Home with the paywall over it)
- [x] Server (`src/lib/server/assistant*.ts`, `/api/assistant`, `/messages`, `/actions/[id]`): Plus checked on every request; OpenAI tool calling (`toolTurn`) over user-scoped reads (skin profile, scans, routines and tasks, simulations) and proposals; conversation memory kept apart from the data (always re-read through the tools); 80 messages/day; at most 4 model turns and 10 tool calls per message; cost per call in Sentry (task `assistant`)
- [x] Actions run the existing code paths once confirmed, with the action id as request id: `createSimulation` + `simulation/requested` (same pipeline, Plus image tier, the 5-a-day limit, one run at a time; results land in History; the assistant knows the limit and the live count), `routine/update.requested` (pause/resume), `setTaskCompleted`. Duplicate offers are reused; re-simulating the same product on the same profile needs the user's explicit OK; offers lapse after 24 h
- [x] Skincare Report from the assistant: asked for a report, summary or PDF of their skincare or journey, it calls `prepare_report` (complete, or the last 7/30/90 days) and shows a report card; "Create PDF" makes it on the phone from the latest records (same code as the report sheet, `useReportPdf`), with the wait in the card, then the share sheet. "Make my skincare report" is one of the suggestions
- [x] Account deletion removes the assistant's conversations, messages and actions
- [x] Voice input in the assistant (`expo-speech-recognition`, `src/lib/use-dictation.ts`): a microphone in the message field; the first tap asks for the microphone (and speech recognition on iOS), with Settings offered once it's refused. While listening, the field becomes a bar with the words as they're recognized, a live waveform from the microphone level (`voice-wave.tsx`, UI thread) and cancel / done; the text then lands in the field to check before sending. Spoken language apart from the app's: a pill in the listening bar (EN / FR / عربي, tap for the next; remembered; switching mid-sentence keeps the words), starting from the last one used, else the app's; on Android 14+ with all three installed, Google's automatic switch between them moves the pill too. On the device when the language is installed there (else Apple's or Google's speech service); Neem never gets the audio. Stops on its own after 60 s. Image picker's `microphonePermission: false` (which blocked RECORD_AUDIO app-wide) now carries the microphone text; FR/AR iOS prompts in `languages/`
- [x] Voice input checked on an iPhone (live text, waveform, speaking another language than the app's with the pill)
- [ ] Voice input on Android, and with the permission refused or speech services turned off
- [ ] Visual QA of the full-screen assistant in Light, Dark and Arabic (needs the dev server)

**M10 — Home screen and lock screen widgets** (not in the original spec)
- [x] Three widgets from the app's own records (`src/lib/widgets/`): **Daily Routine** (the time of day's tasks with product photos and progress, ticked on the widget; iOS small/medium/large, Android resizable 4×2), **Quick Actions** (Neem AI and Scan; iOS medium with both, small and Lock Screen circular/rectangular/inline with one action chosen by long-press, Scan by default; Android 2×1, also offered for the lock screen where Android allows it, 16 QPR2+), **Simulations & Report** (latest saved simulation's Day 0 | Day 90, labelled AI illustration, an earlier one, Download report and View history; iOS small/medium, Android 4×2). iOS: `expo-widgets` (WidgetKit, App Group `group.com.houcine-expo.neem-ai-app`, iOS 17.0 for the app and the extension, `src/widgets/ios/`); Android: `react-native-android-widget` (`src/widgets/android/`, drawn by a background task from the files the app writes; `expo-widgets` is excluded from Android autolinking, its Glance module clashed with WorkManager)
- [x] Sync (`useWidgetSync`): on launch, on return to the foreground (at most once a minute), after routine changes, ticks, assistant actions and a newly saved simulation, and on a language change. Ticks made on the widget are kept by the widget and sent by the app through `PUT /api/routines/<id>/tasks` (iOS when the app next opens; Android at once when the app is running, else when it opens). Product photos and simulation frames are copied as 192 px thumbnails (`/api/routines?pw=`); signing out deletes them with the snapshot and any unsent ticks
- [x] Taps (`neemaiapp://widget/…`, `src/app/+native-intent.tsx`): held until the app is open (through sign-in), then Home, the product's routine, Neem AI (paywall on Free), the Scan camera, History, a simulation, or the Skincare Report sheet over History (paywall on Free)
- [x] Lint, typecheck, unit tests (`src/lib/widgets/model.test.ts`); iOS widget layouts executed in a stub of the widget runtime and Android layouts through the library's tree builder (all sizes, light/dark, LTR/RTL); `expo prebuild` in a copy of the project, then an iOS simulator build (app + `ExpoWidgetsTarget.appex`) and an Android debug APK (three widget receivers) both succeeded
- [x] Signed out (or never signed in), every widget shows a welcome instead of an empty message: the routine header's leaf photo (sunlit in light mode, the night version in dark; cropped by ImageKit to its top square and mirrored in Arabic) under a canvas scrim, the Neem symbol, its own title and line, **Sign in** (`neemaiapp://widget/signin`, straight to the sign-in screen) and **Discover Neem** (the app's welcome); the large Daily Routine lists what Neem does; small sizes are one Sign in tap; Lock Screen and Android 2×1 become a "Sign in to Neem" line. The photo and symbol live in a `brand` folder that signing out keeps. iOS widgets run with `contentMarginsDisabled` (the other layouts pad 16pt themselves). Lint, typecheck, unit tests; iOS and Android layouts executed in stubs (all sizes, light/dark, with and without the photo, LTR/RTL)
- [ ] On a device or simulator: add each widget (iOS Home Screen and Lock Screen, Android home screen), tick a task and see it on Home after opening the app, every tap's destination, light/dark, Arabic (rows mirrored by hand on iOS; on Android mirrored when Neem's and the phone's directions differ); signed out: the welcome's photo fills the widget edge to edge, Sign in opens sign-in, and the signed-in layouts keep their margins
- [ ] App Store / Play: the App Group must exist for the app id (EAS syncs it on the next `eas build`); iOS widget gallery names and the Quick Actions option names are localized EN/FR/AR (`plugins/with-widget-strings.js` adds `Localizable.strings` to the extension; checked with a prebuild); needs a rebuild

**M8 — Release readiness**
- [x] Crash screen: a render crash anywhere (providers included) goes to Sentry and shows a calm full-screen card with Try again (restarts the JavaScript), instead of a blank app (`Sentry.ErrorBoundary` in `src/app/_layout.tsx`, `src/components/states/blocking-screens.tsx`; EN/FR/AR)
- [ ] Update control: minimum store version per platform from `GET /api/app-version` (`MIN_APP_VERSION_IOS` / `MIN_APP_VERSION_ANDROID`; unset = no minimum), checked on launch and on return to the foreground; an older install shows only "Time to update Neem" with the store link (`useUpdateRequired`, `src/lib/app-version.ts`, unit-tested). Checked on the simulator. `expo-updates` installed with `runtimeVersion: fingerprint` for EAS Update. Still needed: `eas init` + `eas update:configure` (adds the project id and `updates.url`), a rebuild, and `EXPO_PUBLIC_APP_STORE_ID` so the iOS button opens the App Store (the website until then)
- [x] One-time "not medical advice" acknowledgement before the first simulation: a sheet on Continue of the relevance screen (free and Plus flows) and on confirming a simulation offered by the Neem Assistant; "I understand" goes on at once and is kept on the account (`users.disclaimer_accepted_at`, `POST /api/me/disclaimer`, migration `0025`), "Not now" starts nothing. Checked on the simulator in EN and AR
- [x] Minimum age 16: the sign-in consent line has the user confirm they are 16 or older (`MINIMUM_AGE`, `src/lib/legal.ts`), the website's Terms and Privacy say 16 (`website/lib/site.ts`). Still needed at submission: App Store age rating 16+ and Google Play target audience 16+
- [ ] Sign in with Apple revocation on account deletion (Guideline 5.1.1(v)): on iOS, an Apple-linked account confirms with the Apple sheet when deleting; `DELETE /api/me` trades the code for a token and revokes it, only for the Apple ID linked to the account, never blocking the deletion (`src/lib/server/apple.ts`, unit-tested). Still needed: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (a Sign in with Apple .p8 key) in the server env, then one deletion tested on a device
- [ ] Skin-tone QA: a simulation on each deeper-toned face (risk 6), checking the edit keeps the person's skin tone and features
- [ ] Decide hosting (revisit R2) + preview environment
- [ ] EAS Build profiles + device QA (iOS/Android × EN/FR/AR): no `eas.json` yet
- [x] GitHub + CodeRabbit + CI (lint, typecheck, tests): GitHub repo and pull requests in use. `.github/workflows/ci.yml` checks each pull request and `main`: the app (types, lint, tests) and the website (types, lint, compile), with no secrets. Both checks ran and passed on GitHub for the last pull requests (#59, #60), which were merged only after them
- [ ] Store submission

**Cost control** (not in the original spec)
- [x] Reading limits (migration 0028, `src/lib/server/usage-limits.ts`): product readings (photo, label photo, typed name) and skin-description readings count against a rolling 24 hours per user (Free 15 / Plus 40 products, Free 5 / Plus 20 descriptions); the slot is taken before the model call and given back when it fails; `read_limit` (429, with when the next one frees up) shows a calm "try again {{when}}" in EN/FR/AR on the product analysis (only Back) and skin profile (no Retry) screens; old slots swept by `trim-scan-photos`
- [x] Remote settings and kill switch (migration 0029, `app_config`, `src/lib/server/app-config.ts`, 30 s cache, last known settings kept when the table can't be read): `simulationsPaused` (new simulations, retries, unlocks and the assistant's offers), `readingsPaused`, `assistantPaused`, `plusDailySimulations`, `readLimits`, `dayZeroDailyCap` (0 pauses Day 0), `assistantDailyMessages`; changed with `npm run config` (`set`, `reset`, list). Paused answers `ai_paused` (503): "A short break" message in EN/FR/AR, also from the Scan tab's check before a photo is sent; the assistant gets the live limit in its prompt. The "used your simulations" messages no longer say 5. Unit-tested (`app-config-values.test.ts`). Lowering `plusDailySimulations` is an emergency lever: the paywall, website and Terms still say 5
- [x] In-app review prompt (`expo-store-review`, `src/lib/review-prompt.ts`): the store's rating sheet once per install, about 2 s after a simulation's routine is saved (free and Plus flows), never from a button (`reviewAsked` in preferences); not shown on TestFlight. Needs a rebuild
- [ ] On a device: the limit and paused messages in Light, Dark and Arabic; the review sheet after saving a routine (development builds show it on iOS; Android shows it only for builds installed from Play)

**Stability** (not in the original spec)
- [x] Stuck runs recovered (`recover-stalled-runs`, Inngest cron every 5 min, `src/lib/server/stalled-runs.ts`): a simulation in queued/planning/generating with no progress on it or its frames for 15 min (the run never started, e.g. `inngest.send` failed after the insert, or died without `onFailure`) is ended as failed (`stalled`): finished frames kept, Retry offered, the free credit given back, "one at a time" no longer blocks; a late run of it is cancelled (`simulation/stalled` in run-simulation's `cancelOn`) so it can't race a Retry; each one reported to Sentry (`area:simulation`). Personalized faces pending for 15 min are ended the same way (Day 0 then uses the face photo)
- [x] Request timeouts in the app (`src/lib/api.ts`): every `useApi` call gives up after 20 s, AI readings (product, label, typed name, relevance, skin) after 90 s, assistant replies after 150 s (shown as "No reply yet", Try again picks the reply up), the ImageKit photo upload after 60 s; a timeout is a `RequestTimeout` (a TypeError), so screens show their usual "check your connection" with Try again, and resending is safe (request ids)
- [x] Orphaned uploads deleted (nightly, `trim-scan-photos`): product photos in `neem/users/<id>/scans/` 1 to 7 days old that no scan, simulation or routine points to (an abandoned or refused scan) are deleted from ImageKit; the server's own copies and every other folder are never touched
- [x] "Couldn't finish" push (`notifySimulationOutcome`, `src/lib/server/simulation-notifications.ts`): with Notify me on, a simulation that fails (its run failed, frames incomplete, or ended as stalled) sends "Your simulation couldn't finish. Tap to try again. It doesn't count against your simulations." (EN/FR/AR) instead of nothing; same push type and tap as "ready" (`failed: "1"`), so it opens the simulation on its Retry; kept in the inbox as `simulation_failed` (retry icon). Unit-tested
- [x] Images that fail to load (`src/components/app-image.tsx`, used by every in-app image instead of expo-image's): one more try after 1.5 s, then the image keeps its place and shape filled with the studio tone (light and dark) instead of a blank hole; same props and statics as expo-image's. Widgets keep their own images
- [x] `GET /api/health` (public, no user data, no-store): 200 with the database answering within 5 s and which AI features are paused in app_config, else 503; for an uptime monitor
- [x] Dependencies: `npx expo install --fix` brought 10 Expo packages to the SDK's patch versions and removed the second `@expo/ui` (it was installed twice, which a native build can't hold); `expo-doctor` passes 21/21. Needs a rebuild
- [x] `/api/inngest` guarded (`src/lib/server/routes/inngest.ts`): a production build answers 503 to every request, and logs why, when `INNGEST_DEV` is set or `INNGEST_SIGNING_KEY` is missing, so a dev-mode flag on a deployed server can't let anyone run functions (account deletion included)
- [x] Upload cap (`uploadSlot`, `/api/uploads/auth`): signed photo uploads count per user over 24 hours like the readings (`ai_reads` kind `upload`), at twice the product-reading limit (front and label photo per reading), from `readLimits` in app_config; refused while readings are paused; the app shows the same "try again {{when}}" message
- [x] Android permissions trimmed (`android.blockedPermissions` in `app.json`): storage read/write and "draw over other apps" removed (`tools:node="remove"`, so a library can't add them back); the app asks only for camera, microphone (voice input), internet and vibration, plus what libraries' notification and widget parts merge in. Needs `npx expo prebuild --clean` and a rebuild
- [x] Not-found screen (`src/app/+not-found.tsx`): an unknown route shows Neem's calm "This page doesn't exist" card (EN/FR/AR, light/dark, the leaf backdrop) with "Go to Home", which leads to the welcome when signed out, the free simulation while it's open, else Home
- [x] iOS export compliance: `ios.config.usesNonExemptEncryption: false` (`ITSAppUsesNonExemptEncryption` in Info.plist; Neem only uses HTTPS)
- [ ] On a device: a request on a throttled connection (Network Link Conditioner) shows the network message, then Try again works; a simulation whose run is stopped in the Inngest Dev Server is ended after 15 min with Retry and, with Notify me on, the "couldn't finish" push (tap opens Retry; inbox row in Light, Dark and Arabic); an image that fails (airplane mode on a fresh screen) shows the studio fill

**App-wide UX**
- [x] Motion system shared with the website (`src/theme/motion.ts`, `src/components/motion/`): rise-in entrances, cascades, spring presses, count-ups; entrances start as the launch splash lifts; off with Reduce Motion. Entrances start at 3 % opacity, never 0, because Liquid Glass doesn't render under a fully transparent parent
- [x] Tab bar: tapping the active tab scrolls Home or History back to the top
- [x] Front-end performance pass (no UI change): the tab header's typewriter pauses while its tab is out of sight; the side-menu layout no longer re-renders the tabs on inbox changes; one shared Reduce Transparency check for all glass; the reminder wheel fades its rows on the UI thread; reloads and polls that bring nothing new keep what's shown (`src/lib/same-data.ts`); no always-on Sentry session replay in development
- [x] Home's "Set up a routine" uses the latest saved simulation's product (or opens Scan a product), never a sample product; routines saved from the old sample still read as such (`isLegacySample`)
- [x] Skin simulation speed pass (no UI redesign): stage timings for description reading, reference download, image edit, storage and checks (`src/lib/server/timing.ts`, `[timing]` logs + Sentry Logs `area:ai_timing`); the Day 0 edit streams 2 partial images, shown on the profile face under the scan line while it is made (`personalized_faces.preview_path`); identical Day 0s are reused across users (assumption 5); Day 30 and 60 are blended steps between Day 0 and Day 90 (a real Plus timeline had Day 30, 60 and 90 equally clear; now each day is a visible step, ready with Day 90, and about $0.15 less per Plus timeline); Neem Plus generates with the free simulation's image settings (Sunburst high: GPT Image 2 medium painted a crackled texture over the face model's skin), affordable now that only Day 90 is generated
- [x] Instant buttons: no spinner on buttons; the wait shows on the next screen (exceptions: sign-in codes, purchases)
- [x] No spinners anywhere: content loads show skeletons in the shape of the content; short in-place waits show pulsing dots (`src/components/skeleton/`)
- [x] Edit routine header photo: night version in dark mode (`edit-routine-dark.png`), sunlit version in light mode
- [x] Routine setup/edit: pulled down past the top (iOS bounce), the header photo, its text and the rounded sheet stay put; only the cards follow the finger
- [x] Account loading illustration: the Neem loader of `design/neem-loading.svg` (breathing halo, the mark's forms and leaf lighting up in turn, indeterminate progress bar), ported to `src/components/brand/neem-loader.tsx` on one UI-thread clock, light and dark tokens, mark still with Reduce Motion (bar keeps sliding, slower), frozen without the bar on an error, not mirrored in Arabic

**Observability** (not in the original spec)
- [x] Sentry user feedback from Report a problem (topic tag, screenshot, replay when one was recorded)
- [x] Report AI content (App Store / Google Play): "Report a problem with this simulation" in the simulation's About sheet (with the day on screen), a "Report a problem with this…" link under every other AI output (timeline summary, skin profile, product analysis, relevance) and "Report this reply" under each stored Neem Assistant reply, through Report a problem. Each subject has its own reasons, always with "Offensive or inappropriate"; a reason is enough (the note is optional). Sentry user feedback, an assistant reply's text attached; the email fallback carries the id too. *Part of 7.11 since Dec 2026: same form, tags `report.*`, `report.subject:<id>` finds every report on a simulation*
- [x] Billing trail: purchase and restore outcomes (app) and Plus refreshes / RevenueCat webhooks (server) as Sentry logs; billing errors as issues, tagged `area:billing`
- [x] Quieter development logs: push registration is skipped on the iOS Simulator (no APNs there); RevenueCat isn't configured twice after a JavaScript reload (`Purchases.isConfigured`)
- [x] AI cost monitoring: every OpenAI call as a `gen_ai` span with model, task (`day0`, `timeline_frame`, `assistant`, structured tasks), tokens and cost in USD (`aiCost`, unit-tested)

**Website** (`website/`, not in the original spec)
- [x] Next.js static site on Cloudflare Workers (`neem-website.neemai.workers.dev`, `npm run deploy`): landing page with liquid-glass navbar, app splash intro, animated hero leaves, scroll motion; light/dark/system; images from ImageKit
- [x] Legal and help pages: Terms of Service, Privacy Policy, Help & Support, Contact us (opens the mail app), About us; drafts traced to the code in `website/LEGAL_REVIEW.md`
- [x] Landing and legal pages in step with the app (2026-10-21): Plus lists Compare side by side; FAQ, Support, Terms and Privacy cover the single-simulation report, comparing simulations, the new History layout and speaking the skin description
- [x] Pre-launch work in step (2026-10-23): Terms (age confirmed at sign-up, the one-time medical acknowledgement, Apple revocation on deletion, required app updates), Privacy (acknowledgement date kept on the account, Apple revocation on deletion), Help & Support (minimum age, the medical acknowledgement, Apple confirmation when deleting, "The app asks me to update", the crash screen), minimum age 16 filled in; landing FAQ says 18 face models from fair to deep skin, and the face carousel shows the three new faces
- [x] Blog (`website/app/(en)/blog`, posts in `website/lib/blog/posts/`): 26 English skincare guides (ingredients, routines, sunscreen, skin types, AI and privacy), topic pages and RSS; "How Neem works" embedded in the AI simulation post
- [x] French and Arabic site (`/fr`, `/ar`; English stays at `/`): every page, the landing demos, the legal pages (the English version prevails; attorney review covers the translations) and all 26 blog posts; Arabic right to left with IBM Plex Sans Arabic; language menu in the navbar keeps the page and section; hreflang, canonical and the sitemap list every language; the RSS feed stays English (`website/lib/i18n/`, `website/app/[locale]/`, translations in `website/lib/blog/posts/{fr,ar}/`)
- [ ] Custom domain

**Proposed for v1** (reviewed 2026-10-23; not started, waiting for the owner's go)
- [x] Automatic cost guard (migration 0034, `src/lib/server/ai-costs.ts`): every OpenAI call adds its cost to the day's total (`ai_costs`: per Morocco day, task and model; a model without a known price counts at the dearest one), and while today's total is over `dailyAiBudget` (`app_config`, $25 by default, `npm run config -- set dailyAiBudget 40`) new simulations, retries and unlocks are paused. Worked out when the settings are read, not switched by a cron: it opens again at midnight or when the budget is raised, and never changes the owner's own `simulationsPaused`. One Sentry alert a day (`ai_budget_days`); `/api/health` lists `budget`; the admin overview shows today's and the last 30 days' cost. Tested on the database (20 calls at once, crossing the budget, the next day); not yet seen with a paid call (OpenAI credit is used up)
- [x] Wrong product in the shared cache (risk 9; migration 0035, `src/lib/server/scan-reports.ts`): "Report a problem with this analysis" still reaches Sentry, and is now kept with what the person saw (`product_scan_reports`). A shared scanned product is held back at once (`products.sharing`): other people's scans and routines go by their own reading until an admin decides in the dashboard's Scan reports (share it again, or stop sharing). A marketplace product stays on sale and waits in the same list, since Neem reviewed it and one report must not take a shop's product out. One report per person and scan; deleting the account keeps the report without the person or their words. Also fixed: every new scan overwrote the shared category. Tested on the database; the report sent from the app and the admin page signed in are for the owner to check
- [x] Self-serve data export (migration 0036, `src/lib/server/data-copy.ts`): "Request a copy of my data" in the privacy center emails a private link (3 days, 3 requests a day, a new one replaces the old; only a hash of its key is stored). It opens `/my-data` on the website, where the browser gathers the data (JSON) and the photos and makes the ZIP: the API's hosting plan leaves a request too little time for it, and this way Neem keeps no second copy. A test fails when a new table with a `user_id` is neither in the copy nor listed as left out. Tested end to end with a made-up account and the email intercepted; a real email and the request from the app signed in are for the owner to check. In production the website must be deployed first, with its address in `WEB_ORIGINS`
- [x] Over-the-air updates during a session (`src/lib/app-updates.tsx`, rules in `app-update-rules.ts`): on return to the foreground (at most every 10 minutes) the app asks for an update and downloads it quietly. It restarts into it only on a return after 15 minutes or more away, on Home, Cart or Profile, with nothing open, no notification or widget opening a page and no touch yet; otherwise the update waits for the next such return or the next cold launch. The crash screen looks for one too, so Try again can start the fix. An update that couldn't start is reported to Sentry. Off in development builds. Walked through with stand-ins for the phone and Expo's service; not yet seen in a release build, which needs a published update (`eas update`). An update only reaches builds of the same app version: raise the version whenever native code changes

**v1.1**
- [x] Push notification "your result is ready": the Notify me capsule on the Preparing screen turns it on or off (`/api/simulations/[id]/notify` POST/DELETE, `notify_when_ready`). Preparing has no way back (no back button, swipe or Android back); Neem Plus gets "Go home" while the run continues
- [x] Android tab navigation: ships at launch with the JS glass tab bar (decided 2026-10-23; iOS uses native tabs). Device QA is part of M8

## 6. Delivery
- **Environments:** **start local-only**: Expo dev server serving the API routes, the Inngest Dev Server, a Neon dev branch and a Clerk dev instance, with nothing deployed. Added later: preview (Neon branch, EAS Hosting preview), production. EAS Build profiles development/preview/production. EAS Update channels per environment. Each deployed environment needs the same keys as `.env`, including the pre-launch ones: `MIN_APP_VERSION_IOS` / `_ANDROID` (optional), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (Apple revocation) and `EXPO_PUBLIC_APP_STORE_ID` once the app is listed.
- **Repo:** GitHub, with CodeRabbit on PRs. CI runs `expo lint`, `tsc --noEmit` and unit tests.
- **Quality bar / done:** the full loop works on a physical iOS and Android device in EN, FR and AR (RTL); purchase and restore work in sandbox; failures refund credits; Sentry receives client and server errors; account deletion removes the user's data and images.
- **Team/timeline:** solo, about 6–8 weeks to store submission.

---

## 7. Marketplace (v2): Neem becomes a skincare marketplace for Morocco
Agreed in the alignment interview of 2026-12-22. Sources: `docs/Neem_Marketplace_Experience_Vision.docx` (the vision) and `design/Home-page-new-vision.png` (the new Home). Sections 1–6 above remain the spec of the simulation engine, which the marketplace keeps and builds on. Where this section disagrees with them (out-of-scope list, tabs, sign-in at launch, website), this section wins. There are no real users yet, so data and flows can be reshaped freely: no migration of old accounts and no "what's new" screens.

### 7.1 Product
- **Promise:** discover, understand, simulate and buy skincare in one place. "Less effort. More experience."
- **Buyer loop:** Home / Explore / search → product card → **Simulate** (straight into the engine with that product loaded) or **Add** → product page → cart → one checkout → orders → review.
- **Seller loop:** open a shop (free) → admin approves → list products (match the catalog, or create one) → set price and stock for each variant → receive orders → call the buyer to confirm → ship → delivered.
- **Neem admin:** approves shops and new catalog products, confirms which products can be simulated, verifies shops, and handles disputes and enforcement.
- **Monetization unchanged:** simulation credits + Neem Plus (section 3) are the only revenue. Opening a shop, listing and selling are free, with no commission.
- **Rules from sections 1–6 that still hold:** EN/FR/AR with RTL, light/dark/system, ImageKit for every image, luxury glass, instant buttons, skeletons instead of spinners, no medical claims.

### 7.2 Decisions (from the interview)
**Buyers**
- **No sign-in on launch:** first launch is language picker → marketplace Home as a guest.
- **What needs an account:** Simulate and Favorites (later also following a shop). Everything else works for guests, including the cart and checkout.
- **Guest checkout:** name, phone, city and address, with no OTP. A number can only have a few orders waiting for a shop's call, and an admin can block one (7.6, guest-order safety). Guests follow their order through a private link (order token). Signing up later claims past orders made with the same phone number.
- **Checkout:** one checkout for the whole cart, split into **one order per shop**, each with its own delivery fee and status.
- **Payment:** cash on delivery, in practice. Neem never holds money. The shop calls the buyer to confirm.
- **Delivery:** each shop chooses the cities it ships to and a fee for each (optionally free above X MAD). Checkout says the shop will contact the buyer to confirm details. More delivery providers come later.
- **Stock and order lifecycle:** stock is reserved when the order is placed.

  | Order outcome | What happens to the reserved stock |
  |---|---|
  | Placed → Confirmed (the shop's call) → Shipped → Delivered | Deducted |
  | Rejected by the shop, cancelled by the buyer (allowed until it ships), or unconfirmed after 48 h (auto-cancelled) | Released |

- **Returns:** Neem sets **one return policy** for the whole marketplace. Assumption: 7 days after delivery for unopened products, following the 7-day withdrawal right for distance sales in Moroccan law 31-08.
  1. The buyer asks for a return in the app.
  2. The shop accepts or refuses.
  3. A refused return can be escalated to a **dispute**, which an admin decides.
  4. If the buyer wins, the shop must refund or replace. Admins enforce this with a warning, then hiding the shop's listings, then suspending the shop. All of it is recorded on the shop.
- **Reviews:** only for **delivered orders**. The buyer rates the product and the shop and is labelled "verified purchase" automatically. A shop's rating is the average of its reviews.
- **Shop–buyer contact:** phone and WhatsApp links on both sides. In-app chat: 7.12.

**Simulation in the marketplace**
- **From a listing:** Simulate on a card or product page reuses the buyer's saved face and confirmed skin profile and skips scan and analysis, because the catalog product supplies the product data. It goes straight to relevance → preparing. Only the first time does it ask for a face and a description.
- **Context is kept:** search, filters, scroll position and the product. After the simulation, "Back to product" and the shop's offers are one tap away.
- **Simulatable products:** AI proposes the flag when a product is created (a topical skincare product with a known ingredient list; not makeup, supplements, tools or fragrance), and an admin confirms it. Only confirmed products show the "AI Simulate" badge and button.
- **Scanning:** scanning any product still works. If the scan matches a catalog product, the analysis and the simulation show "Available from N shops, from X MAD". Scans that don't match stay private and never enter the catalog.

**Sellers**
- **Opening a shop:** any signed-in user can open one, from a clear "Open your shop" entry (Profile, Home footer, web).
- **Two tiers:**
  - **Approved:** a light check of the profile, phone/WhatsApp, city and an optional Instagram link, done by an admin. Enough to sell.
  - **Verified badge:** granted after the shop uploads business documents (ICE / RC or auto-entrepreneur card, plus ID), which are stored privately.
- **Team:** one shop per account, with **team members**.
  - **Owner:** everything.
  - **Staff:** products, offers, stock and orders, but not settings, team or verification.
  - Invitations by link.
- **Catalog:**
  - **Product** (shared, admin-owned): brand, name, description, ingredients (INCI), category, attributes, images, **variants** (sizes or formulas) and simulation configuration.
  - **Offer** (per shop): one per product, with price in MAD, promotion and stock **for each variant**, plus delivery and seller details.
  - Several shops can sell the same product, each with its own offer.
- **Moderation:** the shop is approved once. An offer on an existing catalog product goes live at once. A brand-new product (with its first offer) waits for an admin to review its shared data. Sellers suggest corrections to shared data, and admins apply them.
- **AI rule:** AI never invents ingredients, concentrations, claims or usage instructions from an image. Anything uncertain is flagged for the seller to confirm. Usage instructions appear only when the source or the seller confirms them.

**Platform**
- **Tabs:** Home, Categories, Simulate, Cart, Profile (iOS native tabs, Android JS bar; keep both in step), always in place. *(Dec 2026 redesign, 7.9: the cart is back in the bar and nothing floats over the pages.)*
  - **Home:** search, the city picker, categories, "See it on your skin" and "Ask Neem", deals, "Shops you can trust" and the products.
  - **Categories:** search, filters and categories (route `explore`).
  - **Simulate:** starting simulations only (scan any product, or simulate a saved or favorite product).
  - **Cart:** the cart grouped by shop, then checkout.
  - **Profile:**
    - Orders, Favorites and browsing history.
    - Simulation **History**, **Compare** and **My routine** (moved here from today's tab and Home).
    - "Open your shop" / "My shop".
    - Settings (its own page): account, appearance, language, notifications, legal.
  - **Neem Plus:** opened from the "Ask Neem" tiles and rows (no floating button).
- **Neem Plus assistant:** as today, plus it recommends real marketplace listings (product cards with Simulate / Add) matched to the skin profile, and helps with orders (status, what happens next).
- **Search:** hybrid.
  - Postgres full text plus `pg_trgm` fuzzy matching over names, brands, ingredients, categories, concerns and shops.
  - Natural-language queries ("serum for dark spots under 200 MAD") also get a small AI call that pulls out category, concern, ingredient and price filters, cached by normalized query.
  - Filters: price, brand, shop, category, ingredients, concerns, availability and city.
- **Web:** the Next.js site at neemai.app (`website/`) becomes a real app.
  - The **full buyer marketplace** (browse, product and shop pages, cart, checkout, orders). Simulation stays mobile-only, with "Simulate in the app".
  - The **seller dashboard**, with team access.
  - The **Neem admin dashboard**, in English only.
  - Marketplace and seller areas in EN/FR/AR with RTL, light/dark and the same glass design.
- **Backend:** the **Expo API (EAS Hosting) stays the single backend** for everything that writes or uses AI: cart, checkout, orders, seller, admin, assistant and simulation. The web calls it with the Clerk session token. **Public pages on the web (products, shops, search, categories) read Neon directly** through a shared read-only data package (same Drizzle schema) and are cached on Cloudflare, to keep traffic off the EAS free plan.
- **Notifications (phase 1):** seller push "New order" (and in-app), and buyer push on status changes (confirmed, shipped, delivered, cancelled) for signed-in buyers. Guests see status on their order link only.
- **Rollout:** phased (7.6), with no hard date. Quality first.

### 7.3 Architecture changes
```
Expo app ──┐                                   ┌─ Neon (one database, one Drizzle schema in src/db)
           ├─ writes / AI → Expo API (EAS) ────┤
Next.js ───┤   (Clerk JWT or guest order token)├─ Inngest (orders, timeouts, notifications, AI jobs)
 neemai.app│                                   ├─ ImageKit (public catalog images; private docs and faces)
           └─ public reads → Neon directly ────┘
              (read-only package, cached on Cloudflare)
```
- **Public API routes:** the router today verifies a Clerk JWT on every request. Add a short list of public routes: catalog reads, search, guest cart pricing, guest checkout, and order-by-token. Each one is rate-limited, has no user data in its responses, and is idempotent by request id like the rest.
- **CORS:** the Expo API allows the neemai.app origins (production and preview) for the web's calls.
- **Shared code:**
  - The Drizzle schema plus pure marketplace logic (prices, delivery fees, splitting the cart into orders, status transitions, the return window) move into a module both projects import, e.g. `src/shared/marketplace/`, unit-tested.
  - The web imports it read-only. Writes only ever happen in the Expo API.
- **Website deploy:** from static export to server rendering on Cloudflare Workers with `@opennextjs/cloudflare` (wrangler is already set up). Clerk for Next.js. The Neon serverless driver over HTTP. The marketing pages, blog and legal pages stay static.
- **Images:** catalog and shop images are **public** ImageKit files served through size, format and quality transformations (thumbnails on cards, progressive on the product page). Verification documents and faces stay private and signed. Sellers upload with server-signed auth, as today.
- **Inngest:**
  - `order/placed`: split, reserve, notify the shops.
  - `order/status-changed`: notify the buyer.
  - A cron that auto-cancels orders unconfirmed after 48 h.
  - Expiry of the return window.
  - Updating a shop's rating.
  - The search filter cache.
  - The AI simulatable check on new products (and later the AI Product Studio).
- **Assistant tools:** `search_listings` (answers with product cards) and `get_order_status`, added to `assistant-tools.ts`.

### 7.4 Data model additions (proposed; final names settled in the migration)
Money is stored as integer **centimes**, MAD only. Every table that users or sellers write to gets a `request_id` for idempotency, as today.

| Table | Key fields |
|---|---|
| `cities` | id, slug, names (en/fr/ar), region, sort_order (seeded list of Moroccan cities) |
| `brands` | id, slug, name, logo_path, status |
| `categories` | id, slug, parent_id, names (en/fr/ar), icon, sort_order (cleansers, serums, moisturisers, sunscreen, …) |
| `catalog_products` | id, slug, brand_id, name, category_id, description (per locale), ingredients (INCI list + source: label OCR / brand / seller-confirmed), concerns[], attributes jsonb, usage (+ source), images[], status (pending_review/published/rejected/hidden), simulation_status (proposed_yes/proposed_no/eligible/ineligible), simulation_config jsonb, created_by_shop_id, search vector |
| `product_variants` | id, product_id, label (e.g. 30 ml), size_value/unit, sku, sort_order |
| `shops` | id, slug, name, logo_path, cover_path, bio, city_id, phone, whatsapp, instagram, status (draft/pending/approved/rejected/suspended), verified_at, rating_avg, rating_count, strikes, return_policy_ack_at |
| `shop_members` | shop_id + user_id, role (owner/staff), invited_by, joined_at; `shop_invites` (token, role, expires_at) |
| `shop_verifications` | id, shop_id, documents (private ImageKit paths), status, reviewed_by, reviewed_at, note |
| `shop_delivery_zones` | shop_id + city_id, fee, free_over, eta_days |
| `offers` | id, shop_id, product_id (unique together), status (live/paused/hidden), note; `offer_variants`: offer_id + variant_id, price, compare_at_price, stock, reserved |
| `carts` / `cart_items` | cart for a user **or** a device-held guest id; items = offer_variant_id + quantity (the device holds the guest cart and syncs it; prices are always recomputed on the server) |
| `checkouts` | id, user_id or guest, contact (name, phone), city_id, address, request_id, created_at (one per checkout; splits into orders) |
| `orders` | id, number, checkout_id, shop_id, user_id (nullable), guest_token_hash, status (placed/confirmed/shipped/delivered/cancelled/rejected/returned), subtotal, delivery_fee, total, cancel_reason, status timestamps |
| `order_items` | order_id, offer_variant_id, product snapshot (name, brand, variant, image), unit price, quantity |
| `order_events` | order_id, status, actor (buyer/shop member/admin/system), note, created_at (timeline + audit) |
| `return_requests` | id, order_id, items, reason, photos, status (requested/accepted/refused/disputed/resolved_buyer/resolved_shop/refunded), deadlines, admin decision |
| `shop_actions` | id, shop_id, kind (warning/listings_hidden/suspended/reinstated), reason, admin_id (enforcement record) |
| `reviews` | id, order_item_id unique, user_id, product_id, shop_id, product_rating, shop_rating, text, locale, status (visible/hidden) |
| `favorites` | user_id + product_id |
| `recently_viewed` | user_id + product_id, viewed_at (guests keep theirs on the device) |
| `search_queries` | normalized query PK, extracted filters jsonb, created_at (AI filter cache) |
| `admins` | user_id, role (Clerk metadata may be enough; settled at implementation) |

Changes to existing tables:
- `products` (the scan cache) gets `catalog_product_id` so a matching scan links to the shop offers.
- `simulations` gets `catalog_product_id` and `source` (scan/listing). For a listing, the simulation's `product_snapshot` and relevance come from the catalog product instead of a scan (`product_scan_id` becomes nullable).
- `push_devices` is reused for seller and buyer order pushes.
- `notifications` gets order kinds.
- Account deletion also removes shop membership, anonymises the user's orders (kept for the shop's records) and deletes favorites.

### 7.5 Performance targets (from the vision; targets, not guarantees)
| What | Target |
|---|---|
| Marketplace Home | < 2 s on a typical connection |
| Common searches | < 1 s |
| Add-to-cart feedback | < 300 ms perceived |
| Navigation | Near-instant for cached destinations |

Ways to get there:
- Cached Home and catalog reads.
- Paginated catalog lists.
- ImageKit thumbnails with progressive loading.
- Optimistic cart with recovery when the request fails (instant buttons, rule 6).
- Skeletons for loading states.
- Marketplace navigation state kept across simulations.

### 7.6 Progress checklist (marketplace)
Same rules as above: tick an item `[x]` when it's implemented and verified (lint, typecheck, tests, plus the simulator check of rule 4 for UI). Start each phase only when the owner says go.

**P0 — Foundations**
- [x] Schema + migrations for 7.4 (seed cities, categories, a few brands), with shared pure logic in `src/shared/marketplace/` (prices, delivery fees, cart split, order state machine, return window), unit-tested. Built: the marketplace tables at the end of `src/db/schema.ts`, migration `0030_marketplace_foundations` (additive), `npm run db:seed:marketplace` (31 cities, 12 categories, 24 brands), `npm run admin` (grant/revoke/list), money in centimes, Moroccan phone numbers, slugs, localized text; 21 tests. `simulations.product_scan_id` stays required until "Simulate from a listing" (P1), and the catalog search index comes with search (P1)
- [x] Public API routes with rate limits, guest identity (device guest id, order tokens) and CORS for neemai.app. Built: `src/lib/server/public-access.ts` (guest id header `X-Neem-Guest`, rate limits counted in `rate_limits` per hashed IP, swept nightly, order tokens stored as SHA-256), `src/lib/server/cors.ts` (neemai.app, www, localhost:3000, plus `WEB_ORIGINS`; preflight answered in the router), `GET /api/marketplace/meta` (cities and categories, public, cached), `GET /api/admin/me`; the app sends its guest id on every call (`src/lib/guest-id.ts`). The Expo dev server only lets localhost origins through, so test the website against it from localhost:3000
- [x] Guest-first app: language picker → marketplace Home with no sign-in; a sign-in sheet that comes back to the exact action (Simulate, Favorite, Open your shop)
- [x] New tabs (iOS native, Android glass bar): Home, Explore, Simulate, Cart, Profile, plus the floating Neem Plus button. History, Compare and My routine move into Profile. Update `AGENTS.md`'s navigation section
- [ ] Website moves to server rendering on Cloudflare (`@opennextjs/cloudflare`), with Clerk for Next.js, the read-only Neon data package and the shared theme tokens. Marketing, blog and legal pages unchanged. Built (verified in the local Workers runtime, not yet deployed): Next 16.5.3 + OpenNext with the static-assets cache (no R2), no `proxy.ts` (experimental on OpenNext: Clerk runs in the browser), `website/lib/data/` (server-only SELECTs, `NEON_READONLY_DATABASE_URL`), the app's schema, marketplace rules and colour tokens copied in by `npm run web:sync` (a test fails while stale; the website builds on its own). Left: a read-only Neon role, Worker secrets, `npm run deploy`
- [ ] Admin access (role), with an English admin area on the web shell. Built: `/admin` (Clerk sign-in, `GET /api/admin/me` check, no-access and retry states, skeleton, glass sidebar with the coming sections, Overview from `GET /api/admin/overview`: review queues and totals), `noindex`. Left: verify signed in as an admin

**P1 — Marketplace, basic sellers, orders**
- [ ] Reusable **product card** (image, name, brand, shop, price in MAD, AI Simulate badge, Simulate + Add), used everywhere: app and web
- [x] Home as in `design/Home-page-new-vision.png` (greeting, search, Neem Plus banner, categories, Popular right now, Shops you can trust, city picker, notifications bell). Built: real listings from `marketplace/home` for the buyer's city, the city picker as a native sheet (`src/app/city.tsx`)
- [ ] Explore: hybrid search (full text + trigram + cached AI filter extraction) and filters (price, brand, shop, category, ingredients, concerns, availability, city). Built. Also reads everyday searches by their words, in the three languages, before asking the AI (Dec 2026, `src/shared/marketplace/search-words.ts`, tested): price, kind of product, concern, ingredient and brand, one letter off included ("crème hydratante", "سيروم", "serum under 200", "cerve"), so they work without AI credit and cost nothing. Left: a sentence only the AI can read (needs OpenAI credit)
  - Built and checked in the simulator (Dec 2026): search bar, Filters sheet (sort, delivery city, price, category, brand, shop, concern, ingredient with counts), removable filter chips, the "Neem read your search" card from a cached reading, empty state, deep links (`neemaiapp://explore?q=&category=&brand=&concern=&sort=`). Left to tick: one live AI reading, blocked while the OpenAI account is out of credit.
  - Explore improvements (Dec 2026, from Dribbble references): search mode with recent searches, popular brands and live suggestions (`/api/marketplace/search/suggest`); voice search with the existing dictation; "Near you" (approximate location → city, shops nearest first; `expo-location`, needs a native rebuild); quick chips (Deals, AI Simulate, Under 200 MAD); price range slider over a price histogram; "Show only" deals / simulatable; sticky search header; grid/list toggle; the Filters sheet's button stays pinned. Checked in Light, Dark and Arabic, except "Near you" (waits for the rebuild).
- [x] Product page: gallery, identity, offers from every shop (price, stock, delivery to the buyer's city, verified badge, rating), variants, description, benefits, ingredients (with their source), concerns, usage (only when verified), Simulate, reviews, related products. A bottom bar with Add to cart. Built (reviews with the Reviews item): `src/app/product/[slug].tsx`
- [x] Shop page: profile, verified badge, rating, delivery cities, return policy, products, Call / WhatsApp. Built: `src/app/shop/[slug].tsx` from `marketplace/shops/:slug`, opened from Home's shop cards
- [ ] Favorites and recently viewed. Built: `src/lib/server/marketplace/favorites.ts`, `GET /api/favorites`, `PUT`/`DELETE /api/favorites/:slug` (account only; hearts flip at once and sync in the background, kept on the device for launch), `POST /api/marketplace/recent` (the device's list, newest first; signed in, also saved to the account and merged across its devices), the shared hearts on Home, product and shop pages, a "Recently viewed" row on Home, `src/app/favorites.tsx` from Profile › Favorites; both cleared from the device at sign-out. Checked in the app signed in, light/dark, English/Arabic. Left: a guest's recently viewed seen in the app (tested by API only)
- [ ] **Simulate from a listing**: reuse the saved face and confirmed profile, skip scan and analysis, catalog product as the product snapshot, relevance from its ingredients. First time: face → describe. Back to the product and its offers afterwards, with marketplace state kept. Credits and Plus unchanged
- [ ] Scan → catalog match: "Available from N shops" on the analysis and the simulation. Built: `src/lib/server/marketplace/scan-match.ts` (the scan's brand and name against published products by trigram similarity, thresholds checked on the catalog: French packaging and extra words match, another product of the brand doesn't; no brand, no match), `GET /api/product-scans/:id/listing?city=` (shop count and best price for the buyer's city; listing scans match nothing), `AvailableInShops` row on the product analysis and the timeline summary (nothing while it loads or when no shop sells it). Checked on the analysis in the simulator, light and Arabic dark. Left: the summary row seen on a finished simulation (OpenAI credit)
- [ ] Cart: guest (on the device, synced) and signed-in (moves to the account at sign-in), grouped by shop, delivery fee per shop for the buyer's city, optimistic updates. Built: `src/lib/marketplace/cart.ts` (device cart, account sync and merge at sign-in, priced by the public `POST /api/marketplace/cart`; `GET`/`PUT /api/cart` for the account), the cart page (out of the tab bar, opened from the header cart button with its count badge), Add to cart on product pages and cards. Left to check in the app: the merge at sign-in and the empty cart after sign-out. Checkout opens with the Checkout item
- [ ] Checkout: contact, city, address, the "the shop will call you" note, one checkout split into orders per shop, stock reserved. Confirmation screen; guests get their order link. Built: `POST /api/checkout` (`src/lib/server/marketplace/checkout.ts`: priced again on the server, every line's stock reserved in one transaction with the orders, idempotent by request id, guest tokens derived from the request so a retry gets the same links, `cart_changed` when something sold out), `src/app/checkout.tsx` (details kept on the device), `src/app/order-placed.tsx` (the wait in place, then one card per order with Call / WhatsApp). Left: the guest's confirmation seen in the app (tested by API only), and the page an order link opens (comes with Buyer orders)
- [ ] Buyer orders: list and detail with a status timeline, cancel before shipping, Call / WhatsApp the shop. Guest view by token. Built: `src/lib/server/marketplace/orders.ts` (a member's orders by account, a guest's by the tokens kept on the device; cancel checks the move, releases the stock and logs an event, idempotent), routes `/api/orders`, `/api/orders/:number`(`/cancel`) and `/api/marketplace/orders`, `/api/marketplace/orders/:token`(`/cancel`), screens `src/app/orders/index.tsx` and `src/app/orders/[ref].tsx` (opened from Profile › Your orders and from the confirmation; cancel shows at once). Checked in the app signed in, light/dark, English/Arabic. Left: the guest flow seen in the app (tested by API only), and the website page an order link opens
- [ ] Returns: request within the window, shop decision, escalation to a dispute, admin decision, shop refunds, enforcement record. Built: `src/shared/marketplace/returns.ts` (reasons, request and note checks, who moves a return where, what each side is told; tested), `src/lib/server/marketplace/returns.ts` (one return per order within 7 days of delivery, member or guest; the shop accepts or refuses with a note; the buyer disputes after a refusal or 3 days of silence; an admin decides with a note and may record a warning on the shop in `shop_actions`; the shop records the refund: units back in stock, the order `returned` when everything came back), routes `orders/:number/return(/dispute)`, `marketplace/orders/:token/return(/dispute)`, `my-shop/orders/:number/return(/refunded)`, `admin/returns`, `admin/returns/:id/resolve`, inbox and push for both sides (`marketplace/return.moved`), the buyer's return card and sheet (`src/app/orders/return.tsx`), the shop's return card with Accept / Refuse (`my-shop/orders/refuse-return.tsx`) / Mark as refunded, orders with a return waiting back under Active with a return pill. Checked against the database and in the simulator (light, Arabic dark). Left: the admin screens (with the admin dashboard), pushes seen through the Inngest dev server
- [x] Reviews from delivered orders (product + shop), shop rating kept up to date. Built: `src/shared/marketplace/reviews.ts` (90-day window after delivery, checks, "Salma T." names, half stars; tested), `src/lib/server/marketplace/reviews.ts` (save or edit in one transaction with the shop's rating: one vote per reviewed order, hidden reviews left out; a product's rating, star spread and reviews a page at a time), `PUT /api/orders/:number/review`, `PUT /api/marketplace/orders/:token/review` (guests), `GET /api/marketplace/products/:slug/reviews`; the order page's review card and the review sheet `src/app/orders/review.tsx` (instant, alert, Retry resends), the product page's rating line and Reviews section, `src/app/reviews/[slug].tsx`. Checked in the simulator, light/dark, English/Arabic. Admins hide reviews in the dashboard's Reviews section. A shop's own team can't review it (`src/lib/server/marketplace/own-shop.ts`): refused by account, by the shop's phone or WhatsApp number, and by any number a team member orders with
- [ ] Open your shop (app + web): profile, city, phone/WhatsApp, delivery zones and fees, acceptance of the return policy → pending approval Built in the app (Dec 2026): `src/shared/marketplace/shop-form.ts` (the same checks in the app and on the server, tested), `GET`/`PUT /api/my-shop` (`src/lib/server/marketplace/my-shop.ts`: opens the shop with its owner and delivery zones in one transaction; a new or rejected shop goes to review, an approved one keeps its approval; owner only; the bio kept per language), the form `src/app/my-shop/edit.tsx` (name, city, bio, phone, WhatsApp, Instagram, delivery cities with fee and "free from", return policy to accept; sends in the background), `src/app/my-shop/index.tsx` (in review, live, needs changes with the admin's note, suspended), entries in Profile and Home's footer; the city sheet also picks a city for a form. Checked in the simulator, light/dark, English/Arabic. Left: the web form, and shop logo/cover upload
- [ ] Verified badge: document upload (private), admin review. Built: `src/shared/marketplace/verification.ts` (ICE / RC / auto-entrepreneur card, number checks: an ICE has 15 digits; tested), `src/lib/server/marketplace/verification.ts` (owner only, not while suspended or once verified, a retry while in review is a success; both photos must be the owner's own uploads, then are stored again in the account's private `verification` folder and the uploads deleted, since the ImageKit plan allows no copies or moves; the admin list with signed links; approve sets `verified_at`, refuse needs a note; the owner hears the outcome in the inbox), routes `POST my-shop/verification`, `GET admin/verifications`, `POST admin/verifications/:id/review`, `verification` on `GET /api/my-shop`, the badge card on My shop (get the badge, in review, verified, needs changes with Neem's note and Send again) and the four-step flow `src/app/my-shop/verify.tsx` (document and number, its photo, the ID photo, a last look; sends in the background with an alert and Retry). Checked in the simulator (light, Arabic dark) and against the database and ImageKit. Left: the admin screens (with the admin dashboard)
- [ ] Shop team: owner invites staff by link, roles enforced on the server. Built: `src/shared/marketplace/team.ts` (7-day single-use links, at most 10 people and 5 waiting links, link building and reading, "Salma T." names; tested), `src/lib/server/marketplace/team.ts` (the owner lists the team, makes a link (random token, only its hash stored), takes a link back and removes staff; staff leave; anyone previews a link; a signed-in account with no shop joins as staff, once per link, a repeat is a success; inbox notices for a join and a removal), routes `my-shop/team` (GET, POST), `my-shop/team/invites/:id` and `my-shop/team/members/:userId` (DELETE), `shop-invites/:token` (public, rate-limited) and `shop-invites/:token/accept`; owner-only: shop settings, team and badge; staff run products, offers and orders. App: Team row on My shop and `src/app/my-shop/team.tsx` (members, waiting links with Take back, Invite staff making the link in place then opening the share sheet), Leave this shop for staff, the join screen `src/app/join/[token].tsx` (shop, what staff do, sign-in first for guests, joins in place then opens My shop; used, expired, already in a shop). Checked against the database and in the simulator (light, Arabic dark): invite, share, join, take back, remove, leave, and the staff view. Left: the website page a link opens (`/join/<token>`, with the web work), and a push for the team notices
- [ ] Seller listing (manual): search the catalog first ("Is it one of these?") → offer with price and stock per variant, live at once. Or create a new product (photos, fields; the AI only proposes the simulatable flag) → pending review
- [ ] Seller orders (app + web): new-order push, list, confirm (after calling), reject with a reason, mark shipped or delivered, the buyer's phone with Call / WhatsApp Built on the web (Dec 2026): `/seller/orders` (and `/fr`, `/ar`, `website/components/seller/orders.tsx`), on the app's routes: New / In progress / Done with counts, each order beside the list with the time left to confirm, the buyer with Call and WhatsApp, the address and note, the items and what to collect, the return with Accept / Refuse (with a note) / Record the refund, the history; Confirm, Turn down or Cancel with a reason, Mark as shipped, delivered (asked first) or refused at the door; each move shows at once with a banner and is put back if the save fails. Checked with sample data in light, dark, French and Arabic (headless Chrome). Left: a signed-in pass in a browser
- [ ] Seller dashboard (web, simple in the app): overview (new orders, actions needed), My products, My orders, My shop Built on the web (Dec 2026): the seller area at `/seller` (`website/components/seller/`): Clerk sign-in or a new account in the page's language (a new one is made known to Neem with `POST me` before it opens a shop), the account's shop found with `GET my-shop` (owner or staff; no shop: open one here, in steps), a flat sidebar with icons and the orders to confirm, a tab bar on phones, the green `SiteBar` with the language and appearance; the strings are the app's own (`market.*`, copied to `website/lib/i18n/app/` by `npm run web:sync`, a test fails while stale) plus a few web ones, one language per page; Overview: the shop's state when not live, one "To do now" list (orders to confirm, returns to answer, refused and sold-out products) beside its numbers. **My products** (`/seller/products`): search, states with counts, price and stock over the list, a correction to the product's page; **Add a product** (`/seller/products/add`): from the catalog, or a new one in five steps with photos dropped or chosen. **My shop** (`/seller/shop`): state, details, delivery cities (fee, free from, days), badge request with private photos, team and invitation links, staff leave. Saves show at once and offer Try again when they fail. Checked with sample data in the three languages, Light and Dark, 320 to 1700 px. Left: a signed-in pass (with a real photo upload)
- [ ] Order jobs: auto-cancel after 48 h unconfirmed, return-window expiry, buyer status pushes. Built: `src/inngest/functions/order-jobs.ts` (every 15 minutes: placed orders past 48 h cancelled by the system with reason `timeout`, stock released, one step per order; delivered orders closed once the 7-day return window ends unless a return is open), `src/lib/server/marketplace/order-jobs.ts`, a `marketplace/order.moved` event sent by the shop's moves and the buyer's cancel, `notifyOrderMoved` (`order-notifications.ts`): the signed-in buyer hears confirmed / on its way / delivered / declined / cancelled / timed out, the shop hears a buyer's cancel and a timeout (inbox and push, an "Order updates" channel on Android), the buyer's order page explains a timeout. Checked against the database and in the app's inbox, light and Arabic dark. Left: a push seen on a real device, a scheduled run in the Inngest dev server
- [ ] Admin dashboard (web, English):
  - Shops: approve, verify, warn, hide listings, suspend.
  - New products: review the shared data, confirm the simulatable flag.
  - Catalog: edit, merge duplicates, apply seller corrections.
  - Orders: read-only.
  - Disputes, reviews (hide) and users.
  - Built (Dec 2026): **Shops** (`website/components/admin/shops.tsx`, `/admin/shops`: To approve with Approve / Send back with a note; Badge requests with the documents behind signed links, Give the badge / Refuse with a note; Live with Record a warning, Hide or Show listings, Suspend; Suspended with Reinstate; Rejected with the note sent) on `GET admin/shops?tab=`, `POST admin/shops/:id/review`, `POST admin/shops/:id/action` (`src/lib/server/marketplace/admin-shops.ts`: each step in `shop_actions` and the audit trail, owner told in the inbox); **Disputes** (`/admin/disputes`: the returned items and value, what the buyer and the shop said, the shop's warnings; Buyer is right / Shop is right with a note, a warning on the shop when the buyer wins) on the existing returns routes; Overview tiles open their queue; decisions leave the list at once with a banner, put back if the save fails. Badge and dispute decisions now go in the audit trail. Checked against the database, and the pages' layout with sample data in light and dark (headless Chrome). **New products** (`website/components/admin/products.tsx`, `/admin/products`: each product a shop added, with its photos, description, sizes and prices, ingredients and where they came from, the shop's note, a "New brand" tag, and published products that look the same; a Simulate Yes / No choice starting from the AI's proposal; Publish, or Send back with a note) on `GET admin/products`, `POST admin/products/:id/review` (`src/lib/server/marketplace/admin-products.ts`: publishing makes a brand added with the product visible; audit trail; the shop's team told in the inbox, `product_review`, in EN/FR/AR). **Orders** (`website/components/admin/orders.tsx`, `/admin/orders`, read-only: In progress / Delivered / Cancelled and returned / All, search by number, phone (06… or +212…), buyer or shop, kept in the address; each order with its buyer, phone, delivery, items, the reason in words, any return, and its timeline; Show more pages by time and id, since one checkout's orders share a timestamp) on `GET admin/orders` (`src/lib/server/marketplace/admin-orders.ts`); **Reviews** (`website/components/admin/reviews.tsx`, `/admin/reviews`: Visible / Hidden, With text only; Hide or Show again with a reason, kept in the audit trail, the buyer isn't told) on `GET admin/reviews`, `POST admin/reviews/:id/action` (`src/lib/server/marketplace/admin-reviews.ts`: the shop's rating recomputed in the same transaction by `refreshShopRating`, now shared with saving a review). **Catalog** (`website/components/admin/catalog.tsx`, `/admin/catalog`: Published / Hidden, search by words in the name, brand, category or ingredients, or a slug; Edit the name, category, descriptions in three languages, INCI list with its source, and the Simulate decision (`src/shared/marketplace/catalog-edit.ts`, tested; the slug never changes; a name another product of the brand has is refused: merge instead); Hide or Show again with a reason; Merge into… the product that stays: sizes matched by label and the rest moved, offers, order lines, reviews, favorites, recently viewed, scans, simulations and corrections repointed, the duplicate hidden with "Merged into <slug>", refused when a shop sells both) on `GET admin/catalog`, `POST admin/catalog/:id/edit`, `/action`, `/merge` (`src/lib/server/marketplace/admin-catalog.ts`, audit trail). **Users** (`website/components/admin/users.tsx`, `/admin/users`, read-only: Everyone / Sellers / Neem Plus, search by email, name or account id; each account with its Plus plan and store, free simulation, scans and simulations, orders (linking to them: order search now also takes the buyer's account email), returns, and shop with its role; admin access stays with `npm run admin`) on `GET admin/users` (`src/lib/server/marketplace/admin-users.ts`). Every section now has its page. **Seller corrections**: on a published product's offer page, shops tap "Something wrong with this product?" (`src/app/my-shop/products/correct.tsx`, a step flow: what needs fixing (name, category, description, ingredients, something else), the fix prefilled with what it says now, a note; checked by `src/shared/marketplace/corrections.ts`, tested), sent in the background; one open suggestion per shop and product, a new one replaces it, at most 20 waiting; admins see them in Catalog → Suggestions from shops (`website/components/admin/corrections.tsx`: now and suggested side by side, the shop's note; Apply, or Mark as fixed when there's nothing to copy; Dismiss with a reason) on `GET admin/corrections`, `POST admin/corrections/:id/resolve` (`src/lib/server/marketplace/corrections.ts`, audit trail, the shop's team told in the inbox, `product_correction`, in EN/FR/AR). Checked against the database, the app flow in the simulator in light, dark and Arabic, and the admin tab with sample data in light and dark. Left: a signed-in pass in a browser (clicking through the reason forms)
- [ ] Neem Plus assistant: `search_listings` (answers with product cards), `get_order_status`, prompt updated (recommends only real listings, no medical claims). Built (Dec 2026): a search shows up to 4 of the shop's own product cards, delivered to the buyer's city; when no product is listed for a skin concern it says so and goes by ingredients; an order shows as a card with its status now, never an address or an invented delivery date. Tools checked on the real database, cards in Light, Dark and Arabic. Left: a live conversation (needs OpenAI credit)
- [ ] Web marketplace for buyers: Home, Explore, product, shop, cart, checkout, orders, and "Simulate in the app". SEO: per-locale metadata, sitemap and structured data for products. Built on the web (Dec 2026): `website/components/market/`, `website/lib/market/`, routes in `app/(en)/(market)` and `app/[locale]/(market)`; Home is `/market` (the landing page stays at `/`). Pages read Neon directly, writes go to the Expo API; guests buy without an account. A green bar above the header (a line for buyers, language, appearance) that scrolls away; one sticky bar (categories menu, search, city, cart preview), a bottom bar on phones, filters beside the results (counts that follow the other filters, a price slider, the app's flame on Deals; a sheet on phones), more products after a short list, product buy box and section tabs, Load more, skeletons. Home (`home.tsx`, `banners.tsx`): a photo opening with two tiles, a deals band with the real largest cut, a skin concern picker (shows once three concerns have products), the Day 0 / Day 90 example, how an order goes, a seller banner. The shop, product, cart, checkout, order and empty pages were reworked together: one clear action each, delivery cost and time next to the price, the cart's way to free delivery, the order's progress as steps, and products to go on with where a page would end. Checked at 320 to 1728 px, in Light, Dark, French and Arabic, with a full guest order placed and cancelled, and on the production build. Left: checked signed in (cart kept with the account, a member's orders, joining a team)
- [ ] Translations EN/FR/AR for everything above, RTL checked, light/dark checked. The admin dashboard is English only. Checked (Dec 2026): no missing or empty text and no lost placeholder in the app or the website; `src/i18n/locales.test.ts` keeps the app that way. Left: the web seller area signed in
- [ ] Performance pass against 7.5. Done (Dec 2026): the shopping reads (Home, search, suggestions, product, shop, cart prices) go over HTTP instead of opening a database connection each time (`FEW_QUERIES` in `router.ts`): from about 1.1 s to 0.33 s on this computer, with identical answers; the web pages answer in about 10 ms once cached. The signed-in reads (account, cart, favorites, orders, notifications, routine, the shop, the dashboard's first screen) go the same way since: 0.35 to 0.7 s faster each on this computer, with identical answers for a made-up account. Left: measure on the deployed API and on a real phone; the simulations list still opens a connection, since its number of queries grows with the list. More in 7.20

**P2 — Neem AI Product Studio**
- [ ] Guided flow (app first, then web):
  1. Upload photos.
  2. Recognize: AI reads the packaging and matches the catalog.
  3. Prepare: drafts title, description, category, tags, INCI and benefits, flagging anything uncertain.
  4. Review.
  5. Set the offer.
  6. Preview the standard page.
  7. Publish.

  Aim: under 60 s of seller effort and under 15 s of AI (it may finish in the background)
  - Built in the app and on the web (Dec 2026): the new-product steps read the photos while the seller goes on (`POST /api/my-shop/products/draft`, `src/lib/server/marketplace/product-draft.ts`, 40 readings a day per account; each photo is uploaded once). Products the catalog may already have are offered first; else the steps come filled in, with a new one for benefits, skin concerns and directions (now saved with the product and shown to the admin), then the page as buyers will see it. Unreadable photos, the daily limit or no connection leave the seller to fill it in. "Not sure? Take photos" on the search step leads here. Checked: matching on the real catalog, every path on the web and each step in the simulator with sample answers, Light, Dark, French (web) and Arabic. Left: real readings and their time (needs OpenAI credit), a signed-in pass with real photos
- [ ] Suggested image order and the simulatable recommendation in the draft. Built (Dec 2026): the clearest front goes first unless the seller chose a main photo; the last step says when Neem would allow Simulate (an admin decides). Left: real readings
- [ ] Never invents ingredients, concentrations, claims or usage. Every uncertain field is flagged until the seller confirms it. Built (Dec 2026, `src/shared/marketplace/product-draft.ts`, tested): benefits, concerns, directions and sizes are dropped unless they quote words read on the pack, ingredients need a photo of the list, a strength the pack doesn't print drops the text; the description and concerns are always confirmed, the rest when unsure. Left: real readings

**Later** (not scheduled)
- [ ] In-app buyer ↔ shop chat: see 7.12
- [ ] More delivery providers (couriers, tracking), and online card payment
- [ ] Guest-order safety (limits per phone, blocked numbers, a "fake / unreachable" signal). Built (Dec 2026, rules in `src/shared/marketplace/order-safety.ts`, tested; `src/lib/server/marketplace/order-safety.ts`): a number or buyer can have 3 checkouts waiting for a shop's call as a guest, 6 with an account (checked one at a time in the checkout's transaction, so a burst can't pass); shops can turn an order down as "Looks like a fake order"; an order whose number ended badly at least twice in 180 days, and more often than it was delivered, tells the shop to call first (no counts, no other shop named; the 48-hour limit never counts); only an admin blocks a number, with a reason, and can undo it (`/admin/phones`, `blocked_phones`, in the activity log). Buyers get a clear message in the app and on the web, never the shop's own reason. Checked on the database with made-up buyers, and every screen with sample data in Light, Dark and the three languages. Left: the admin page signed in
- [ ] Following shops. Built (Dec 2026): a Follow button on a shop's page and a Shops tab in Favorites (the shops followed, then what they put on sale in the last 30 days), in the app and on the web, kept in step live (`followed_shops`, `/api/follows`). No follower counts, no push. Left: checked signed in on both
- [ ] Seller analytics. Built (Dec 2026): Sales, in My shop in the app and at `/seller/sales` on the web: what was sold over 7 days, 30 days or 3 months against the period before, a chart by day (by week over 3 months), what sells best, and why orders ended without a sale. A sale is an order delivered, so paid, less the pieces sent back and refunded, without delivery fees; days are Morocco's (`src/shared/marketplace/sales.ts`, tested; `GET /api/my-shop/sales`). Numbers checked on a made-up shop, screens with sample data in Light, Dark and the three languages. Left: signed in on the web and in the app
- [ ] Bulk upload, on the website (`/seller/products/import`). Built (Dec 2026): rows pasted from a spreadsheet, an Excel file or a CSV; each line matched to the catalog (by itself only when it can't be another product, else the seller chooses), fixed where it is wrong, then saved together. What the list leaves out stays as it is; products Neem doesn't have get a link to add them. Left: the owner's check, signed in, with a real price list
- [ ] Promotions. Built (Dec 2026): a percentage off (5 to 70) some of a shop's products, for 1 to 30 days, started now or planned up to 60 days ahead, ended early at any time; in My shop in the app and at `/seller/products/promotions` on the web (`src/shared/marketplace/promotions.ts`, tested; `src/lib/server/marketplace/promotions.ts`; migration 0042). The database works out the price (`offer_variants_now`), so it starts and ends by itself, and Home, Deals, search, the product, the shop, the cart and the order all agree. A product is in one promotion at a time. Honest by construction: the crossed-out price is the shop's lowest usual price of the last 30 days (`offer_price_history`), and the product page says until when. An order that would cost more than the buyer was shown isn't placed: they see the new price first. An admin can take a product out. Checked on the database with a made-up shop, buyer pages and seller pages on the web in Light, Dark and the three languages. The app's screens are checked in Light, Dark, French and Arabic, and a promotion shows on an open Categories within seconds. A shop's page shows its deals first, in the app and on the web. Left: signed in on the web and in the admin.
- [ ] Seller email digests: see 7.14
- [ ] WhatsApp/SMS status messages for guests

### 7.7 Assumptions (marketplace; change any of them)
1. The return window is 7 days after delivery, for unopened products. The shop pays return shipping unless the product was not as described.
2. An unconfirmed order is auto-cancelled after 48 h, and its stock is released.
3. A shop can deliver only to the cities it lists. Products from a shop that doesn't deliver to the buyer's city are shown with "Doesn't deliver to <city>" and can't be added.
4. A buyer's city comes from the Home city picker (stored on the device, and on the account when signed in) and is pre-filled at checkout.
5. Enforcement steps: warning → listings hidden → suspension, decided by admins (no automatic thresholds at first).
6. Admins are marked by a Clerk role (public metadata) mirrored on the server. Every admin action is logged.
7. Catalog images are public. Product photos uploaded by shops become catalog images only after admin review of a new product.
8. Guests' carts and recently viewed live on the device. A guest's order token is stored on the device and shown as a link on the confirmation screen.
9. Neem's legal texts (marketplace Terms, seller agreement, return policy, Privacy update for data shared with shops) are written and reviewed **outside this plan**, before the public marketplace launch.

### 7.8 Open risks (marketplace)
1. **Supply cold start:** a marketplace with few shops feels empty. Onboard pilot shops before opening to buyers.
2. **Fake cash-on-delivery orders:** guests order without verification and stock is reserved. Watch the rate of rejected and unreachable orders. The safety net (7.6, guest-order safety): a limit on waiting orders per number, a "call first" warning to shops, and numbers blocked by an admin.
3. **Enforcing returns without holding money:** Neem can only warn, hide listings or suspend. Buyers may expect more.
4. **Counterfeits and grey imports:** shared product data is admin-owned, but the offers aren't checked item by item. Reports and takedowns go through admin enforcement.
5. **EAS Hosting free plan:** all writes from the app and the web share its limits. Public reads go to Neon directly; watch usage as the web grows (fit the code to the limits, per the owner's choice).
6. **Legal:** marketplace Terms, the seller agreement and consumer law (31-08) are not covered here. The public launch depends on them.
7. **Scope:** P0 + P1 is a large build for a solo developer (two clients, a seller side and an admin side). There is no deadline, but keep P1 strictly to the list above.
8. **App Store review:** a marketplace of physical goods is fine without in-app purchase, but guest checkout, user-generated listings and reviews need reporting and moderation in the app (report a listing, report a review).

### 7.9 Redesign: a marketplace anyone can use (Dec 2026)
The owner asked for the flexibility and the norms of a worldwide marketplace app (Temu as the reference for behavior, not for looks), easy even for people with little phone experience. The rules are in `AGENTS.md` (navigation, rule 5).

**Mobile app** (iOS simulator: light, dark and Arabic on the main screens, a guest buying from Home to a placed and cancelled order; Android not checked yet)
- [x] Five fixed tabs with the Cart among them, nothing floating; one header on every page; flat cards; text-only main buttons
- [x] Profile and Settings separated (`src/app/settings.tsx`)
- [x] Search: the bar moves up into the search page from Home and Categories (`search-overlay.tsx`)
- [x] Browsing history: products and shops visited, for the account or on the device, with Clear (`src/app/browsing-history.tsx`, table `viewed_shops`, migration 0033)
- [x] Fast buying: quick add from any card, the quantity on the card, Undo, one-page checkout, cash on delivery
- [x] Cart suggestions from the same categories (`src/lib/server/marketplace/recommend.ts`)
- [x] Product page in blocks with section tabs in the bar (Overview, Shops, Details, Reviews, Similar), photos full screen with zoom, delivery and Simulate as one-tap rows, a way into the shop (`src/app/product/[slug].tsx`, `photo-gallery.tsx`, `section-tabs.tsx`). A sample product with five photos: `npm run db:seed:demo-catalog -- photos`
- [ ] The same checks on Android

**Web dashboards**
- [ ] Admin: one frame in the layout (`website/components/admin/admin-app.tsx`), so only the data changes between sections; the sidebar is fixed at the left edge; global search; every section as a table with a side panel: orders, disputes, catalog, products to review, corrections, prices and stock, brands, categories, shops, badge requests, users (read only), reviews, cities, activity log. Built, and looked at with sample data. Left: each action checked signed in
- [ ] Seller area: the same persistent frame (`website/components/seller/seller-app.tsx`). Built. Left: checked signed in

---

### 7.10 One account, live on the phone and the web (Dec 2026)
The website gives a signed-in person what the app gives them: the same places, the same data, and a change made on one shows on the other within a second or two. Reference: the owner's recording of Temu's website (a sign-in button in the header, a pop-up over the page, an account menu, an account area with a side menu).

**Decisions**
- **Sign-in is a pop-up**, never another page: from the header, a heart, or anything that needs an account, and what was asked for happens right after. Email first, then the password or a new account; Google and Apple in a small window. `/sign-in` stays only for links from outside and shows the same form.
- **The same five places** as the app: Home, Categories, Simulate, Cart, Profile (bottom bar on phones; the header on a computer). Orders move under Profile.
- **Live updates use socket.io on a small server of their own** (`realtime/`): the API's host (EAS Hosting, Cloudflare Workers) can't keep connections open. It needs one always-on Node host in production; until then it runs on localhost.
- **A live message never carries data**, only what changed ("your cart", "this product"). Screens then read it from the API as always, so there is one source of truth and nothing private goes through the live server.
- **The database notes each change itself** (triggers writing to `live_events` in the same transaction), so no path is missed: API, background jobs, admin. The API then nudges the live server, which takes the notes and tells whoever is allowed to know.
- **Never needed to work:** with the live server down, everything works as before (read on opening, on focus and on pull to refresh); on reconnecting, screens read again.

**L1. Sign-in pop-up and account menu (web)**
- [ ] Pop-up: email, password, new account, code by email, forgotten password, Google and Apple; three languages, Light and Dark, phone and computer. Built (Dec 2026). Left: a real sign-in and sign-up through to the end, Google and Apple included
- [ ] Header button ("Sign in" / the person's name) with the account menu and recently viewed products; five places in the phone's bar. Built (Dec 2026). Left: seen signed in with a real account

**L2. The account area (web)**
- [ ] Profile: who you are, orders by state, favorites, shop, skin, recently viewed, as in the app. Built (Dec 2026). Left: seen signed in with a real account (checked with sample data in three languages, Light and Dark)
- [ ] Favorites: hearts on cards and product pages, and their page, the account's own list. Built (Dec 2026). Left: seen signed in with a real account (checked with sample data in three languages, Light and Dark)
- [ ] Browsing history, joined with the account's. Built (Dec 2026). Left: seen signed in with a real account (checked with sample data in three languages, Light and Dark)
- [ ] Notifications: the app's inbox, read and cleared on both. Built (Dec 2026). Left: seen signed in with a real account (checked with sample data in three languages, Light and Dark)
- [ ] Settings: name, password, city, copy of my data, delete account (language and appearance stay in the green top bar only). Built (Dec 2026). Left: seen signed in with a real account (checked with sample data in three languages, Light and Dark)

**L3. The live system**
- [x] `live_events` and its triggers (`drizzle/0038_live_events.sql`); the socket.io server in `realtime/` (sign-in checked and proven again every 15 minutes, rooms by person, shop, order and product, admin; its README has the settings); the API's nudge; 12 tests, run by CI
- [x] The client in the app (`src/lib/live.ts`) and on the web (`website/lib/live.ts`), one shared core (`src/shared/live/`): connects while the screen is open, renews its sign-in, reads again after a cut

**L4. Live everywhere**
- [ ] Buyer: cart, favorites, orders and their progress, notifications, prices and stock on products and in the cart. Built (Dec 2026). Left: two signed-in devices side by side (cart, favorites, orders, notifications). Checked on made-up data: price, stock, delivery fee in the cart and an order's progress reach the website in 0.2 to 2 s without reloading, and price and stock the app
- [ ] Seller: new orders, order moves, returns, stock, shop state, on both. Built (Dec 2026). Left: signed in, on both
- [ ] Admin dashboard: lists and counts follow what happens. Built (Dec 2026). Left: signed in

**L5. My skin on the web**
- [ ] Simulate: what it does, the person's simulations with their before and after; starting one stays in the app (camera). Built (Dec 2026). Left: seen signed in with a real account
- [ ] My routine: today's steps, ticked on either side. Built (Dec 2026). Left: a step ticked on each side, signed in

**L6. Going live**
- [ ] A host for the live server (owner's choice and account), its secret and address in the API, app and website; its own database branch per environment (two live servers on one database would share the notes)

### 7.11 Report anything (Dec 2026)
The App Store (guideline 1.2, content made by users) and Google Play (user content, AI content) ask that people can report what they see in the app, and that Neem acts on it. AI results could already be reported, to Sentry only; the marketplace couldn't.

**Decisions**
- **One system:** every report, from the app or the website, goes to Sentry (with the device and, in the app, the screenshot) and is kept in Neem's database (`content_reports`), which the admin dashboard reads. Reading them back from Sentry instead would depend on its keys and on how long it keeps feedback.
- **Report is easy to see:** a flag and the word "Report" near the top, on the product's brand line and the shop's city line, not at the end of the page.
- **No account needed** to report a product, a shop or a review. AI results belong to an account, so they need it. The shop, or the person who wrote the review, is never told who reported it.
- **What is reported is copied at that moment** by the server (never taken from the phone): a review edited or a simulation deleted later can still be judged.
- **One tab, one decision:** Reports groups every report about the same thing; deciding closes them all. From there an admin hides the review, hides the product or suspends the shop. "Scan reports" is part of it: a scanned product is still held back until it is checked.

- [x] The rules shared by the app, the website and the API (`src/shared/marketplace/reports.ts`), the table and its live trigger, `POST /api/reports`
- [ ] App: Report on products, shops and reviews; AI results and Report a problem use the same form; a review someone reported folds away for them. Built (Dec 2026), checked in English and Light on the simulator. Left: Dark, Arabic, and one report sent from a phone
- [ ] Website: the same on products, shops, reviews and simulations, and Report a problem in the footer and the settings. Built (Dec 2026), checked without an account in three languages. Left: the owner's check, signed in (a simulation, the settings)
- [ ] Admin: the Reports tab (waiting and decided), with the count in the menu and on the overview. Built (Dec 2026), checked with sample data. Left: the owner's check, signed in
- [x] Copy of my data and account deletion cover reports
- [ ] Stop someone from writing reviews (guideline 1.2 also asks for a way to block abusive people). Built (Dec 2026, `src/lib/server/marketplace/review-blocks.ts`, `review_blocks`): an admin blocks the writer from a review or from a report about it, with a reason, and can hide all their reviews at once; shop ratings follow. The block covers their account and the order's phone number, so a guest order doesn't get around it. They can still order; their order page says they can't write reviews and offers to tell Neem it's a mistake. Admins can undo it (hidden reviews stay hidden until shown again); both are in the activity log. Checked on the database with made-up buyers, and on the website with sample data. Left: the owner's check in the admin signed in, and a look in the app

### 7.12 Chat between buyers and shops (Dec 2026)
A conversation is a place where a purchase can happen, not only words: either side brings things into it as cards that stay live, and the shop can answer the usual questions in one tap.

**Decisions**
- **Both sides have a "+" panel.** The shop: any product it sells (a card with today's price and stock), an invitation to see a product on one's own skin, the buyer's order, a photo, the camera, a PDF. The buyer: a product, an order, "Help me choose" (concerns and a budget), a photo, the camera, a PDF. A buyer adds to the cart from a card without leaving the chat.
- **Ready answers are true and never sent by themselves.** Neem spots the usual questions (available? delivery? returns? where is my order?) in French, Arabic, Darija and English, and offers the shop the answer from its own stock, delivery zones and orders. No AI writes in the chat.
- **Questions, answers and cards show in each reader's own language**; written messages stay as written.
- **No private prices.** A price in a chat is the shop's price for everyone, so checkout stays as it is.
- **A simulation stays private.** The shop can invite, but never sees a face, a result, or whether the person tried it.
- **Little is shown of the buyer:** first name and an initial, and only their orders from that shop. The whole shop team shares its messages.
- **Online, typing and seen** show only between two people who already have a conversation. "Usually replies within…" comes from at least 5 real answers in 30 days, else nothing is said.
- **An account is needed** to write (the pop-up says why, then goes on to the chat). Guests keep Call and WhatsApp.
- **Safety:** either side can block the other; limits on how fast one can write; a message or the whole conversation can be reported (7.11), and an admin reads only what was reported.
- **Files are private** (ImageKit, signed links), photos made smaller first, PDF up to 10 MB, nothing else.

- [x] Data and API (migrations 0043, 0044; `src/shared/marketplace/chat.ts`, `src/lib/server/marketplace/chats.ts`): messages, cards, ready answers, files, seen, block, limits; in Copy of my data and account deletion. Checked on the database with made-up people
- [x] Live server: online and typing (`realtime/`), tested
- [ ] App: Messages in Profile and in My shop, the conversation, Message on shop, product and order pages. Built (Dec 2026), looked at with sample data in Light, Dark and Arabic. Left: two real people writing to each other, a photo and a PDF sent from a phone, the options menu, Android
- [ ] Website: Messages in the account and the seller area (list and conversation side by side on a computer, drop a file to send it), the same cards; "See it on my skin" leads to the app. Built (Dec 2026), looked at with sample data in three languages, Light and Dark, phone and computer. Left: the owner's check, signed in on both sides
- [ ] A notification for a new message when the person isn't looking. Built. Left: seen on a phone, with Inngest running
- [ ] Reports of a message or a conversation in the admin. Built. Left: the owner's check, signed in

### 7.13 One catalog, one city: the phone and the web find the same things (Dec 2026)
Both read the same database, yet a product added on one wasn't found on the other. Two causes: search silently left out products whose shop doesn't deliver to the chosen city, and each device remembered its own city; and live updates followed only products already on screen, never a new one.

**Decisions**
- **One city per person**, kept on the account (`users.city_id`) and live on every device. Guests keep theirs on the device. A choice that couldn't be saved is kept and sent again.
- **Search never hides a match silently.** What matches but isn't delivered to the city shows under "Not delivered to {city} yet", with the cities it goes to, and can't be added to the cart from there.
- **The catalog has its own live signal** (`catalog:all`): a product approved, renamed, paused, sold out, back in stock, or a shop's delivery zones changed. Open Homes and lists read themselves again. The live server sends it at most every 2 seconds.
- **A seller who searches for their own product is told why buyers can't find it**: Neem is checking it, paused, sold out, refused, or the shop isn't open yet.
- New products still wait for Neem's review before buyers see them.

- [x] Data and live server (migration 0045, `realtime/`): the account's city, the catalog's triggers. Checked on the database, and with tests
- [ ] Website: city from the account, the "not delivered" part, lists that follow the catalog, the seller's notice. Built (Dec 2026); a made-up product showed in 0.9 to 1.3 seconds and left in 0.6 to 1.4; city and notice checked with a made-up account. Left: the owner's check, signed in
- [ ] App: the same. Built (Dec 2026), the "not delivered" part seen in the simulator. Left: a new product appearing by itself on an open list, the city changing between two signed-in devices, the seller's notice, Dark and Arabic, Android

### 7.14 The shop's morning email (Dec 2026)
One short email at 8:00 (Morocco) to each member of an approved shop, through Resend, saying what waits: orders to confirm, orders to send, returns, unread conversations, products sold out.

**Decisions**
- **Only when something waits.** Sold-out products alone are worth an email on Mondays only.
- The oldest order's limit is written out, since an order not confirmed within 48 hours is cancelled.
- No buyer's name, phone or message in it: counts, and a link to each page of the seller area.
- **Each member turns their own on or off**, in My shop in the app and under Shop in the seller area; the email links there.
- **Off until the owner says so:** nothing is sent, and the setting isn't shown, without `SELLER_DAILY_EMAIL=on` beside the Resend key. While developing, `EMAIL_TEST_RECIPIENT` receives every email in place of the sellers.

- [ ] The email and its daily job (migration 0046, `src/lib/server/marketplace/daily-email.ts`, `src/lib/server/daily-shop-email.ts`, `src/inngest/functions/daily-shop-emails.ts`). Built (Dec 2026), checked with made-up people and no email sent, looked at in French, Arabic and Dark. Left: a real one received, with Inngest running
- [ ] The setting, in the app and on the website. Built (Dec 2026); on the website, checked with a made-up shop (saved, failed, tried again). Left: the app's row seen on a phone, and signed in on both
- [x] The new logo in the billing emails, the Skincare Report and the email-code picture

### 7.15 See it on me before I buy it (Dec 2026)
What makes Neem different from every other skincare marketplace: a person sees a product at work on a face with their own skin concerns **before** paying for it. Everything here serves that one idea: a simulation about what the product is for, one free every day, a way back from the website that never makes anyone search again, and a routine that starts when the parcel arrives.

**Decisions**
- **One free simulation a day, for everyone** (owner's call, replaces the single free credit), with a Neem product or with a photo of any product. The day is Morocco's calendar day, so "a new one tomorrow" is true at midnight. A failed one gives the day back. Neem Plus keeps its 5 a day, Day 30 and 60, and the detailed insights. The number is `freeDailySimulations` in `app_config`, and the daily AI budget still stops everything when reached.
- **Neem products need "simulated: yes"**, confirmed by an admin, as before. A scanned product needs only a readable label.
- **The simulation is about what the product is for.** A product's focus is worked out in code from its reviewed concerns and its category (`src/lib/simulation-focus.ts`): an eye cream is about dark circles, puffiness and fine lines, and only under the eyes. The person says how much of each they have (none, light, medium, strong), and nothing else is asked.
- **Less for the AI to work out.** With a focus there is no skin description to read, no relevance to judge, no catalogue of the whole face and no text to write: those four calls are replaced by code. What is left is making the face and making the result, each with its check.
- **New concerns:** dark circles, puffiness and fine lines. An eye cream had nothing to show without them.
- **A product with no known focus** (a scan whose label says nothing) goes the older way: describe the skin, then see how relevant the product is.
- **Model faces stay; "my own face" comes later** as a choice beside them. It needs explicit consent, private storage, deletion with the account, a rule for people under 18, and tests that the person stays recognisable.
- **My routine is for products that arrived.** A new routine is set up only for a product in one of the person's delivered orders, checked by the server. Routines that exist already stay and can be edited.
- **The day it arrives is Day 0.** The delivery message, the order, Home and My routine all offer to start; when the person simulated that product first, they see the face they saw then. The routine counts the days towards 90.
- **Simulations and routines are started in the app only.** The website shows what they are and hands the product over: a phone opens it directly, a computer shows a QR code, an account finds it waiting in the app, and a guest types a 6-character code.

**Checklist**
- [ ] Dark circles, puffiness and fine lines, everywhere concerns are used. Built (Dec 2026). Left: seen on a phone in Light, Dark and Arabic.
- [ ] A product's focus, and the short questions about it. Built (Dec 2026). Left: seen on a phone in Light, Dark and Arabic.
- [x] The simulation built on the focus, with four AI calls fewer: two image edits and two checks. The same product, answers and model face as a finished simulation is copied, with no AI call (tested end to end with made-up AI answers)
- [ ] One free simulation a day, with a Neem product or a photo. Built and tested on the server (Dec 2026). Left: seen on a phone in Light, Dark and Arabic. The legal pages still describe one free simulation per person
- [ ] One flow for everyone: product, how much you have, your result, then the product's page to buy it. Built (Dec 2026). Left: seen on a phone in Light, Dark and Arabic.
- [ ] Admin: see what a product's simulation will show before confirming it, and choose what a product is for (Catalog, Edit). Built (Dec 2026). Left: seen signed in
- [ ] My routine only for delivered products. Built and tested on the server (Dec 2026). Left: seen on a phone in Light, Dark and Arabic.
- [ ] The day it arrives: the message, the order, Home, My routine, and Day 1 to 90. Built (Dec 2026). Left: seen with a real delivered order
- [x] The website hands a product over to the app (QR code, waiting in the account, code)
- [ ] The app opens what was handed over (Simulate, Home, and its camera reads the QR code). Built (Dec 2026), with a floating card on Home above the tab bar (`src/components/simulate/floating-try.tsx`, owner's call). Left: Dark, Arabic, Android, and the QR code read by a real phone
- [ ] A real simulation of an eye cream, a cleanser and a serum, looked at on several faces (needs OpenAI credit)
- [ ] Links that open the app by themselves, and that survive installing it (needs the domain and the stores)
- [ ] Use my own face

### 7.16 Explore the shops (Dec 2026)

The owner's ask: visitors can also explore the shops, from a See all beside Home's shops, in the same Explore page and without a new place in the navigation.

- Explore has two tabs, Products and Shops. The category stays from one to the other: Serums shows the shops selling serums, with how many and a few of them.
- Best first: verified, then best rated. Filters: Verified, Deals, and every city.
- `GET /api/marketplace/shops` and the website read the same query (`shopList` in `src/lib/server/marketplace/catalog.ts`).

**Checklist**

- [x] The shops list on the website (`/explore?show=shops`), with See all on the Shop page
- [ ] The shops list in the app (Categories, Shops tab), with See all on Home. Built (Dec 2026). Left: seen on a phone in Light, Dark and Arabic

### 7.17 Many cities, one delivery address (Dec 2026)

The owner's ask: a visitor isn't held to one city. They can see the products of one city, of several, or of all of them, start from where they are, and always understand where their order goes.

- **Browsing and delivery are two things.** A parcel goes to one place, so there is one delivery city: it sets the fees, the cart, the checkout and the chat's delivery answers, exactly as before. What is shown is a choice beside it: that city, several, or all.
- **What isn't delivered here is never a dead end.** Its card says "Delivers to Tangier" in place of the cart button; its page says "Not delivered to Casablanca" and its main button sends orders to a city it goes to, with Undo. When several shops sell a product, the one that delivers here comes before a cheaper one that doesn't.
- **One word everywhere** (`src/shared/marketplace/area.ts`): the delivery city, then what else is shown: `casablanca`, `casablanca.rabat.tangier`, `casablanca.all`. The API's `city` parameter, the website's cookie and the account (`users.city_id` + `users.shown_cities`, migration 0048) all use it. A city alone is what older apps send, and still works.
- **The first question is where they are:** a page in the app over Home, a band under the header on the website, once as a guest and once at the first sign-in. The location only finds the nearest city, on the phone or in the browser, and is never sent. Refused, or outside Morocco: choose by hand. Until then, every city shows and orders go to Casablanca.
- Favorites, follows and browsing history show whatever the city: nothing a person kept is hidden.
- The choice belongs to the account, live on the phone and the website, like the city before it (7.13). A city an admin takes off leaves the choice by itself.

**Checklist**

- [x] The rules, the API, the account and the database
- [x] The website: the cities dialog, Shop, Explore, shops, product, quick add, shop page
- [ ] The website asks where the visitor is. Built (Dec 2026). Left: the question at the first sign-in, seen with a real new account
- [x] The app: the cities sheet, the first question, Home, Categories, product, quick add, shop, cart
- [ ] "Use my location" in the app finds the city, on the phone alone (no geocoding by Apple or Google). Built (Dec 2026). Left: seen with the location allowed, after a new iOS build (`npx expo prebuild -p ios`, then `npx expo run:ios`: the iOS folder made before the location setting never asks)
- [x] The Privacy Policy says what is true of location and cookies, in three languages (Dec 2026); a test fails when a new cookie is missing from it
- [x] Visitors are told about cookies in one line on their first visit (nothing to accept), and the city cookies last 6 months, not a year (Dec 2026)
- [ ] The same cities on the phone and the website, live. Built (Dec 2026). Left: seen with one account on both

### 7.18 One alert, app and website (Dec 2026)

- [x] The same card everywhere (app, shop, seller area, admin): a badge with its own sign for each of the four kinds, a pale tint, a close button, the action under the text; one timing rule (`src/shared/alert-time.ts`); it waits while touched or pointed at, and on the website a failure with a button stays until closed
- [ ] The seller area and the admin's, seen signed in. Built (Dec 2026)

### 7.19 After Place order, in the app (Dec 2026)

- [x] The screen after ordering follows the website: what happens next as a timeline (`src/components/market/order-steps.tsx`, shared with the order page), one card per shop with its photo and View order, what to pay. It reads the buyer's orders, so a shop's answer shows by itself
- [ ] Seen with a shop confirming while the screen is open, and as a guest

### 7.20 Faster everywhere (Dec 2026)
Measured first: the catalog's queries take about 1 ms, but the database is in Ohio, about 130 ms a trip, and pages made two to four trips one after another.
- **Fewer trips:** Home, product, shop, reviews, lists, search and cart prices each read in one trip, with the caller counted meanwhile; an order's page saves one trip. The new product, shop, reviews and cart answers match the old ones for the whole catalog.
- **Copies nearby:** the API and the website remember public answers (`src/shared/kept-copies.ts`). An old one shows at once and is read again behind it. Carts, checkouts, orders and accounts are always read fresh.
- **On the phone:** the lists stay for the next launch, so Home opens on products; public reads no longer wait for the sign-in service; a page asked for twice is read once.
- **First frame:** a product opened from a card starts with its photo, name and price, in the app and on the website. The website keeps opened pages for 30 seconds.
- Results on this computer, production build of the website: product page 395 to 151 ms the first time and 134 to 11 ms after; from the tap to the product's name, about 430 to 30 ms. API answers, with about 95 ms of dev server in each: product 550 to 260 ms, then 95 ms.
- Built and seen in the app (Light, Dark, Arabic) and on the website. Left: a real phone on a mobile network, Android, the deployed API and website.

## ASSUMPTIONS (not firmly decided — change any of them)
1. The OpenAI model choices (vision/text model, image-edit model) are verified against the current docs at implementation time rather than taken from memory.
2. Drizzle ORM + `@neondatabase/serverless` for DB access and migrations.
3. i18n via `expo-localization` + i18next. Switching to or from Arabic triggers an app reload to apply RTL.
4. Synthetic faces with diverse skin tones, generated and curated offline before launch. *(18 are live: 9 women, 9 men.)*
5. The personalized Day 0 is cached **per user**, by face + concerns (`personalized_faces`); an identical face + concerns another user already has, checked in full (same person, every concern shown), is copied into the user's folder instead of being made again. The reference inventory of a photo is cached by image path.
6. Severity scale is mild/moderate/high (matches the mockup).
7. Skin parsing and product analysis run synchronously. Only the simulation runs in Inngest.
8. Only high-confidence products are written to the shared `products` cache. User corrections stay on that user's scan.
9. Raw product photos are deleted after 30 days. Extracted data and a 640 px copy of the front photo are kept (built: `trim-scan-photos`).
10. Neem Plus: 5 simulations per rolling 24 h, no monthly cap. Example prices: $49.99/yr and $9.99/mo (final prices are set in the stores).
11. Custom paywall UI rather than RevenueCat's prebuilt paywall.
12. Push notifications ship in v1 (routine reminders and "your result is ready"). Everything else in the spec ships in v1 (including Arabic, Compare and detailed insights). *(Both are built; see M5.)*
13. A "not medical advice" disclaimer appears on relevance, the simulation and the save screen, plus a one-time acknowledgement before the first simulation. *(Both are built; see M8.)*

## OPEN RISKS
1. **Identity consistency and subtlety of OpenAI image edits.** The whole product depends on it. Spike in week 1: run 1 face × 3 profiles × 3 products and judge drift, realism and cost. Without a fallback image vendor, a weak result blocks launch.
2. **Hosting deferred: build locally with the Inngest Dev Server first.** (Under `expo start`, Expo's fetch shim gave up after 30 s without response headers, which broke image edits locally; `src/lib/server/openai.ts` now passes its own timeout.) No EAS Hosting deployment at the start. API routes (including `/api/inngest`) run on the local Expo dev server (`npx expo start`), and the Inngest Dev Server (`npx inngest-cli@latest dev`) points at them. Devices reach the API over the LAN or a tunnel. The longer-term risk remains: EAS Hosting's runtime limits are undocumented and image edits can take 30–90s per call. Mitigations to keep in mind: one Inngest step per frame, Inngest's offloaded fetch/AI step, or hosting only `/api/inngest` elsewhere. **Revisit before the first preview/TestFlight build**, not now.
3. **Cost per simulation** (estimated 22 Oct 2026 from measured token counts and October 2026 prices): about $0.11–0.15 per Neem Plus simulation (product reading, relevance, summaries, Day 90 edit + check; Day 30 and 60 blended, unpaid; on EAS Hosting's free plan blending is off (`FRAME_BLEND`), so Day 30 and 60 are generated too: about $0.15 more), plus about $0.18–0.25 once per skin profile (description reading, Day 0 edit + check, reference inventory). 8 simulations on one profile ≈ $1.05–1.45. Worst case per simulation (Day 90 needs all 3 tries, or Day 30/60 can't be blended) adds up to ≈ $0.15 and $0.50. Neem Plus is capped at 5 a day; confirm prices against this.
4. **Scope vs. timeline.** Solo, 6–8 weeks, 3 languages incl. RTL, Compare, IAP and an AI pipeline is tight. Only push was deferred, so the schedule has little slack.
5. **OpenAI safety filters** may refuse or water down edits depicting acne or skin conditions on faces.
6. **Model bias**: image edits may lighten skin tone or change features on darker-skinned faces. QA every face.
7. **App Store / Play review** of health-adjacent AI claims and AI-altered faces. Wording and disclaimers must avoid treatment claims.
8. **Free-credit abuse** via throwaway email accounts (no device check, by your choice). Monitor through the `events` table.
9. **Shared product cache poisoning** from a wrong extraction. Mitigated by the confidence gate, but still possible.
10. **RTL edge cases**: slider direction, the split-compare handle, mixed Latin/Arabic text in product names.
11. **Sentry on EAS Hosting**: errors that are only logged may not finish sending if the worker stops right after the response. AI spans, billing errors and feedback wait for delivery. Check once deployed.
12. **Legal documents are drafts** with placeholders (entity, address, governing law, retention periods) and need an attorney's review before publication.
13. **Stalled-run recovery under heavy load**: `recover-stalled-runs` ends a simulation after 15 minutes with no progress. At a very large backlog (well over 100 simulations waiting on the global limit of 9 image steps), a run still queued in Inngest could be ended too early (the user sees Retry). Watch the Sentry "Simulation stalled" reports after launch; raise `STALLED_AFTER_MS` or the concurrency if they appear without an outage.
