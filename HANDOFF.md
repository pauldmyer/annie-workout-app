# Handoff: Cowork design → Claude Code build

**Folder:** `/Users/lukemyer/Documents/AnnieMyerWorkoutApp-V2`. Open this folder in Claude Code and continue here.
**Gate:** the production build starts only after Luke approves the design. (Approved; the build is well under way.)

## Where things stand (Dec 7 2026)

- **Built and tested locally:** steps 1–6 below, and step 7 in code. Nothing is pushed, deployed or created on any service. There is no git remote yet.
- **Tests:** `npm run check` (711 unit tests, voice hashes, typecheck, build) and `npx playwright test` (86 tests on iPhone WebKit and desktop, plus the installed/offline app) all pass. Every commit was gated by both.
- **Templates:** Paul answered most of his doc on Dec 6 2026 (`docs/open-decisions.md` → Pending Paul): between sets 3:45, a 3-move 3x3 core, Friday break 1:30, the 14 stretch names, and the countdown only at the end of exercises. Totals: 4x2 50:15, 3x3 51:15, Friday Circuit 53:30 with stretches. His blank rows keep their defaults.
- **Pictures:** 121 of Annie's 122 exercises are drawn (Windshield Wipers has none, by decision: A8), plus Run and Farmer Carry. Luke reviewed them in the dev Studio, and every "Needs a change" note has been redrawn. They wait for Annie's review; launch switches clients to approved-only (Launch checklist below).
- **Voice:** every exercise, block item and stretch says its own name. Waiting for a listen on `/#/studio/voice-check`: the 8 stretch clips (Dec 6) and "mountain clymers" (Dec 5).
- **Waiting on people:**
  - **Luke:** choose first-deploy option (a) or (b) in `docs/ACCOUNTS.md`. Settle beeps vs a spoken countdown (P10). Do the two listens above.
  - **Paul:** create the accounts per the checklist, and answer his doc's blank rows (Friday run length, 12 or 13 stations, a switch before the run, a Friday plank, rests before the plank and between stretches, 0:30 per stretch).
  - **Annie:** review the pictures. Confirm the 3x3 core (3 moves) and the questions in `docs/open-decisions.md` → For Annie.
- **Next build step:** the first preview deploy (step 7, with Paul), then the iPhone checks O7 and step 8.
- **Dev server:** `npm run dev` keeps its data, including Luke's picture reviews and notes, in `private/dev-store-5173.json` (git-ignored). Exports of the reviews are in `private/reviews-2026-12-0*.json`.

## Done (design phase)

- A clickable prototype in React + TypeScript + Vite. Run it with `npm install && npm run dev`.
  - **Studio:** copy a circuit / Format A / Format B / Blank; editor with mixed section types, rounds, timing overrides, Add exercises in every section, swap / reorder / remove, and editable between-set and closing blocks; Preview & publish (exact timeline, audience, day, note, idempotent publish); exercise bank; clients and invites; six illustration concepts.
  - **Client:** Today (class, Just for you, recent) and workout detail.
  - **Timer:** phone portrait, landscape/tablet/laptop, and TV, with the approved voice.
- Annie's bank: 55 moves taken from her five cards and Paul's example set, with sources recorded for each move.
- Timer engine ported to TypeScript with the reference semantics. 12 unit tests, plus the 18 original reference tests, all pass.
- Checked with Playwright on iPhone 13 portrait and landscape, a 1440-wide laptop, and a 1280/1920 TV:
  - copy → swap 2 → publish took 9 taps
  - client isolation held
  - timer work → rest → +30 → pause → skip → done all behaved correctly

## Mocked (prototype only; replace in the build)

| Mock | Production |
| --- | --- |
| `src/store.ts`: localStorage, a role switcher, mock role checks | **Built (steps 3–4):** Hono API with server-enforced roles; memory store locally, Upstash when deployed (`docs/product-spec.md` §API) |
| "View as" bar, fictional clients | **Built:** email invite and email-code sign-in. The dev bar and demo people stay for local runs and preview deploys (`DEMO_MODE`) |
| Invite "sent" | **Built, not live:** Resend in production only, chosen by configuration (`server/production.ts`); codes print to the terminal or Vercel logs elsewhere. Needs Paul's OK before the first real send. |
| Drafts saved locally | **Built:** server drafts with revision compare-and-set (cross-device sync) |
| No service worker | **Built (step 5):** installable, with a service worker for the shell and voice; each opened workout kept in IndexedDB with its clips and pictures cached. |
| Text wordmark | Annie's logo file (Luke to supply) |
| Class transition order | Confirmed from a real Seconds Pro timer (`docs/open-decisions.md` #1–4). The 14 stretch names came from Paul's doc (Dec 6 2026) |
| 3 named voice clips | Rendered clips for every name in the same voice (`docs/timing-rules.md` §Voice) |

## First implementation steps (after approval)

**Progress (Dec 4 2026):** steps 1–4 are done (see `git log` and `CHANGELOG.md`). After Luke and Paul's design call: four templates (4x2, 3x3, Friday Circuit, Blank) replace Format A/B; per-round timing and between-round blocks; "How it runs" per set; Past workouts with Publish again / Edit a copy; tomorrow as the default publish day; "That's halfway"; a 3 s countdown (beeps by default since Dec 4; only at the end of exercises since Dec 6); picture data files with a review page; and an importer for Annie's exercise notes. **Every template and timer default is in `shared/template-defaults.ts`**; Paul answered most of his template doc on Dec 6 2026 (`docs/open-decisions.md` → Pending Paul). Then:
- the bank became Annie's spreadsheet (121 + Kettlebell High Pull)
- **step 6 (voice) is done for the current bank:** every exercise and block item has a "Start <name>." clip in the approved voice, plus "Starting in." The 14 stretches got theirs on Dec 6 (8 distinct names)
- move animations show for clients and in the timer
- Annie can upload her own form videos (Vercel Blob)
- Past workouts has a calendar
- **Accounts start on free plans** (`docs/ACCOUNTS.md`); later work is in `docs/roadmap.md` All services belong to **Paul**, and Luke is a collaborator: `docs/ACCOUNTS.md`. After launch Paul maintains the app with Claude: `MAINTAINING.md` and "Maintainer mode" in `CLAUDE.md`.

1. **Git and CI.**
   - Run `git init`.
   - Add a CI workflow with typecheck, vitest, the reference tests and Playwright (iPhone WebKit and desktop).
   - Do **not** add a remote until Luke says so.
2. **Shared schemas.** Move `src/domain/*` to `shared/` as zod schemas. Keep `compile()` and `engine.ts` pure, and keep their tests.
3. **API with a memory driver first.**
   - Hono app with a `RedisLike` interface (memory + Upstash), `keys.ts`, auth (email code + session cookie), and roles.
   - Routes as in the spec, with idempotent publish (`SET NX idem:{key}`) and immutable publication snapshots.
   - Write role-isolation tests R2–R5 before writing any UI wiring.
4. **Swap `store.ts` for API hooks** (TanStack Query or a thin fetch layer). Keep the same function names so the screens barely change.
5. **PWA and offline.** **Done (Dec 5 2026):** `docs/product-spec.md` → Offline; tests in `e2e/pwa.spec.ts` (production build, iPhone WebKit and desktop).
   - Service worker (`sw/sw.ts`): app shell + the approved voice, served byte for byte; never `/api`.
   - Opening a workout (page or timer) saves its snapshot in IndexedDB and caches its name clips and pictures; signing out wipes it.
   - Manifest, icons (`npm run icons`, a placeholder "A" until Annie's logo) and the install hint / Install button.
   - New versions wait for a safe moment: "A new version of the app is ready · Reload", never during a timer.
   - Studio is its own bundle (clients never download it); main bundle 678 kB → 319 kB.
   - Still to confirm on a real iPhone: `docs/acceptance-tests.md` → O7.
6. **Voice extension.**
   - Extend `render-countdown.py` with `Start <name>.` prompts, render them, and listen to each one.
   - Move to one file per clip with a manifest. Keep the existing 8 clips byte-identical.
7. **Provisioning (only with Luke; Paul owns and creates every account, per `docs/ACCOUNTS.md`):**
   **Code ready (Dec 6 2026), nothing created:** the Upstash driver (`server/db/upstash.ts`, same contract tests as memory), the Vercel function (`server/vercel-function.ts`, bundled by `npm run build:vercel` into Vercel's build output, `scripts/vercel/output.mjs`), the Resend sender chosen by configuration (`server/production.ts`), `.env.example`, and the step-by-step checklist in `docs/ACCOUNTS.md` → First deploy. The first preview deploy is when the iPhone checks (O7) happen.
   - add the Upstash driver behind `RedisLike` and the Vercel function entry for `/api`
   - a **new** Vercel project (Hobby with a public repo, or Pro for the build month: Luke picks, `docs/ACCOUNTS.md`) and a **new** Upstash database (Vercel Marketplace), both under Paul
   - production-only environment variables
   - a Resend domain and the Resend `EmailSender`
   - GitHub branch protection on `main` requiring the `check` and `e2e` CI jobs
   - optional: long-lived cache headers for `/assets/*` (content-hashed); `/sw.js` must stay revalidated (Vercel's default for static files is fine)
   - nothing shared with Setwise
8. **Real-device QA** per `docs/acceptance-tests.md`, then a rehearsal with Annie: her class TV and one travel workout.

## Launch checklist (before any client gets access)

- [ ] **Pictures: switch to approved-only.** In `shared/art-review.ts` set `ART_CLIENT_VISIBILITY = 'approved-only'`, so no picture reaches clients (phones or the class TV) until Annie marks it "That's my version" in Studio → Exercises → Pictures. That's the roadmap rule; while we build, every picture except "Needs a change" shows (`docs/open-decisions.md` A6). Run `npm test` and the e2e suite, and update the "pending: still shown" line in `e2e/moves.spec.ts`.
