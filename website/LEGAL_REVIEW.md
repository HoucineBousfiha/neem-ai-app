# Legal review notes: Terms of Service and Privacy Policy

Internal document, not published. It backs the drafts in `app/terms/page.tsx` and
`app/privacy/page.tsx` with evidence from the app's code, lists what code can't tell us, and flags
assumptions. **Both drafts must be reviewed by a qualified attorney before publication.**

Audited against the repository on 21 October 2026 (commit `d23931e` plus the uncommitted work on `main`: voice input when
describing the skin, Compare side by side, the report of a single simulation, the redesigned History tab, the product shown in a
simulation's About sheet). Paths are relative to the repo root. Nothing added since needs a new third party, table or data type:
the PDF and speech recognition run on the device, the comparison only shows the user's own saved simulations, and reports use
the existing Sentry user feedback.

Re-audited on 23 October 2026 for the pre-launch work (uncommitted on `main`): the age confirmation at sign-in, the one-time
"not medical advice" acknowledgement, Sign in with Apple revocation on account deletion, the crash screen, the minimum-version
update screen and three more face models (18 in all). Terms, Privacy, Help & Support and the landing page were updated to match.
One new data point (the acknowledgement date on the account) and one new call to an existing third party (Apple, at deletion);
no new SDK or data type. The update check (`GET /api/app-version`) sends nothing about the user.

Re-audited on 29 December 2026 for **location and cookies only** (Privacy: Information we collect, What we don't collect, Legal
bases, Your choices, This website). `legal.privacyUpdated` is that policy's own date. The rest of the marketplace is **not in the
policy yet**: see "The marketplace" in section 3.

---

## 1. Evidence inventory

### Service and accounts
| Finding | Evidence |
|---|---|
| Sign-in with email (verified code), Apple, Google via Clerk | `src/i18n/locales/en.ts:5-40`, `app.json` (`usesAppleSignIn`, `@clerk/expo`) |
| Server verifies the Clerk session on every API request | `src/lib/server/clerk.ts` (`authenticate`), e.g. `src/lib/server/routes/me.ts:21-24` |
| Account record holds email, first/last name, profile image URL, locale | `src/db/schema.ts:53-73`, `src/lib/server/user-sync.ts:18-35, 63-77` |
| Consent line at sign-up links Terms and Privacy and has the user confirm they are 16 or older (Apple, Google and email accounts are all created from that screen) | `src/i18n/locales/en.ts` (`auth.legal`), `src/app/sign-in.tsx` (`LegalNotice`), `src/lib/legal.ts` (`MINIMUM_AGE`) |
| No date-of-birth collection or verification: the age is self-declared | (absence: no DOB field in schema or sign-up) |
| Email accounts can change their password (Edit profile → Change password): with the current password (checked by Clerk), or after a 6-digit email code (Clerk session reverification, accepted for 10 minutes); other sessions are signed out. No new data: Clerk holds the password (Privacy, unchanged; Support, "How do I change my password?") | `src/app/change-password.tsx`, `src/lib/server/routes/me/password.ts`, `src/lib/server/password-change.ts` |
| "Remember me" on the email sign-in and sign-up: on keeps the email in the app's preferences file to fill in the next sign-in (never the password); off removes it and signs out at the next launch (Privacy, Stored only on your device) | `src/lib/remember-me.ts`, `src/lib/preferences.ts`, `src/app/_layout.tsx` |
| One-time acknowledgement before the first simulation (AI illustration, no diagnosis or treatment, see a professional); its date is kept on the account | `src/components/simulation-flow/medical-disclaimer-sheet.tsx`, `src/lib/medical-disclaimer.ts`, `src/db/schema.ts` (`users.disclaimer_accepted_at`), `src/lib/server/routes/me/disclaimer.ts` |
| An app version the server no longer supports shows only an update screen; the check sends no user data | `src/lib/server/routes/app-version.ts`, `src/lib/use-update-required.ts` |
| Users never upload their own face; synthetic face models only | `src/db/schema.ts:28-45`, `PLAN.md` §1 "No face upload in v1" |

### Content users submit and AI processing
| Finding | Evidence |
|---|---|
| Skin profile: free text, chips, AI-derived concerns (severity, areas) | `src/db/schema.ts:262-283` |
| Product photos (front + optional label), private ImageKit files in the user's folder | `src/lib/server/imagekit.ts:19-31`, `src/lib/simulation-client.ts:213`, `src/db/schema.ts:300-302` |
| Generated images: personalized Day 0 and Day 30/60/90 frames, private | `src/db/schema.ts:341-429, 452-472` |
| Signed delivery URLs that expire (about a day for display, 15 min for server reads) | `src/lib/server/imagekit.ts:34-56` |
| OpenAI Responses API called with `store: false` | `src/lib/server/openai.ts:204-205` |
| OpenAI image edits for Day 0 and frames (no `store` param on that endpoint) | `src/lib/server/openai.ts:253-278`, `src/lib/server/personalized-faces.ts:156` |
| No user name or email in AI prompts, except the first name in the Neem Assistant's instructions (disclosed) | grep of `simulation-prompts.ts`, `openai.ts`, `skin-profiles.ts`, `product-scans.ts`, `personalized-faces.ts`, `simulations.ts`: no `firstName`/`email`; `assistant-prompts.ts` uses `firstName` |
| Shared product catalog: brand, name, category only, never the user's photo | `src/lib/server/product-scans.ts:93-112` |
| AI output localized (EN/FR/AR) | `src/db/schema.ts:273, 374`; `src/lib/server/routes/me.ts:5` |
| In-app disclaimers: "not medical advice", "not a medical diagnosis" | `src/i18n/locales/en.ts:325, 371, 380, 442-443, 649` |
| Voice input in the Neem Assistant and when describing the skin: the OS speech recognizer (Apple SFSpeechRecognizer / Android SpeechRecognizer) through `expo-speech-recognition`, on-device when the locale is installed, otherwise Apple's or Google's service; Neem never receives audio, only the text the user sends. Microphone (and iOS speech recognition) permission asked on first use, with EN/FR/AR prompts that name both uses. The spoken skin description is added to the typed one before the user continues, like typed text | `src/lib/use-dictation.ts`, `src/components/voice/voice-controls.tsx`, `src/components/assistant/composer.tsx`, `src/components/simulation-flow/describe-skin-screen.tsx`; `app.json` (`expo-speech-recognition` plugin, image picker `microphonePermission`), `languages/*.json` |
| Camera/photos used only for product photos (permission strings) | `app.json` `expo-camera`, `expo-image-picker` config |
| Product photos kept as taken for 30 days; then the label photo is deleted and the front photo replaced by a 640 px copy (every reference repointed, the original deleted with all its ImageKit versions); the reading stays (Privacy, Retention) | `src/lib/server/photo-retention.ts`, `src/inngest/functions/trim-scan-photos.ts`, `src/lib/server/imagekit.ts` (`deleteFile`), `src/db/schema.ts` (`product_scans.photos_trimmed_at`) |
| Product photos uploaded but never used (an abandoned or refused scan) are deleted after a day | `src/lib/server/photo-retention.ts` (`findOrphanUploads`), `src/inngest/functions/trim-scan-photos.ts` |
| Reading limits: one row per AI reading the user asks for, or per photo upload (product, skin or upload; user id, kind, time, no content), counted over 24 hours and deleted after 2 days or with the account; Terms may want to say readings have a daily fair-use limit | `src/lib/server/usage-limits.ts`, `src/db/schema.ts` (`ai_reads`), `src/lib/server/account-deletion.ts` |
| Usage events in Neon only (no analytics vendor): step names, short props (scan status, tier, plan step), the email domain at sign-up, never the address or user text; unlinked from the account on deletion (Privacy, Information we collect, Legal bases, Retention) | `src/lib/server/events.ts`, `src/lib/server/routes/events.ts`, `src/db/schema.ts` (`events`), `src/lib/server/account-deletion.ts` (`unlinkUserEvents`) |

### Neem Assistant (Neem Plus)
| Finding | Evidence |
|---|---|
| Plus checked on the server for every assistant request (conversation, messages, actions, saved conversations) | `src/lib/server/routes/assistant.ts`, `src/lib/server/routes/assistant/messages.ts`, `src/lib/server/routes/assistant/actions/[id].ts`, `src/lib/server/routes/assistant/conversations.ts` (`hasPlus`) |
| Stored: conversations (saved flag, title from the first message), messages, offered actions with status and outcome | `src/db/schema.ts` (`assistant_conversations`, `assistant_messages`, `assistant_actions`); `drizzle/0020_assistant.sql`, `drizzle/0021_assistant_saved.sql` |
| Sent to OpenAI: the message, the last 12 messages, first name, language, date, an account summary (counts), and only the data a question's tool calls return | `src/lib/server/assistant.ts` (`replyTo`, `accountSummary`), `src/lib/server/assistant-prompts.ts` (`HISTORY_MESSAGES`, `assistantInstructions`), `src/lib/server/assistant-tools.ts` |
| Responses API called with `store: false` for the assistant too | `src/lib/server/openai.ts` (`toolTurn`) |
| Tools read only the signed-in user's rows | `src/lib/server/assistant-tools.ts` (every query filtered by `userId`; `findScan`, `findSimulation`, `findRoutine`) |
| Actions run only after the user confirms; same code paths and limits as the app (Plus, fair use, one run at a time); offers expire after 24 h; never edits the skin profile or saved simulations | `src/lib/server/assistant.ts` (`decideAction`, `execute`), `src/lib/server/assistant-tools.ts` (`ACTION_TTL_MS`) |
| Skincare-only scope, general information, not medical advice | `src/lib/server/assistant-prompts.ts` (`assistantInstructions`: Scope, Safety) |
| Fair use: 80 messages per rolling day; at most 4 model turns and 10 lookups per message | `src/lib/server/assistant-prompts.ts` (`DAILY_MESSAGE_CAP`, `MAX_TOOL_ROUNDS`, `MAX_TOOL_CALLS`) |
| Neem Plus simulations: at most 5 new ones in any rolling 24 h (failed ones and unlocking the free simulation's days don't count), no monthly cap; shown in the app with when the next one frees up (Terms, Fair use) | `src/lib/simulation-allowance.ts`, `src/lib/server/simulations.ts` (`plusAllowance`, `createSimulation`, `retrySimulation`) |
| Day 0 previews: the edit's partial images are stored as private files in the user's folder while the face is made, and shown only then (Privacy, Simulation content) | `src/lib/server/personalized-faces.ts` (`storePreview`, `PREVIEW_PARTIALS`), `src/db/schema.ts` (`personalized_faces.preview_path`) |
| Identical Day 0 reused across users: only a face model + exactly the same concerns, checked in full; copied into the receiving user's own folder (no photo, description or identity of either user involved) (Privacy, OpenAI section; Terms, Output) | `src/lib/server/personalized-faces.ts` (`reuseFace`, `faceKey`), `src/lib/server/imagekit.ts` (`copyFile`) |
| Day 30 and 60 generated as steps between Day 0 and Day 90 (sent to OpenAI with both as guides); pixel blending on the server is off on EAS Hosting's free plan (`FRAME_BLEND`) (Privacy, Simulation content and OpenAI section; Terms, Output) | `src/lib/server/frame-blend.ts`, `src/lib/server/simulations.ts` (`blendFrame`), `src/inngest/functions/run-simulation.ts` |
| AI stage timings sent to Sentry Logs: ids, model settings and durations only, never user text or URLs (Privacy, Sentry) | `src/lib/server/timing.ts` |
| Clear: an unsaved conversation is deleted with its messages and actions; a saved one is archived; saved ones can be removed | `src/lib/server/assistant.ts` (`clearConversation`, `deleteSavedConversation`) |
| Account deletion removes assistant conversations, messages and actions | `src/lib/server/account-deletion.ts` |
| Sentry: AI usage and cost per call; assistant logs carry counts and outcomes, never message content | `src/lib/server/sentry.ts` (`aiSpan`), `src/lib/server/assistant.ts` (`serverLog`) |

### Skincare Report (Neem Plus)
| Finding | Evidence |
|---|---|
| Plus checked on the server; Neem Free gets 402 and the app opens the paywall (menu row, History's report button and each card's "Download PDF", report sheet) | `src/lib/server/routes/report.ts` (`hasPlus`), `src/components/menu/menu-panel.tsx`, `src/app/(main)/(tabs)/history.tsx`, `src/app/skincare-report.tsx` |
| Read only, user-scoped: account first name, current face and profile, readable scans, routines, completions, saved simulations with frames; no model call, no generation | `src/lib/server/report.ts` (every query filtered by `userId`; no `openai` import) |
| Images reach the app as signed, print-sized WebP links (same daily expiry as the app's other images); face models are public | `src/lib/server/imagekit.ts` (`reportImageUrl`) |
| PDF laid out and printed on the device (`expo-print`), shared through the OS share sheet (`expo-sharing`); no new third party | `src/lib/report/generate.ts`, `src/lib/report/html.ts` |
| Files: one private cache folder per run; images deleted right after embedding; the PDF deleted when replaced or its screen/card closes, and any run older than an hour swept | `src/lib/report/generate.ts` (`deleteReport`, `sweepStaleRuns`), `src/lib/report/use-report-pdf.ts` |
| Facts only: scans not presented as purchases, reminders not as completed steps, routine history limited to what's stored; simulations from their frozen profile; AI-illustration label and not-medical disclaimer in every PDF | `src/lib/report/select.ts`, `src/lib/report/html.ts`, `src/i18n/locales/en.ts` (`skincareReport.pdf`) |
| The report of a single saved simulation (History card): the same records and template, narrowed on the device to that simulation, its product's scans and that product's routine; only its images are downloaded | `src/lib/report/select.ts` (`selectSimulationReport`, `reportImages`), `src/lib/report/html.ts` (`simulationReport`), `src/app/skincare-report.tsx` (`simulationId`) |
| The Neem Assistant can show a report card (`prepare_report`); the tool reads no data, and the PDF is made on the device when the user taps it | `src/lib/server/assistant-prompts.ts`, `src/lib/server/assistant-tools.ts`, `src/components/assistant/report-card.tsx` |

### Monetization and limits
| Finding | Evidence |
|---|---|
| One free credit per person, decided by hashes of verified emails; claims survive deletion | `src/lib/server/free-credit.ts:7-27, 36-121`; `src/db/schema.ts:75-85` |
| Free simulation = Day 0 + Day 90; Day 30/60 locked until Plus | `src/db/schema.ts:399-403`; `PLAN.md` §3 |
| Credit consumed when the free simulation is saved (not on failure) | `src/lib/server/free-credit.ts:136-158`; `PLAN.md` §3 |
| Neem Plus monthly/yearly via App Store / Google Play through RevenueCat | `src/lib/purchases.tsx:142-149`; `src/db/schema.ts:96-111`; `src/lib/server/routes/webhooks/revenuecat.ts:29` |
| Auto-renewal and 24-hour cancellation copy shown at purchase | `src/i18n/locales/en.ts:128-132` |
| Restore purchases; manage/cancel in the store | `src/i18n/locales/en.ts:130, 145-150, 167-170` |
| Prices not in code (from store offerings) | `src/lib/pro-plans.ts`, `src/lib/purchases.tsx` |
| Plus features as listed in the app's paywall: unlimited simulations (fair use), full timeline, Neem Assistant, Skincare Report, compare side by side (built: two saved simulations of the same face; Plus is checked in the app, and the screens only read the user's own simulations through the existing routes, so nothing new is stored or sent to an AI model). New skin profiles anytime is still Plus-only in code (one description for Neem Free), so the Terms keep it even though the paywall no longer lists it | `src/app/paywall/index.tsx` (`ROWS`), `src/lib/server/skin-profiles.ts` (`createSkinProfile`), `src/components/compare/` |
| Fair use: 10 simulations/day, 100/month, one active per user; 30 personalized faces/day | `src/lib/server/simulations.ts:65-66, 394-395`; `src/db/schema.ts:392-395`; `src/lib/server/personalized-faces.ts:30, 77` |

### Notifications, diagnostics, device storage
| Finding | Evidence |
|---|---|
| FCM token, platform, locale, time zone stored for reminders; removed on sign-out | `src/db/schema.ts:210-230`; `src/lib/notifications/push.ts:30-45`; `src/lib/server/routes/push-devices.ts:22` |
| Notification inbox: one row per sent reminder or "simulation ready" (facts only, read flag); the user can read, delete or clear them; deleted with the account | `src/db/schema.ts` (`notifications`), `src/lib/server/notifications.ts`, `src/lib/server/routes/notifications.ts`, `src/lib/server/account-deletion.ts` |
| Reminders and "simulation ready" pushes, OS permission prompt | `src/lib/notifications/push.ts:56`; `src/db/schema.ts:377` |
| Sentry: `sendDefaultPii: false`, user tagged by Clerk ID only, 10% session replay (100% on error) with all text/images masked | `src/app/_layout.tsx:44-66, 123-125` |
| No analytics or advertising SDKs (Firebase app + messaging only) | `package.json` dependencies |
| Session token in secure storage; preferences file on device (language, appearance, hint) | `src/app/_layout.tsx` (`tokenCache`), `src/lib/preferences.ts:1-32` |
| The marketplace's last lists on the device, in the cache folder, for 3 days at most: the same for everyone, by city and filter; never words searched, a product or shop opened, or account data | `src/lib/marketplace/kept-lists.ts` |

### Location and cookies
| Finding | Evidence |
|---|---|
| "Use my location" reads the position once per tap, after the OS or browser prompt; the nearest city is worked out on the device and only the city id is kept (account, or the website's cookie). No reverse geocoding: the system would send the position to Apple or Google | `src/lib/marketplace/locate.ts`, `website/lib/market/locate.ts`, `src/shared/marketplace/nearest-city.ts`; guarded by `src/shared/privacy-promises.test.ts` |
| While-in-use permission only, approximate: no "always" text on iOS, precise location blocked on Android | `app.json` (`expo-location` plugin, `android.blockedPermissions`) |
| The cities shown and the delivery city are kept on the account | `src/db/schema.ts` (`users.city_id`, `users.shown_cities`) |
| Neem's cookies: `neem_city` and `neem_city_asked` (180 days from the last choice, which the policy calls 6 months), `neem_fresh` (1 minute) | `website/lib/market/city-cookie.ts`, `website/lib/market/fresh-cookie.ts` |
| Clerk's cookies, in the shop, admin and seller pages only: `__session`, `__client_uat` (1 year, also with a suffix), `__clerk_db_jwt` (development only); from its network `__cf_bm` (30 min) and `_cfuvid` (session). Seen in Chrome on 29 December 2026 as a guest, with the development instance: **look again on production** (Clerk's domain will differ) and signed in | browser check; `@clerk/nextjs` |
| The landing pages, blog and legal pages set no cookie | browser check, same day |
| A guest's first visit to the shop says in one line what cookies are for, with a link to the policy and nothing to accept, until the question about their city is answered or closed; the seller area's sign-in screen always does. It comes in the page itself, before any script, except on the seller sign-in, which shows once Clerk has loaded | `website/components/cookie-line.tsx`, `website/components/market/your-city.tsx`, `website/components/seller/seller-app.tsx` |
| Browser storage: appearance, cart, history, last delivery details, guests' order links, visitor id, reported reviews, whether signed in; for the tab, the order being sent and the intro seen | `website/lib/market/storage.ts` and its users, `checkout-store.ts`, `website/components/{theme,intro}.tsx` |

### Deletion
| Finding | Evidence |
|---|---|
| In-app "Delete account" with confirmation | `src/i18n/locales/en.ts:173-178`; `src/lib/server/routes/me.ts:51-59` |
| Deletes Clerk user (revokes sessions), all DB rows in one transaction, RevenueCat customer, ImageKit folder after a 4-minute grace period | `src/inngest/functions/delete-user.ts:19-58`; `src/lib/server/account-deletion.ts:32-56` |
| Only the email-hash free-credit claim is kept | `src/lib/server/account-deletion.ts:20-22` |
| Deletion does not cancel store subscriptions | `src/inngest/functions/delete-user.ts:47-48` |
| Sign in with Apple accounts (iOS): the user confirms with Apple, and the server revokes Neem's Apple grant before the deletion is queued, only for the Apple ID linked to the account; a failed revocation never blocks deletion. Closing the Apple sheet cancels the deletion. Inactive until the Apple key is set in the server env | `src/lib/use-delete-account.ts`, `src/lib/server/routes/me.ts` (`DELETE`), `src/lib/server/apple.ts` |
| No full data export in the app: Neem Plus members can create a readable Skincare Report PDF; a complete copy for anyone stays an email request in the policy | `src/app/skincare-report.tsx`; (absence of a machine-readable export) |

### Third parties receiving data
Clerk, Apple/Google (sign-in, store), Neon, Expo EAS Hosting, Inngest, ImageKit, OpenAI, RevenueCat,
Google Firebase Cloud Messaging, Sentry. Plan: `PLAN.md` §4. Resend appears in `.env` but no code
path sends user email through it at this commit; **confirm before launch** and add it if used.

---

## 2. Published facts (decided 2026-10-23)

All in `lib/site.ts`; no bracketed placeholder remains on the pages.

1. **Provider**: Houcine Bousfiha, an individual developer, Casablanca 20000, Morocco (the same as PETTO).
2. **Contact email**: `neemai.app@gmail.com` for support, privacy and the About page (also `EXPO_PUBLIC_SUPPORT_EMAIL`,
   `EXPO_PUBLIC_PRIVACY_EMAIL` and `EMAIL_REPLY_TO` in the app's production env).
3. **Minimum age**: **16** (the GDPR default for consent without a parent; also clears COPPA). The app's sign-in consent line has
   the user confirm they are 16 or older (`MINIMUM_AGE` in `src/lib/legal.ts`). Store age ratings must say the same (App Store
   Connect: 16+; Google Play target audience: 16 and over).
4. **Governing law and venue**: the laws of Morocco, the courts of Casablanca. The consumer-protection carve-outs stay.
5. **Hosting**: one Neon database for development and production (owner's choice, 2026-10-24), in AWS US East (Ohio,
   `us-east-2`); the server on EAS Hosting (Cloudflare's global network). EU users' data goes to the US under the SCCs the policy
   names. If the database moves, update the Privacy Policy's "International transfers" section in all three languages.
6. **Retention**: Sentry 90 days; backups up to 30 days (Neon's longest restore window). Check against your actual plans.
7. **Liability cap floor**: USD 50. **Notice of material changes**: 30 days. **Reply to privacy requests**: 2 business days.
8. **Effective date**: 2026-10-23 (`legal.effectiveDate`; bump `legal.lastUpdated` with every change).
9. **Store URLs and site domain**: env vars in `README.md`; the site is `https://neemai.app` (Cloudflare, also `www`).

## 3. Assumptions to confirm

- **Health data.** Skin descriptions (acne, redness…) may count as health data under GDPR Art. 9. The policy relies on explicit consent given by entering the description. A lawyer should decide whether a separate consent screen is needed for EU users. The same applies to what users tell the Neem Assistant about their skin; the policy covers it under the same consent, withdrawn by clearing the conversation.
- **OpenAI retention.** The policy says API data isn't used for training and may be kept for a limited time for abuse monitoring, which reflects OpenAI's published API policy. Check it against your OpenAI agreement, and consider Zero Data Retention.
- **Data processing agreements.** The policy says providers act under contracts that limit their use of the data. Make sure DPAs are in place with every listed provider, and SCCs where data leaves the EEA.
- **Translations.** The French and Arabic Terms and Privacy Policy are translations of the English text; each says the English
  version prevails if they differ. A lawyer should confirm that this clause holds for consumers in your markets (some laws require
  the binding version in the consumer's language), and review the translations before publication.
- **Cookies in Morocco.** CNDP deliberation D-939-2025 (28 November 2025) asks for consent first only for personalised advertising and
  social sharing. For the uses it covers it also asks to inform visitors before the first cookie (who is responsible, purposes, data,
  recipients and transfers abroad, how to use their rights, CNDP receipt references), to keep the data 6 months at most, and to send the
  CNDP a simplified declaration before starting. It doesn't mention sign-in cookies. Ask the CNDP or a lawyer whether Neem's cookies
  fall under it, whether Clerk's one-year `__client_uat` is acceptable, and add the receipt references to the policy once received.
- **Transfers abroad.** The database is in the United States: law 09-08 may require the CNDP's authorisation before personal data
  leaves Morocco, for accounts and orders as well as cookies. Settle this before launch.
- **Website.** No analytics, advertising or tracking cookies, so no consent banner is shown, only one line of information. A lawyer should confirm that each cookie
  listed counts as strictly necessary where the ePrivacy rules apply (`neem_city_asked`, Clerk's robot check). Update "This website"
  in the policy if analytics are added.
- **Store labels.** The position is never collected, but the city found with it is kept on the account: decide whether to declare
  "Coarse location" (App Store) and "Approximate location" (Google Play), linked to the user, not for tracking.
- **The marketplace.** The policy still describes Neem before the marketplace. It says nothing of orders (name, phone, address, shared
  with the shop that delivers), carts, favorites, browsing history, reviews, chats, shops and their teams, reports, blocked reviewers,
  emails through Resend, or the live-update server, and "one free simulation per person" is now one a day. Write these before launch.
- **Refunds and withdrawal.** Left to the store policies, with statutory rights preserved. EU 14-day withdrawal for digital content needs express consent and acknowledgment at purchase (the stores handle this, but confirm).
- **Apple's minimum EULA terms** are included in the Terms' "Apple and Google" section, so the app can use these Terms instead of Apple's standard EULA.
- **Skincare Report and data portability.** The report is a readable PDF for personal records, offered with Neem Plus; it is not
  presented as the GDPR Art. 20 export, which stays a free email request for everyone. Confirm a lawyer is comfortable with a paid
  convenience copy next to the free statutory one. The PDF holds skin descriptions (possible health data) and leaves Neem when the
  user shares it; the policy and the PDF itself say so.
- **Voice input.** Speech recognition is a device/OS service; when it isn't on-device, audio goes to Apple or Google under their terms, not
  to Neem. The policy says so. Check the App Store and Play labels: Neem itself collects no audio (only the resulting text, already
  covered as assistant messages and skin descriptions), but confirm how the stores want OS-provided speech recognition declared.
- **Reporting content** (App Store guideline 1.2 and Google Play ask for it on people's and AI's content): products, shops, reviews
  and every AI output have a report entry where they're shown, in the app and on the website (PLAN.md 7.11); "Offensive or
  inappropriate" is always a choice. Reports go to Sentry user feedback (tags `report.*`) and to Neem's own database, read in the admin
  dashboard, with a copy of what was reported. Marketplace content can be reported without an account. **The policy must say so**
  (today it only mentions AI replies sent to Sentry), and the terms should state that abusive content and shops are removed. Reviews
  are now shared between people, so blocking an abusive person applies: an admin can hide a review, suspend a shop, or stop a
  buyer from writing reviews (`review_blocks`: their account, the order's phone number, the reason; the policy should mention it). Make sure someone reviews these reports promptly (Apple expects about 24 hours).
- The privacy policy discloses the **Sentry session replay**. Make sure App Store privacy labels and the Google Play Data safety form match ("Diagnostics", "User content: photos", "Identifiers: user ID", no tracking). The Skincare Report adds no collected data type (the PDF is made and kept on the device, and only shared by the user), so it doesn't change these.

## 4. Keeping the documents accurate

Re-check both documents whenever any of these change: data collected (`src/db/schema.ts`), a new
third-party SDK or API, fair-use limits, the free-credit rules, deletion behavior, or new features
(e.g. own-face upload), a change to what the Neem Assistant can read or do
(`src/lib/server/assistant-tools.ts`, `assistant-prompts.ts`), or a change to what the Skincare Report contains or where its files go
(`src/lib/server/report.ts`, `src/lib/report/`). Own-face upload in particular would bring in biometric
law (BIPA, GDPR Art. 9) and needs a substantial rewrite.
