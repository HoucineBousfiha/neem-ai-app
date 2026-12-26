# Neem live server

Tells open screens (app, website, seller area, admin) that something changed, so they read it again
from the API. It never carries the data itself. PLAN.md 7.10 explains why; without it everything
still works, only not at once.

It also says who is online and who is typing, only to the other side of a conversation they already
have (PLAN.md 7.12). That is kept in memory, never in the database.

- **Run it here:** `npm run live:dev` from the repository's root (port 8090, reads the root `.env`).
- **Test it:** `npm run live:test`.
- **Host it:** any host that keeps a Node 24 process on (not EAS Hosting or a Worker). See `Dockerfile`.
  One process is enough; one database must have one live server, or they would share its notes.

| Variable | What it is |
|---|---|
| `DATABASE_URL` | The same Neon database as the API. It reads who runs a shop or is an admin, and takes the notes in `live_events` |
| `CLERK_SECRET_KEY` | The same Clerk instance as the API (`CLERK_JWT_KEY` too saves a request) |
| `REALTIME_SECRET` | Shared with the API, which sends it with each nudge |
| `WEB_ORIGINS` | Extra websites allowed to connect, separated by commas (neemai.app and localhost:3000 already are) |
| `PORT` | 8090 when it isn't set |

The API needs `REALTIME_URL` and `REALTIME_SECRET`; the app `EXPO_PUBLIC_REALTIME_URL`; the website
`NEXT_PUBLIC_REALTIME_URL`. `GET /health` says how many are connected, and how many as an account.
