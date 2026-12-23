# Neem website

Landing page, legal pages, blog and the admin area for Neem (Next.js 16, Tailwind CSS 4), on
Cloudflare Workers.
A separate project from the Expo app in the repo root: its own `package.json`, excluded from the
app's TypeScript, ESLint and Metro configs.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build && npm run lint
```

## Deploy (Cloudflare)

Server rendering on a Cloudflare Worker named `neem-website`, through OpenNext
(`@opennextjs/cloudflare`; `open-next.config.ts`, `wrangler.jsonc`). Marketing, blog and legal pages
are still prerendered at build time and served from the Worker's static assets (no R2 bucket);
only dynamic pages render per request. There is no `proxy.ts`: Node proxy is experimental on
OpenNext, so Clerk runs in the browser and the Expo API checks access on every call.

```bash
npx wrangler login     # once, with the Cloudflare account that owns the site
npm run preview        # OpenNext build, served locally by the Workers runtime
npm run deploy         # OpenNext build, then deploy
```

Environment: see `.env.example` (copy it to `.env.local` for `npm run dev`; `.dev.vars` holds
`NEXTJS_ENV=development` plus the same values for `npm run preview`). `NEXT_PUBLIC_*` values are
read at build time; set `NEON_READONLY_DATABASE_URL` as a Worker secret
(`npx wrangler secret put NEON_READONLY_DATABASE_URL`), with a read-only Postgres role.

## Code shared with the app

The website builds on its own, so the app's code it needs is **copied**, not imported:
`app/tokens.css` (the theme's colours) and `neem/` (the Drizzle schema and the marketplace rules
in `src/shared/marketplace`). Run `npm run web:sync` in the app after changing them; an app test
fails while a copy is stale. Never edit those files here.

- `lib/data/`: server-only `SELECT`s for public pages (Neon over HTTP).
- `lib/admin-api.ts`: calls to the Expo API with the Clerk session token (writes, admin).

## Admin

`/admin`: the Neem admin area, English only and `noindex`. Sign in with a Neem account that has
admin access (`npm run admin -- grant <email>` in the app). The page checks `GET /api/admin/me`
and shows the dashboard (today: Overview, from `GET /api/admin/overview`).

## Pages

- `/` landing page, `/terms`, `/privacy`, `/support`. Point the app's `EXPO_PUBLIC_TERMS_URL`,
  `EXPO_PUBLIC_PRIVACY_URL` and `EXPO_PUBLIC_SUPPORT_URL` at the deployed `/terms`, `/privacy` and `/support`.
- Theme tokens mirror the app (`app/globals.css`); Light / Dark / System via the footer switcher.
- Images come from ImageKit (`lib/imagekit.ts`); upload new ones with `npm run imagekit:upload`
  from the repo root.
- Legal facts (provider, address, emails, age, governing law…) live in `lib/site.ts`, with the
  address and law per language. See `LEGAL_REVIEW.md` before changing them.

Optional env: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_STORE_URL`, `NEXT_PUBLIC_PLAY_STORE_URL`,
`NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`.
