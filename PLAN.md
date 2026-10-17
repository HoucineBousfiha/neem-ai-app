# Neem — AI Skincare Simulator · V1 Spec Summary

## Context
Greenfield build of "Neem" on the existing Expo template (SDK 57, RN 0.86, React 19.2, Expo Router, npm). Template screens are already deleted; `design/` contains the full screen flow + design system (Playfair Display / Inter, forest/sage green palette). This doc captures the alignment reached in the interview. It is the input to the implementation plan, not the plan itself.

---

## 1. Product
- **Promise:** "See what your skincare journey could look like before you start."
- **Core loop:** Choose face → Describe skin → Scan product → Simulate → Explore Day 0/30/60/90 → Try another product.
- **User:** skincare-curious consumers deciding whether a product is worth trying. No face upload in v1.
- **Out of scope (v1):** own-face upload, diagnosis/medical advice, marketplace/purchasing, social, chatbot, treatment plans, web app, push notifications (deferred to v1.1).
- **Platforms:** iOS + Android (dev builds via EAS; Expo Go not sufficient).
- **Languages:** English, French, Arabic (full RTL). Picked on the welcome screen **before auth**; AI-generated text is produced in the selected language (brand/product names as printed, ingredients in INCI).

## 2. Core flows (matches `design/ui-screens-inspiration.png`)
1. **Welcome**: language picker + "Get Started".
2. **Auth** (Clerk): Sign in with Apple, Google, email (verified). First sign-up creates a `users` row with 1 free credit.
3. **Choose model**: Women/Men tabs, ~6 + 6 synthetic faces from DB. (The mockup's "Skip for now" button is removed, because a face is required.)
4. **Describe skin**: free text (and optional dictation) and/or concern chips → OpenAI structured output → profile.
5. **Skin profile review**: concern list with severity (mild/moderate/high) and areas; editable.
6. **Scan product**: camera (expo-camera) or gallery. Front photo, optional back/ingredients photo.
7. **Product analysis**: name, brand, category, key ingredients, benefits, "Verified" badge only for high-confidence results. Guided recovery: not skincare → friendly reject (no credit used); low confidence → scan back label; still unclear → type the name / edit fields.
8. **Relevance**: overall score (x/10) and a per-concern % with a short explanation, labelled "AI-based relevance, not medical advice".
9. **Preparing simulation**: real step status from the server, polling every ~2s; frames appear as they finish.
10. **Simulation viewer**: 4 frames. Dragging the slider crossfades between neighbouring frames and snaps to 0/30/60/90. Before/after split-line compare against Day 0. Disclaimer chip.
11. **Timeline summary**: a short text line for each day.
12. **Save result** → History. "Explore another product" → paywall if the user has no credits and no Plus.
13. **History / Compare** (Plus): list of saved simulations; side-by-side compare of 2 simulations on the same face and profile (same cached Day 0).
14. **Profile/Settings**: language, subscription management, restore purchases, **delete account** (App Store requirement).

## 3. Monetization
- **Free:** 1 simulation credit, reserved at start and **consumed only on successful completion** (refunded on failure). The saved result stays viewable forever. To keep the free credit cheap, the free simulation generates **Day 0 and Day 90 only**: Day 30 and 60 are created `locked` (not paid for), shown blurred with a lock, and lead to the paywall, whose first step compares Free and Neem Plus in a table. Subscribing unlocks them: back on the simulation, the app calls `POST /api/simulations/<id>/unlock`, which generates just those two days from the same Day 0 and plan, then the flow continues as usual (summary, save, routine, Home with Plus).
- **After the credit is used:** the paywall appears on any new-simulation action (new product, new face, edit concerns and re-run, compare). It can be dismissed ("Maybe later").
- **Plus:** annual (recommended, "Best value") + monthly, no store trial. Prices set in RevenueCat/App Store Connect/Play Console.
- **Billing:** RevenueCat (`react-native-purchases`). Custom paywall screen built in the Neem design system, driven by RevenueCat Offerings.
- **"Unlimited" fair use:** a hidden cap configurable in the DB (default 10/day, 100/month), plus at most 1 generation running per user at a time.

## 4. Architecture
```
Expo app (src/app, Expo Router)
 ├─ Clerk Expo SDK (session JWT) · RevenueCat SDK · expo-camera · expo-image · Sentry RN
 └─ calls → Expo Router API routes (src/app/api/**/+api.ts) on EAS Hosting
              ├─ verify Clerk JWT on every request
              ├─ Neon Postgres (serverless driver)
              ├─ ImageKit: signed client uploads; private storage + signed delivery URLs
              ├─ OpenAI: vision/text (structured output) + image edits
              ├─ /api/inngest  → Inngest functions (durable steps, retries)
              ├─ /api/webhooks/revenuecat → entitlement mirror
              └─ /api/webhooks/clerk      → user created/deleted
```
- **Business logic lives server-side**: credits, entitlements, caps and prompts. The client stores no keys or secrets.
- **Synchronous endpoints** (a few seconds each): parse skin description, analyze product scan.
- **Async (Inngest) `simulation/requested`**, idempotency key = simulation id, concurrency of 1 per user:
  1. Check entitlement or reserve the free credit; check the fair-use cap.
  2. Compute relevance (OpenAI) for the profile against the product (capped by evidence: label ingredient > label claim > category).
  3. Day 0 is the user's personalized face: the face model's original ImageKit photo (itself never modified) edited to show the skin profile (GPT Image 2.5 Sunburst), checked for the same person and the described concerns, one extra paid try if they're too faint. It is made in the background (`personalize-face`) as soon as the profile exists or changes, shown on the skin profile screen with an original-vs-yours compare, cached per face + concerns (`personalized_faces`), and reused as Day 0. If no edit keeps the person, Day 0 falls back to the original photo.
  4. Plan in code (`src/lib/simulation-plan.ts`): per-concern change for Day 30, 60 and 90 from relevance × evidence × each concern's pace (improvement only, untargeted concerns unchanged, capped, conservative when nothing is supported).
  5. Day 30, 60 and 90 in parallel (Day 90 only for the free simulation, until Plus unlocks the rest), each an edit of the Day 0 photo with its own day's plan (GPT Image 2.5 Sunburst, no mask), checked against Day 0 by a vision model; one extra paid try if the check fails. A day with no planned change shows Day 0 (unpaid).
  6. Upload each frame to ImageKit (private) and update its row. Finalize: completed when all three frames exist; otherwise failed, keeping finished frames (Retry regenerates only the missing ones). The free credit is used when the free simulation is saved and its routine step finished (unchanged).
- **Entitlement source of truth:** RevenueCat. The DB mirrors it via webhook. The server also falls back to the RevenueCat REST API when the mirror says "not Plus" (covers the moments right after a purchase).
- **Funnel metrics:** no analytics vendor. Write an `events` table on the server, plus RevenueCat charts and Sentry.

## 5. Data model (Neon)
| Table | Key fields |
|---|---|
| `users` | id (Clerk user id) PK, email, locale, free_credits (default 1), created_at, deleted_at |
| `entitlements` | user_id PK, is_pro, product_id, period, expires_at, updated_at (RevenueCat mirror) |
| `face_models` | id, slug unique, gender, skin_tone, base_image_path (ImageKit), sort_order, active |
| `skin_profiles` | id, user_id, face_model_id, raw_description, locale, concerns jsonb `[{concern, severity, areas[]}]`, profile_hash, created_at |
| `day0_renders` | id, face_model_id, profile_hash, image_path, status, **unique(face_model_id, profile_hash)** |
| `products` | id, normalized_key unique, brand, name, category, ingredients text[], actives jsonb, target_concerns jsonb, i18n jsonb (benefit text per locale), confidence, verified, image_path |
| `product_scans` | id, user_id, product_id null, front_path, back_path, status, extracted jsonb, user_corrections jsonb, error_code |
| `simulations` | id, user_id, skin_profile_id, product_id, day0_render_id, status (queued/analyzing/day0/day30/day60/day90/completed/failed), relevance jsonb, product_snapshot jsonb, used_free_credit, saved_at, error_code, created_at. Each simulation keeps its own face photo path, its (then locked) skin profile, its product snapshot and the relevance its plan used, so later profile or scan changes never alter it. |
| `simulation_frames` | simulation_id + day (0/30/60/90) PK, image_path, summary i18n jsonb |
| `events` | id, user_id, name, props jsonb, created_at |
| `app_config` | key PK, value jsonb (caps, prompt versions, feature flags) |

Enums: concern ∈ {acne, blackheads, excess_oil, dark_spots, hyperpigmentation, uneven_tone, uneven_texture, dryness, redness, dullness}; severity ∈ {mild, moderate, high}.

## Progress checklist
Tick an item `[x]` as soon as that feature is implemented and verified (lint + typecheck pass). Implementation starts only when the owner says so.

**M0 — Foundations**
- [x] Spike: OpenAI image-edit identity/subtlety/cost test (1 face × 3 profiles × 3 products)
- [ ] Project setup: design tokens, fonts (Playfair Display / Inter), base UI components
- [ ] i18n (EN/FR/AR) + RTL handling + language picker on welcome
- [ ] Neon + Drizzle schema & migrations
- [ ] Local backend: Expo API routes + Inngest Dev Server wiring
- [ ] Sentry (client + API routes)

**M1 — Auth & users**
- [ ] Clerk: Apple, Google, email (verified)
- [ ] Clerk webhook → `users` row with 1 free credit
- [ ] Welcome / sign-in / sign-up screens

**M2 — Face & skin**
- [ ] Generate + curate ~12 synthetic face models, upload to ImageKit, seed `face_models` (V1 ships the 2 faces in ImageKit, seeded by `npm run db:seed`)
- [x] Choose model screen (Women/Men tabs)
- [x] Describe skin (text + chips) → OpenAI structured parse
- [x] Skin profile review + edit

**M3 — Product**
- [x] Camera/gallery scan + signed ImageKit upload
- [x] Product analysis (vision) + shared product cache + guided recovery
- [x] Product analysis screen + relevance screen

**M4 — Simulation**
- [x] Inngest `simulation/requested` pipeline (free-credit/Plus checks, personalized Day 0 from the immutable face photo, independent Day 30/60/90 edits, retry of missing frames)
- [x] Fair-use cap + 1 concurrent generation per user
- [x] Preparing-simulation screen (polling, progressive frames)
- [x] Simulation viewer (crossfade slider + split compare, RTL-safe)
- [x] Timeline summary + disclaimers

**M5 — Save, history, compare**
- [x] Save result + History list
- [ ] Compare two simulations (Plus)
- [ ] Detailed timeline insights (Plus)
- [ ] Free simulation = Day 0 + Day 90 only; Day 30/60 locked and blurred, unlocked by Plus from the paywall's Free vs Plus table (code done, lint + typecheck + tests pass; waiting on simulator QA in Light/Dark/Arabic)

**M6 — Monetization**
- [ ] RevenueCat setup (annual + monthly offerings)
- [ ] Custom paywall + gating rules + restore purchases (Free vs Plus comparison table on step 1: code done, waiting on simulator QA)
- [ ] Plus flow: routine setup after a simulation returns to Home (code done, waiting on simulator QA)
- [ ] Skin profile management: Skin Profile card on the face-model page; "Ready to scan" summary (face + profile, Edit, Continue to scan) before the Scan tab camera; editor returns where it was opened; simulation snapshots (code done, waiting on simulator QA)
- [ ] RevenueCat webhook → `entitlements` mirror + REST fallback

**M7 — Settings & compliance**
- [ ] Profile/settings: language, subscription, delete account (data + images)
- [ ] `events` funnel logging
- [ ] Privacy/disclaimer copy, store metadata

**M8 — Release readiness**
- [ ] Decide hosting (revisit R2) + preview environment
- [ ] EAS Build profiles + device QA (iOS/Android × EN/FR/AR)
- [ ] GitHub + CodeRabbit + CI (lint, typecheck, tests)
- [ ] Store submission

**v1.1**
- [ ] Push notification "your result is ready"

## 6. Delivery
- **Environments:** **start local-only**: Expo dev server serving the API routes, the Inngest Dev Server, a Neon dev branch and a Clerk dev instance, with nothing deployed. Added later: preview (Neon branch, EAS Hosting preview), production. EAS Build profiles development/preview/production. EAS Update channels per environment.
- **Repo:** GitHub, with CodeRabbit on PRs. CI runs `expo lint`, `tsc --noEmit` and unit tests.
- **Quality bar / done:** the full loop works on a physical iOS and Android device in EN, FR and AR (RTL); purchase and restore work in sandbox; failures refund credits; Sentry receives client and server errors; account deletion removes the user's data and images.
- **Team/timeline:** solo, about 6–8 weeks to store submission.

---

## ASSUMPTIONS (not firmly decided — change any of them)
1. The OpenAI model choices (vision/text model, image-edit model) are verified against the current docs at implementation time rather than taken from memory.
2. Drizzle ORM + `@neondatabase/serverless` for DB access and migrations.
3. i18n via `expo-localization` + i18next. Switching to or from Arabic triggers an app reload to apply RTL.
4. ~12 synthetic faces (6 women / 6 men, diverse skin tones), generated and curated offline before launch.
5. The Day 0 cache is **shared across users** (it isn't personal data, just face + concerns).
6. Severity scale is mild/moderate/high (matches the mockup).
7. Skin parsing and product analysis run synchronously. Only the simulation runs in Inngest.
8. Only high-confidence products are written to the shared `products` cache. User corrections stay on that user's scan.
9. Raw product photos are deleted after 30 days. Extracted data and the product thumbnail are kept.
10. Fair-use cap defaults: 10/day, 100/month. Example prices: $49.99/yr and $9.99/mo (final prices are set in the stores).
11. Custom paywall UI rather than RevenueCat's prebuilt paywall.
12. Push notifications are deferred to v1.1. Everything else in the spec ships in v1 (including Arabic, Compare and detailed insights).
13. A "not medical advice" disclaimer appears on relevance, the simulation and the save screen, plus a one-time acknowledgement before the first simulation.

## OPEN RISKS
1. **Identity consistency and subtlety of OpenAI image edits.** The whole product depends on it. Spike in week 1: run 1 face × 3 profiles × 3 products and judge drift, realism and cost. Without a fallback image vendor, a weak result blocks launch.
2. **Hosting deferred: build locally with the Inngest Dev Server first.** No EAS Hosting deployment at the start. API routes (including `/api/inngest`) run on the local Expo dev server (`npx expo start`), and the Inngest Dev Server (`npx inngest-cli@latest dev`) points at them. Devices reach the API over the LAN or a tunnel. The longer-term risk remains: EAS Hosting's runtime limits are undocumented and image edits can take 30–90s per call. Mitigations to keep in mind: one Inngest step per frame, Inngest's offloaded fetch/AI step, or hosting only `/api/inngest` elsewhere. **Revisit before the first preview/TestFlight build**, not now.
3. **Cost per simulation is unknown.** Measure it in the spike, then confirm the fair-use cap and prices.
4. **Scope vs. timeline.** Solo, 6–8 weeks, 3 languages incl. RTL, Compare, IAP and an AI pipeline is tight. Only push was deferred, so the schedule has little slack.
5. **OpenAI safety filters** may refuse or water down edits depicting acne or skin conditions on faces.
6. **Model bias**: image edits may lighten skin tone or change features on darker-skinned faces. QA every face.
7. **App Store / Play review** of health-adjacent AI claims and AI-altered faces. Wording and disclaimers must avoid treatment claims.
8. **Free-credit abuse** via throwaway email accounts (no device check, by your choice). Monitor through the `events` table.
9. **Shared product cache poisoning** from a wrong extraction. Mitigated by the confidence gate, but still possible.
10. **RTL edge cases**: slider direction, the split-compare handle, mixed Latin/Arabic text in product names.
