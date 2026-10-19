# Neem website

Landing page, Terms of Service and Privacy Policy for the Neem app (Next.js 16, Tailwind CSS 4).
A separate project from the Expo app in the repo root: its own `package.json`, excluded from the
app's TypeScript, ESLint and Metro configs.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build && npm run lint
```

## Deploy (Cloudflare)

Every page is static (`output: "export"` → `out/`), served as static assets by a Cloudflare
Worker named `neem-website` (`wrangler.jsonc`).

```bash
npx wrangler login     # once, with the Cloudflare account that should own the site
npm run deploy         # next build && wrangler deploy
npm run preview        # same build, served locally by wrangler dev
```

`NEXT_PUBLIC_*` variables are read at build time, so set them in the shell (or `.env.local`)
before `npm run deploy`. Add a custom domain in the Cloudflare dashboard (Workers → neem-website
→ Settings → Domains & Routes), then set `NEXT_PUBLIC_SITE_URL` to it and redeploy.

## Pages

- `/` landing page, `/terms`, `/privacy`, `/support`. Point the app's `EXPO_PUBLIC_TERMS_URL`,
  `EXPO_PUBLIC_PRIVACY_URL` and `EXPO_PUBLIC_SUPPORT_URL` at the deployed `/terms`, `/privacy` and `/support`.
- Theme tokens mirror the app (`app/globals.css`); Light / Dark / System via the footer switcher.
- Images come from ImageKit (`lib/imagekit.ts`); upload new ones with `npm run imagekit:upload`
  from the repo root.
- Unconfirmed legal facts (entity, address, emails, age, governing law…) live in `lib/site.ts`
  and render in [brackets] until filled. See `LEGAL_REVIEW.md` before publishing.

Optional env: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_STORE_URL`, `NEXT_PUBLIC_PLAY_STORE_URL`,
`NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`.
