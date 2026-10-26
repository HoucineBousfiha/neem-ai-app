<div align="center">

<img src="docs/readme/icon.png" width="96" alt="Neem app icon" />

# Neem: AI Skincare Simulator

**See what your skincare journey could look like before you start.**

Scan a product, describe your skin, and preview how it could change from Day 0 to Day 90 on a realistic AI face, before you spend a cent.

[![Expo SDK 57](https://img.shields.io/badge/Expo-SDK%2057-000020?logo=expo&logoColor=white)](https://docs.expo.dev/versions/v57.0.0/)
[![React Native 0.86](https://img.shields.io/badge/React%20Native-0.86-61DAFB?logo=react&logoColor=black)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
![iOS and Android](https://img.shields.io/badge/platforms-iOS%20%7C%20Android-1F4D3A)
![EN · FR · AR](https://img.shields.io/badge/languages-EN%20%C2%B7%20FR%20%C2%B7%20AR%20(RTL)-1F4D3A)
[![Website](https://img.shields.io/badge/web-neemai.app-6B8F71)](https://neemai.app)

<br />

<img src="docs/readme/banner.jpg" alt="Neem: see your skin on Day 90. AI simulation, product scan and skin coach" width="100%" />

</div>

---

## Contents

- [Why Neem](#why-neem)
- [Screenshots](#screenshots)
- [Features](#features)
- [Free and Neem Plus](#free-and-neem-plus)
- [How the simulation works](#how-the-simulation-works)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Quality and testing](#quality-and-testing)
- [Privacy and safety](#privacy-and-safety)

---

## Why Neem

Buying skincare is guesswork: you read the label, hope it suits you, and wait weeks to find out. Neem turns that guess into a preview.

1. **Choose a face.** Pick one of 18 realistic AI face models, from fair to deep skin. No selfie needed.
2. **Describe your skin.** Type or speak your concerns in your own words, or tap chips like acne, dark spots, excess oil or redness.
3. **Scan a product.** Photograph the front or the ingredients label. Neem AI reads it and scores how relevant it is to *your* concerns.
4. **See Day 0 to Day 90.** Get a personalized, conservative simulation of how your skin could change, then turn the product into a daily routine with reminders.

---

## Screenshots

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/readme/en/en-1-simulate.jpg" alt="Simulate: preview your skin journey to Day 90" /><br /><sub><b>Simulate</b><br />Drag from Day 0 to Day 90, or split-compare before and after</sub></td>
    <td align="center" width="33%"><img src="docs/readme/en/en-2-scan.jpg" alt="Scan: product analysis with key ingredients" /><br /><sub><b>Scan</b><br />Ingredients, intended benefits and a relevance score</sub></td>
    <td align="center" width="33%"><img src="docs/readme/en/en-3-describe.jpg" alt="Describe: your words become a skin profile" /><br /><sub><b>Describe</b><br />Your words become a clear skin profile</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/readme/en/en-4-compare.jpg" alt="Compare two simulations side by side" /><br /><sub><b>Compare</b><br />Two products, side by side</sub></td>
    <td align="center" width="33%"><img src="docs/readme/en/en-5-ask.jpg" alt="Ask: Neem AI skincare assistant" /><br /><sub><b>Ask</b><br />A skin coach that knows your profile and routine</sub></td>
    <td align="center" width="33%"><img src="docs/readme/en/en-6-follow.jpg" alt="Follow: daily routine and reminders" /><br /><sub><b>Follow</b><br />Today's tasks, weekly schedule and reminders</sub></td>
  </tr>
</table>

### Built for three languages, including right-to-left Arabic

Every screen, string and AI answer ships in English, French and Arabic. Arabic flips the whole layout, sliders and swipes included.

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/readme/banner-fr.jpg" alt="Neem in French" /><br /><sub><b>Français</b></sub></td>
    <td align="center" width="50%"><img src="docs/readme/banner-ar.jpg" alt="Neem in Arabic" /><br /><sub><b>العربية</b></sub></td>
  </tr>
</table>

<details>
<summary><b>All French and Arabic screenshots</b></summary>
<br />

<table>
  <tr>
    <td><img src="docs/readme/fr/fr-1-simulate.jpg" alt="FR simulate" /></td>
    <td><img src="docs/readme/fr/fr-2-scan.jpg" alt="FR scan" /></td>
    <td><img src="docs/readme/fr/fr-3-describe.jpg" alt="FR describe" /></td>
    <td><img src="docs/readme/fr/fr-4-compare.jpg" alt="FR compare" /></td>
    <td><img src="docs/readme/fr/fr-5-ask.jpg" alt="FR ask" /></td>
    <td><img src="docs/readme/fr/fr-6-follow.jpg" alt="FR follow" /></td>
  </tr>
  <tr>
    <td><img src="docs/readme/ar/ar-1-simulate.jpg" alt="AR simulate" /></td>
    <td><img src="docs/readme/ar/ar-2-scan.jpg" alt="AR scan" /></td>
    <td><img src="docs/readme/ar/ar-3-describe.jpg" alt="AR describe" /></td>
    <td><img src="docs/readme/ar/ar-4-compare.jpg" alt="AR compare" /></td>
    <td><img src="docs/readme/ar/ar-5-ask.jpg" alt="AR ask" /></td>
    <td><img src="docs/readme/ar/ar-6-follow.jpg" alt="AR follow" /></td>
  </tr>
</table>

</details>

---

## Features

### AI skin simulation
- **Personalized Day 0**: the chosen face is edited to show *your* described skin, with an original-vs-yours compare.
- **Day 0 → 30 → 60 → 90 timeline**: a crossfading slider that snaps to each day, plus a before/after split line.
- **Conservative by design**: changes come from a plan computed in code from relevance, label evidence and each concern's pace. Untargeted concerns stay unchanged.
- **Timeline summary**: a short, plain-language insight for each day, in your language.
- **Live progress**: the real pipeline steps shown as a timeline while frames appear, with an optional "notify me when it's ready" push.

### Smart ingredient scanner
- Camera or gallery, front photo and optional ingredients-label photo.
- Reads brand, name, category, key ingredients (INCI) and intended benefits. A **Verified** badge appears only on high-confidence reads.
- **Relevance score** (x/10) with a per-concern percentage and explanation.
- Guided recovery: not skincare, a blurry label or an unknown product each get a friendly next step, and never cost a credit.

### Skin profile
- Free text (up to 500 characters), voice dictation with a live waveform, or concern chips.
- Turned into a structured profile: concerns, severity (mild, moderate, high) and areas, editable at any time.

### Routines and reminders
- One tap turns a simulated product into a morning and/or evening routine, prefilled from the product's AI usage plan.
- Weekly schedule, "Today's tasks" with check-offs, pause and resume.
- Reminders at the times you pick, plus push notifications when a result is ready.

### Neem AI assistant *(Neem Plus)*
- Ask about your skin, a scanned product, today's routine or a past simulation. Answers come from your own data.
- Can **propose actions** (start a simulation, pause or resume a routine, complete a task) that run only after you confirm.
- Voice input in English, French and Arabic.

### History, compare and reports
- Every simulation is saved automatically once Day 90 exists, with Day 0 | Day 90 thumbnails.
- **Side-by-side compare** of two simulations *(Neem Plus)*.
- **Skincare Report PDF**, made on the device, to keep or share *(Neem Plus)*.

### Everywhere in the app
- **Home Screen widgets**: today's routine, quick scan, ask Neem and latest simulation.
- **Light, Dark and System** appearance, with a forest and cream design system.
- **Luxury glass finish**: native Liquid Glass on iOS 26+ (`expo-glass-effect`), a frosted fallback elsewhere, and a solid surface when Reduce Transparency is on.
- **Native tabs on iOS** with a floating glass Scan button. A matching glass tab bar on Android.
- **Instant buttons**: no spinners on buttons. The app moves on at once and shows any wait in context, with skeletons for loading.
- An animated **"How Neem works"** tour before sign-in.

---

## Free and Neem Plus

| | Free | Neem Plus |
|---|:---:|:---:|
| Skin profile, product scan and relevance | ✓ | ✓ |
| Routines and reminders | ✓ | ✓ |
| Simulations | 1 (Day 0 and Day 90) | Up to 5 a day, full Day 0 · 30 · 60 · 90 |
| Detailed insights for each concern | | ✓ |
| Neem AI assistant | | ✓ |
| Side-by-side compare | | ✓ |
| Skincare Report PDF | | ✓ |

The free credit is reserved when a simulation starts and is only used once it succeeds; a failed run gives it back. Neem Plus is a monthly or yearly subscription handled by RevenueCat, with a custom paywall built in the Neem design system.

---

## How the simulation works

```mermaid
flowchart LR
    A[Face model] --> B[Skin profile<br/>OpenAI structured output]
    B --> C[Personalized Day 0<br/>image edit + identity check]
    D[Product scan<br/>vision read] --> E[Relevance<br/>per concern]
    C --> F[Plan in code<br/>relevance × evidence × pace]
    E --> F
    F --> G[Day 90<br/>edit + vision check]
    G --> H[Day 30 and 60<br/>blended between Day 0 and Day 90]
    H --> I[Timeline + summary<br/>saved to History]
```

The pipeline runs as a durable **Inngest** function (`simulation/requested`) with one run per user at a time and the simulation id as the idempotency key:

1. Check the entitlement, or reserve the free credit, and the daily limit.
2. Score the product's relevance to the profile, capped by evidence (label ingredient > label claim > category).
3. Reuse the personalized Day 0 (made in the background as soon as the profile exists, cached per face and concerns).
4. Compute a per-concern plan for Day 30, 60 and 90 in code (`src/lib/simulation-plan.ts`): improvement only, capped and conservative.
5. Generate Day 90 from Day 0 and check it against Day 0 with a vision model, retrying with corrections if needed.
6. Blend Day 30 and 60 between Day 0 and Day 90 at their planned share (free of extra image calls), or generate them guided by Day 90 when the two don't line up.
7. Upload every frame to ImageKit (private) and finalize. A failed run keeps its finished frames, so Retry only makes the missing ones.

Stalled runs are recovered automatically every five minutes, and every OpenAI call is traced in Sentry with its model, tokens and cost.

---

## Tech stack

| Area | Tool |
|---|---|
| App | React Native 0.86, React 19.2, **Expo SDK 57**, Expo Router (development builds) |
| Styling | NativeWind v4 (Tailwind CSS 3), theme tokens with light and dark values |
| Glass | `expo-glass-effect` (Liquid Glass on iOS 26+), frosted fallback |
| Auth | Clerk: Sign in with Apple, Google, and verified email |
| API | One Expo Router API route on EAS Hosting, verifying the Clerk JWT on every request |
| Database | Neon (serverless PostgreSQL) + Drizzle ORM and `drizzle-kit` migrations |
| Background jobs | Inngest (durable steps, retries, crons) |
| AI | OpenAI: vision and text with structured output, image edits |
| Images | ImageKit: signed client uploads, private storage, signed and resized delivery |
| Payments | RevenueCat (`react-native-purchases`) + webhook entitlement mirror |
| Notifications | `expo-notifications`, Firebase Cloud Messaging |
| Voice and PDF | `expo-speech-recognition`, `expo-print` + `expo-sharing` (on the device) |
| i18n | i18next: English, French, Arabic (RTL) |
| Monitoring | Sentry for the app and the server, including AI spans with cost |
| Website | Separate Next.js static site in [`website/`](website/) on Cloudflare Workers |

---

## Architecture

```
Expo app (src/app, Expo Router)
 ├─ Clerk session · RevenueCat · expo-camera · expo-image · Sentry
 ├─ on the device only: Skincare Report PDF · voice input · widgets
 └─ calls → src/app/api/[...path]+api.ts → src/lib/server/router.ts   (EAS Hosting)
              ├─ verifies the Clerk JWT on every request
              ├─ Neon Postgres (serverless driver, Drizzle)
              ├─ ImageKit: signed uploads, private storage, signed URLs
              ├─ OpenAI: vision, structured text, image edits
              ├─ /api/inngest              → durable simulation pipeline + crons
              ├─ /api/webhooks/revenuecat  → entitlement mirror
              ├─ /api/webhooks/clerk       → user created / deleted
              ├─ /api/app-version          → minimum store version per platform
              └─ /api/health               → uptime check
```

- **Business logic lives on the server**: credits, entitlements, limits and prompts. The app holds no secrets.
- **Remote settings and a kill switch** (`app_config`) pause AI features or change daily limits without a deploy.
- **Funnel metrics without an analytics vendor**: a server-written `events` table, read with `npm run db:funnel`.

---

## Project structure

```
src/
├─ app/            # Expo Router screens, layouts and the API route
├─ components/     # UI, glass primitives, tabs, voice, demo, states
├─ db/             # Drizzle schema
├─ i18n/           # i18next setup and EN / FR / AR strings (locales/)
├─ inngest/        # background functions (simulation, Day 0, reminders, crons)
├─ lib/            # client logic, simulation plan, and lib/server/ (routes, AI, billing)
├─ theme/          # colors and design tokens
└─ widgets/        # Home Screen widgets
drizzle/           # SQL migrations
languages/         # localized iOS and Android permission texts
modules/           # local native module (reminders)
plugins/           # Expo config plugins
website/           # marketing and legal site (Next.js)
design/            # design references and the design system
docs/              # App Store listing and release notes
```

---

## Getting started

### Prerequisites
- Node.js LTS and npm
- Xcode (iOS) and/or Android Studio (Android) for development builds. Neem uses native modules, so **Expo Go is not enough**.
- Accounts for Clerk, Neon, ImageKit, OpenAI, Inngest, RevenueCat and Sentry

### 1. Install

```bash
git clone https://github.com/HoucineBousfiha/neem-ai-app.git
cd neem-ai-app
npm install
```

### 2. Configure the environment

Create a `.env` file at the project root. Only `EXPO_PUBLIC_*` values reach the app bundle; everything else stays on the server.

<details>
<summary><b>Environment variables</b></summary>

```bash
# App (public)
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=
EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT=
EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=
EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=
EXPO_PUBLIC_SENTRY_DSN=
EXPO_PUBLIC_WEBSITE_URL=

# Server
DATABASE_URL=                 # Neon
CLERK_SECRET_KEY=
CLERK_JWT_KEY=
OPENAI_API_KEY=
IMAGEKIT_PRIVATE_KEY=
IMAGEKIT_PUBLIC_KEY=
IMAGEKIT_URL_ENDPOINT=
INNGEST_SIGNING_KEY=          # or INNGEST_DEV=1 locally
REVENUECAT_SECRET_API_KEY=
REVENUECAT_PROJECT_ID=
REVENUECAT_WEBHOOK_AUTH=
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
SENTRY_DSN=
RESEND_API_KEY=
```

</details>

### 3. Set up the database

```bash
npm run db:migrate   # apply the Drizzle migrations to Neon
npm run db:seed      # seed the 18 face models from ImageKit
```

### 4. Run locally

```bash
npx inngest-cli@latest dev    # Inngest Dev Server for background jobs
npx expo run:ios              # or: npx expo run:android (builds the dev client)
```

After the first build, `npx expo start` starts the dev server for the installed development build.

---

## Quality and testing

```bash
npm run lint         # ESLint (expo lint)
npx tsc --noEmit     # typecheck
npm test             # unit tests (node --test)
npx expo-doctor      # dependency and config checks
```

The simulation plan, routine schedule, daily allowance, product analysis, app version check and more are covered by unit tests. Every pull request is reviewed by CodeRabbit, and progress is tracked feature by feature in [`PLAN.md`](PLAN.md).

---

## Privacy and safety

- **No face photos.** Simulations run on AI face models; Neem never asks for a selfie.
- **Secrets stay on the server.** The app talks only to Neem's API, which verifies every request.
- **Private images.** Uploads are signed by the server and delivered through signed ImageKit URLs; old scan photos are trimmed automatically.
- **Account deletion** in the app removes the account and its data, including Sign in with Apple token revocation.
- **Not medical advice.** Neem shows AI-generated cosmetic previews for information only. It does not diagnose or treat any condition, and real results vary. Users acknowledge this once before their first simulation, and must be 16 or older.

<div align="center">
<br />

[Website](https://neemai.app) · [Terms](https://neemai.app/terms) · [Privacy](https://neemai.app/privacy) · [Support](https://neemai.app/support)

<sub>Made with care by Houcine Bousfiha.</sub>

</div>
