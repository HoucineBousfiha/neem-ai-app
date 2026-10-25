# Neem: App Store release checklist

Follows `release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md`. Tick each box when it's done and note what was decided.

| Item | Value |
|---|---|
| App name (store) | Neem: AI Skincare Simulator (App Store Connect app, Apple ID `6826633140`, SKU `neem-ios-001`) |
| Name under the icon | Neem |
| Bundle ID | `com.houcine-expo.neem-ai-app` |
| Apple Team ID | `PTSLRDC539` (Individual; membership renews 2027-10-14) |
| App email | `neemai.app@gmail.com` |
| Domain | `neemai.app` (Cloudflare Registrar, account neemai.app@gmail.com) |
| Server URL | `https://neemai.expo.app` (chosen 2026-10-24, set at the first deploy) |
| Languages | English, French, Arabic (RTL) |
| Runs on iPad? | no (`supportsTablet` not set: iPhone only, no iPad screenshots) |
| Subscriptions | Neem Plus: `neem_plus_monthly` $5.99 · `neem_plus_yearly` $39.99 (save 44%), no free trial; group "Neem Plus"; RevenueCat entitlement `plus` |
| Production database | the same Neon database as development, AWS US East (Ohio); Privacy Policy says US |

## 2. Account-level setup (checked 2026-10-23)

| Item | Status |
|---|---|
| Expo account | ✅ logged in as `houcine-expo` |
| Expo project linked (`eas init`) | ✅ @houcine-expo/neem-ai-app, projectId `b9408ea0-6e6e-4696-bfc0-968f6a6b9511` |
| Sentry | ✅ org `imhcndev`, projects `neem-app` and `neem-server` |
| RevenueCat | ⚠️ project and entitlement `plus` (Neem Plus) exist; App Store app, products and offering to check |
| Apple Developer Program | ✅ Individual, renews 2027-10-14 |
| Apple agreements, bank, tax (W-8BEN), DSA | ✅ all Active (checked 2026-10-24): Paid + Free Apps agreements, CIH Bank (MAD), W-8BEN, DSA trader |
| Anthropic / OpenAI spend limit | ? (Neem uses OpenAI) |

## 3. Project audit (2026-10-24)

| Item | Status |
|---|---|
| Expo SDK 57, lint, typecheck, 213 tests | ✅ all pass |
| Server export (`expo export --platform web`) | ✅ builds, after 2 web guards (glass Reduce Transparency, appearance on import) |
| API size on EAS Hosting | ✅ one catch-all `src/app/api/[...path]+api.ts` → `src/lib/server/router.ts` (handlers in `src/lib/server/routes/`): 1 bundle, ~2 MB JS (was 42 bundles, ~53 MB) |
| Database driver | ✅ Neon HTTP (`drizzle-orm/neon-http`), no transactions |
| `eas.json` | ✅ development / preview / production, node 24.21.0, channels, remote app version, `ascAppId` 6826633140 |
| `deploy:server` script, `scripts/push-production-env.mjs` | ✅ `npm run deploy:server`, `npm run env:push` |
| `.env.production.local` | ⚠️ created; Neon, Clerk, Inngest, RevenueCat iOS key, Apple key, App Store ID to fill |
| `expo-router` `origin` | ✅ `https://neemai.expo.app` |
| EAS Update | ✅ `updates.url` set, `runtimeVersion: appVersion` (fingerprint failed on EAS: local node_modules build leftovers changed the hash), channels in eas.json (production, preview) |
| iOS widgets (3, `expo-widgets`, App Group) | ⚠️ extra provisioning profile at the first build |
| `usesNonExemptEncryption: false`, Apple sign-in, permission texts, EN/FR/AR | ✅ |
| iPad | ✅ iPhone only |
| Website | ⚠️ pages live (200) on workers.dev, but the legal update isn't deployed yet |
| RevenueCat offering | ✅ `default` with Monthly (`neem_plus_monthly`) + Yearly (`neem_plus_yearly`), Test Store only; App Store products to add |

## 4. Dev → Production

- [x] 4.1 Database: reuse the dev Neon database, branch `production` (owner, 2026-10-24); verified 30 migrations, 22 tables, no sample table
- [x] 4.2 Inngest production keys (in .env.production.local; app sync after the deploy, 4.9). Rotate both before launch: they were pasted in a chat
- [x] 4.3 Apple Business (already done for PETTO, all Active)
- [x] 4.4 Domain and website: neemai.app + www live on Cloudflare (Neemai account, worker `neem-website`), legal pages deployed 2026-10-24. Old worker in the imhcn.dev account: delete after the dev .env moves to neemai.app
- [ ] 4.5 Clerk production: instance created on neemai.app, app named Neem, 5 DNS records verified (DNS only). iOS app registered (PTSLRDC539 + bundle), redirects `neemaiapp://sso-callback` + Clerk's `…://callback`; Apple custom credentials Enabled (Services ID `com.houcine-expo.neem-ai-app.signin`, key KMYN79S98Q, also in .env.production.local for revocation). Apple email relay registered (SPF green). Google custom credentials Enabled (Google Cloud project `neem-512616`, consent screen In production; logo uploaded, brand verification optional). Production keys in .env.production.local (pk_live → clerk.neemai.app, sk_live verified: API 200, 0 users). Next: webhook (after deploy), Device Trust off before review
- [ ] 4.6 App Store Connect: app created 2026-10-24 (Apple ID 6826633140 → `EXPO_PUBLIC_APP_STORE_ID`, later `eas.json` ascAppId). Pricing: Free, 175 countries, no Mac/Vision Pro. Group "Neem Plus" (ID 22510735): level 1 Yearly $39.99, level 2 Monthly $5.99, names EN/FR/AR, App Store only, no multiseat, no Family Sharing. Left: review screenshot from TestFlight, then Add for Review with version 1.0
- [x] 4.7 RevenueCat (Neem project): App Store app `Neem (App Store)` with valid IAP + ASC API keys (shared team keys), Apple server notifications (Production + Sandbox, V2) applied, products imported and attached to `plus`, default offering: $rc_monthly + $rc_annual each with Test Store + App Store product, `appl_` key in .env.production.local. Before launch: rotate the RevenueCat secret key (shown in a screenshot). Webhook to the server after the deploy (4.9)
- [x] 4.8 Resend: neemai.app verified (EU, account neemai.app@gmail.com), EMAIL_FROM "Neem <hello@neemai.app>", root SPF `v=spf1 include:send.neemai.app ~all` (only one), DMARC p=none. Apple email relay: send.neemai.app + hello@neemai.app (SPF green)
- [x] 4.9 Server: deployed to https://neemai.expo.app (1 bundle, health 200, 401s OK), env pushed (34 vars), Inngest Production synced 2026-10-24 (12 functions; run-simulation global concurrency 9 → 5 for the plan). Clerk webhook (user.created/updated/deleted, secret pushed, redeployed), RevenueCat webhook (both environments, test event 200). Sentry: no production events yet; neem-app and neem-server only have the default "high priority" alerts (all environments)
- [ ] 4.10 Performance pass
- [ ] 4.11 Before the first build: eas.json, EAS Update, one API bundle, origin, native Apple sign-in, encryption flag ✅; committed 6f552a0. Sentry production alerts for neem-server (errors, billing, simulations) and neem-app (crashes)
- [ ] 4.12 Build: first production build OK 2026-10-24 (after: Apple ID unlock, runtimeVersion fingerprint → appVersion, Sentry token from the imhcndev org). Submitted 1.0.0 (5) to App Store Connect with the shared "[Expo] EAS Submit" key H82CPNM232. Next: TestFlight internal testing, phone tests
- [ ] 4.13 Store page: App Information (names, subtitles EN/FR/AR, Lifestyle, content rights No), age rating 16+ (override), App Privacy (13 types, all linked, no tracking; Product Interaction + Analytics) done 2026-10-24; texts in docs/app-store-listing.md. Left: version page texts, screenshots, review info
- [ ] 4.14 Purchase test, submit, release

## Decisions

- 2026-10-23: website legal facts set (Houcine Bousfiha, Casablanca, Moroccan law, `neemai.app@gmail.com`); see `website/LEGAL_REVIEW.md`.
- 2026-10-24: the website keeps "Casablanca 20000" for now; the owner will update the Apple legal address (Mohammedia 28830) first, then the website gets the same address.
- 2026-10-24: production uses the development Neon database (US East). Privacy Policy changed from EU to US in EN/FR/AR.
- 2026-10-24: App Store Small Business Program enrollment submitted (account-level, PETTO + Neem). When Apple's email arrives: turn it on in RevenueCat (Neem and PETTO App Store apps) with Apple's start date.
- 2026-10-24: RevenueCat Neem project reuses the team-level Apple keys made for PETTO (In-App Purchase `UDKF7MZMT4`, App Store Connect API `2K479CBYVS`, Issuer `72201358-…`); files in `~/Documents/apps/petto - keys/`.
- 2026-10-25: TestFlight build 5 test fixes (server only): one database connection per request (EAS Hosting free plan allows ~10 network calls per request; Neon HTTP made each query one), real database errors logged without user data, new Firebase service-account key (the old one had a corrupt private exponent: Node signed with it, Cloudflare's BoringSSL refused it). Firebase project owner: bousfihahoucine9@gmail.com (neemai.app@gmail.com being added). EAS Hosting free plan also caps CPU at 10 ms per request: watch simulations; Starter ($19/month) lifts both limits.
- 2026-10-25: TestFlight build 5 tested on iPhone: email/Apple/Google sign-in, skin profile, scan, free simulation, routine, reminders (scheduled + test push), profile edit, History, Neem Plus sandbox purchase (webhook → entitlement in 14 s, receipt email), Plus features (assistant, compare, report), Restore onto another account (moves Plus, no email: intended). New billing email copy and plan icons deployed.
