# Security

What protects Annie's app and her clients' data, what was checked, and what's left. Last full sweep: **Dec 14 2026** (Luke asked for a check against production standards). Re-run this list before launch and after any change to sign-in, roles or hosting.

## What's in place

**Signing in** (`server/app.ts`, `server/auth.ts`)
- No passwords. A 6-digit code is emailed; only its HMAC is stored, for 10 minutes. Sessions are random 256-bit tokens stored only as hashes. The cookie is `HttpOnly`, `Secure` and `SameSite=Lax`, and lasts 180 days, renewed at most once a day.
- Guessing a code: 5 tries per code, 5 codes per 15 minutes, and **15 wrong codes a day per address**, after which no code is sent or accepted until the next day. That's at most 15 guesses in a million a day (Dec 14 2026). Without the daily cap, the first two limits allowed about 2,400 guesses a day.
- **60 sign-in requests per network address per 15 minutes** (code, verify, invite accept). The address is hashed before it's stored (Dec 14 2026).
- The answer to "email me a code" is the same whether or not the address is on the roster, so nobody can find out who Annie's clients are.
- **Sign out of all devices** ends every session. Removing a trainer or a client ends theirs.
- Invite links are random 256-bit tokens, stored hashed. Each works once, for one address, for 7 days.

**Who sees what** (server-side only; `server/isolation.test.ts`)
- Clients get class workouts (per the class settings) and their own, nothing else, even from a direct link. "Not yours" and "doesn't exist" give the same 404.
- A client's **Today** is today, give or take a day for time zones. Asking for another day can't reveal workouts Annie hasn't opened yet (Dec 14 2026).
- Every Studio route is `trainerOnly`. The UI hiding a screen is never the control.
- The backup (`/api/export`) is trainers only. It holds no sessions, codes or invite tokens.

**Requests**
- Every change must be `application/json`. A form or page on another site can't send one, and the API grants no cross-site access (no CORS headers). Bodies are capped at 512 KB, and every input is validated (zod).
- Errors never show internals: "Something went wrong", with the details in Vercel's log.

**The browser** (`scripts/vercel/headers.mjs`; on Vercel through `scripts/vercel/output.mjs`, and on `vite preview` for the tests)
- **Content-Security-Policy:**
  - Scripts come only from the app itself: no inline scripts and no `eval`. Zod runs `jitless` (`src/zod-config.ts`).
  - Videos come only from the app and Vercel Blob, and embeds only from youtube-nocookie.
  - `frame-ancestors 'none'` plus `X-Frame-Options: DENY`: no other site can show the app in a frame (clickjacking).
- Also set: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy` that turns off the camera, microphone, location, payment and USB (screen wake lock stays allowed for the timer), and `Cross-Origin-Opener-Policy: same-origin`. Vercel adds HSTS (2 years).
- `e2e/csp.pwa.spec.ts` checks the production build:
  - the headers are present;
  - every Studio screen, building and sending a workout, the voice check and the timer run without a single policy violation.
- React escapes everything it shows, and nothing uses `innerHTML`. A video or demo link is only a link if it's `https://`, `http://` or the app's own path (`webUrl` in `src/client/MoveMedia.tsx`). The server only saves `https` links anyway.
- The service worker never caches `/api`. Signing out (or someone else signing in) wipes the offline copies.

**Hosting and data**
- Secrets live only in Vercel's environment settings, owned by Paul. The repo has none (`.env.example` holds names only), and Claude never reads or asks for them.
- Production refuses to start without `AUTH_SECRET` (32+ characters), `APP_URL`, `TRAINER_EMAILS`, the database and email. `DEMO_MODE` is refused in production, and test codes are only ever shown for fictional `@example.com` people on trial versions.
- **A trial version refuses the live app's database.** Each database is marked with the stage that first used it, and production always claims its own. If Upstash were ever connected to Preview too, trial versions would answer "isn't set up safely" instead of running on Annie's data (Dec 14 2026).
- **Live class** (`GET /api/live/feed/:feed`): the one API answer with no sign-in, and the one a cache may keep (one second at Vercel's edge). It holds only the class TV's button presses and their times: no workout, no names. Its 32-character id is an HMAC of the workout's id (with `AUTH_SECRET`), handed out only by `GET /api/live/:id` to people who can read that workout (same rule and 404). Only trainers can send presses. `server/live.test.ts` (Dec 14 2026).
- **Automatic nightly backups** (`server/backups.ts`, Dec 15 2026): saved to a **private** Vercel Blob store (`annie-backups`; no public URLs, unlike the video store), under the stage's own folder (`production/`, `preview/`) so a trial version's demo backups never mix with the live app's. Only trainers can list (`GET /api/backups`) or download (`GET /api/backups/:name`, names matching `annie-workouts-YYYY-MM-DD.json` only) them. `GET /api/cron/backup` needs no sign-in, as Vercel's cron calls it: it can only make *today's* backup if there isn't one yet (a database read otherwise, and a lock so two calls make one) and answers only whether it did. No `CRON_SECRET` to manage. `/api/health` shows only the day of the last one. `server/backups.test.ts`.
- `/api/dev/*` exists only in `npm run dev` and tests. The live app answers 404 (checked Dec 14 2026).
- Video uploads use a one-time token for exactly one file: its path, type, size and an hour's life. Files are public but at unguessable addresses.

**Dependencies.** `npm audit --omit=dev` (what runs in production): **0 vulnerabilities** (Dec 14 2026, after `@vercel/blob` 2.9 and pinning its `zod` to the app's patched one).

## Known and accepted

- **`exceljs`** (development only, `npm run import-bank`): its zip libraries have advisories (`unzipper`, `uuid`, `glob`, `archiver`). It only reads Paul's own spreadsheet on a laptop. Nothing reaches the live app, and no fixed `exceljs` exists yet. Re-check when one does.
- **Form videos are public links** (unguessable). Anyone given a video's address can watch that video. Making them private needs signed links (Vercel Blob's private storage); ask Paul if that's wanted.
- **Any trainer can make another trainer**, and only owners (`TRAINER_EMAILS`) can't be removed. That was the design choice (Dec 10 2026); keep the trainer list short.
- **`style-src 'unsafe-inline'`**: React's `style={…}` needs it. Inline scripts stay blocked, which is the part that matters.
- **Trial versions** answer anyone with their link until **Vercel Authentication** is back on (launch checklist). They only hold fictional people, and they refuse the live database.

## Before launch (HANDOFF → Launch checklist)
- Paul turns **Vercel Authentication** back on for trial versions.
- Paul makes the repository private (`tools/merge-when-green.sh` keeps merges safe on the free plan).
- Remove **Start fresh** after it has been used (it clears every workout, trainer-only, behind a typed confirmation).
