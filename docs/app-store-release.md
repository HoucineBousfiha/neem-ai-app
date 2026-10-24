# Neem: App Store release checklist

Follows `release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md`. Tick each box when it's done and note what was decided.

| Item | Value |
|---|---|
| App name (store) | Neem (subtitle to decide) |
| Name under the icon | Neem |
| Bundle ID | `com.houcine-expo.neem-ai-app` |
| Apple Team ID | `PTSLRDC539` (Individual; membership renews 2027-10-14) |
| App email | `neemai.app@gmail.com` |
| Domain | `neemai.app` (Cloudflare Registrar, account neemai.app@gmail.com) |
| Server URL | `https://<name>.expo.app` (chosen at the first deploy) |
| Languages | English, French, Arabic (RTL) |
| Runs on iPad? | no (`supportsTablet` not set: iPhone only, no iPad screenshots) |
| Subscriptions | Neem Plus: monthly + yearly, no free trial; RevenueCat entitlement `plus` |
| Production database | the same Neon database as development, AWS US East (Ohio); Privacy Policy says US |

## 2. Account-level setup (checked 2026-10-23)

| Item | Status |
|---|---|
| Expo account | ✅ logged in as `houcine-expo` |
| Expo project linked (`eas init`) | ❌ no `projectId` in the app config yet |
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
| API size on EAS Hosting | ❌ 42 separate `+api.ts` bundles, ~53 MB JS (PETTO failed at 58 MB). Move to one catch-all route + router table before the first deploy |
| Database driver | ✅ Neon HTTP (`drizzle-orm/neon-http`), no transactions |
| `eas.json` | ❌ missing (profiles, `node`, `channel`, `submit.ascAppId`) |
| `deploy:server` script, `scripts/push-production-env.mjs` | ❌ missing |
| `.env.production.local` | ⚠️ created; Neon, Clerk, Inngest, RevenueCat iOS key, Apple key, App Store ID to fill |
| `expo-router` `origin` | ❌ not set (after the first deploy) |
| EAS Update | ⚠️ `expo-updates` installed, `runtimeVersion: fingerprint`; no `updates.url` or channels |
| iOS widgets (3, `expo-widgets`, App Group) | ⚠️ extra provisioning profile at the first build |
| `usesNonExemptEncryption: false`, Apple sign-in, permission texts, EN/FR/AR | ✅ |
| iPad | ✅ iPhone only |
| Website | ⚠️ pages live (200) on workers.dev, but the legal update isn't deployed yet |
| RevenueCat offering | ✅ `default` with Monthly (`neem_plus_monthly`) + Yearly (`neem_plus_yearly`), Test Store only; App Store products to add |

## 4. Dev → Production

- [x] 4.1 Database: reuse the dev Neon database, branch `production` (owner, 2026-10-24); verified 30 migrations, 22 tables, no sample table
- [x] 4.2 Inngest production keys (in .env.production.local; app sync after the deploy, 4.9). Rotate both before launch: they were pasted in a chat
- [x] 4.3 Apple Business (already done for PETTO, all Active)
- [ ] 4.4 Domain and website
- [ ] 4.5 Clerk production
- [ ] 4.6 App Store Connect app, subscriptions, pricing and availability
- [ ] 4.7 RevenueCat App Store app, products, offering
- [ ] 4.8 Resend domain
- [ ] 4.9 Server deploy (EAS Hosting) and webhooks
- [ ] 4.10 Performance pass
- [ ] 4.11 Before the first build (`eas.json`, EAS Update, API bundle)
- [ ] 4.12 Build, TestFlight
- [ ] 4.13 Store page
- [ ] 4.14 Purchase test, submit, release

## Decisions

- 2026-10-23: website legal facts set (Houcine Bousfiha, Casablanca, Moroccan law, `neemai.app@gmail.com`); see `website/LEGAL_REVIEW.md`.
- 2026-10-24: the website keeps "Casablanca 20000" for now; the owner will update the Apple legal address (Mohammedia 28830) first, then the website gets the same address.
- 2026-10-24: production uses the development Neon database (US East). Privacy Policy changed from EU to US in EN/FR/AR.
