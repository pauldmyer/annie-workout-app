# Handoff: Cowork design → Claude Code build

**Folder:** `/Users/lukemyer/Documents/AnnieMyerWorkoutApp-V2`. Open this folder in Claude Code and continue here.
**Gate:** the production build starts only after Luke approves the design. (Approved; the build is well under way.)

> **THE SURPRISE (top rule).** The app is a Christmas surprise for Annie. Until Luke says it has been revealed, **nothing may contact her or show up for her**: no emails, invites, sign-in codes, shares or notifications to her address, and never test with it. Decisions marked "Annie's call" are Paul's and Luke's for now, or wait until after the reveal. Paul stands in for her in the rehearsal. Her Squarespace account gets notices about the domain: never change her existing DNS records.

## Where things stand (Dec 11 2026)

- **Friday Circuit example and 9 new moves (branch `friday-example`, PR #39: GitHub's full run passes; not merged; Luke says "merge"):** `EXAMPLES.friday` in `shared/template-defaults.ts` lists the 13 stations of Paul's Dec 11 photo in order; `exampleFrom('friday')` fills the Friday blank with them (57:10; `shared/templates.test.ts`, `e2e/templates.spec.ts`; the Friday tile now asks "example or empty", so the e2e tap **Start empty**). Nine moves weren't in the bank and were added to `shared/bank-imported.json` with `source` "Annie's Friday Circuit station cards…" and the flag **"Friday card: Claude's best guess, Annie to check"** (Luke: "give your best guess… I will confirm once built"): `trx-tricep-extension`, `quad-raises-on-bench`, `chest-press-on-bench`, `med-ball-slams`, `bike-or-run`, `squat-3-pulse`, `curtsy-to-3-tri-kickbacks`, `balance-squats`, `battle-rope-or-jump-rope`. New equipment (`TRX`, `Med Ball`, `Bike`, `Battle Rope`, `Jump Rope`) and new drawn gear (`medball`, `trx`, `rope` with an `anchor`; `docs/art-style.md` §6). All 9 pictures pass the checks and are pending. **Needs Luke:** confirm or correct the 9 cues (open decisions A9), and listen to the 9 new name clips on `/#/studio/voice-check` before they ship (rendered with `tools/render-names.py`, same voice; "Start T R X tricep extension.", "Start squat with three pulses.", "Start curtsy to three tricep kickbacks." are the wordings to check).
- **Friday warm-up and Start fresh (branch `start-fresh`, on top of `bug-pass`; PR open, not merged; Luke says "merge"):** `WARMUP.onFriday` is `true` (Paul, Dec 11; open decision P17; Friday Circuit 57:10 pinned in `shared/templates.test.ts`). The live app stores its settings in full, so **Luke switches Settings → Admin → Warm-up & stretches → "Friday Circuits too" on** after the merge. **Start fresh** (Settings → Admin → Data and status; `POST /api/admin/start-fresh` with `{ confirm: 'START FRESH' }`, trainer-only; `Repo.startFresh`): clears every publication except `pub_card-*` (with its runs and index entries), every draft and every saved template; keeps people, exercises, pictures, videos, settings and classes. Luke runs it once before the reveal (backup first). **Launch week: take Start fresh out again** (Luke chose this). Classes on the live app are now the **6:15 Crew** and the **7:30 Crew** (Luke), with Everyone sees every class (confirmed by Paul, open decision #19).
- **Bug pass (branch `bug-pass`, PR open, not merged; Luke says "merge"):** a full check found no errors on the live app (`/api/health` on the latest version), no browser console errors on any screen, no layout breaks at phone or laptop in light or dark, and the full e2e green except the 3 known sandbox-only tests. Fixed: Everyone-mode wording (Preview & send, Take it down, removing a class, the Clients hint); `e2e/schedule.spec.ts` "drag … then Undo" broke once the real date passed Dec 10 (the browser was pinned to Dec 9 but the server wasn't), which would have failed every pull request, so `POST /api/dev/seed { today }` now moves the dev server's clock to that day (`devShiftMs` in `server/app.ts`; dev only). Beeps confirmed (P10, #7). Left for later: `npm audit` flags `@vercel/blob` 1.x's bundled `undici` (multipart parsing the app never uses; the fix is `@vercel/blob` 2.x, test a real upload on a preview with Blob connected); the other 11 are dev-only tools. Vercel's logs need Paul's account (Luke's connector is on his own scope).
- **Rehearsal review done (Luke and Paul, Dec 11):** voice, beeps and countdown on a real iPhone; the TV setup; Home Screen install, update banner, offline and Back; text size including Largest. Paul's trainer name is fixed. **Next: the family Claude project, batch 1** (`ship-a-change` and the package; `docs/family-project-plan.md`).

- **Everyone sees every class (merged Dec 10, PR #36):** `AppSettings.classWorkouts` (`'everyone'` by default, or `'their-classes'`; open decision #19). `seesClassWorkout(…, forEveryone)` lets every client see every live class workout; one-person workouts are unchanged (`server/isolation.test.ts` → R7 covers both modes). `named()` adds `classTime` (the classes' earliest time) so Today lists the same day's class workouts in class order. Clients → Classes has the switch; with Everyone it hides the people boxes, the invite form's class chips and each client's class line, and Preview & send counts every client. `memberIds` are kept, so switching back restores them.
- **Pop-up focus fix and trainers on Clients (merged Dec 10, PR #35):** `src/ui/Sheet.tsx` moved the focus to the panel on every redraw (its effect depended on the caller's new `onClose` each render), so a box inside a sheet lost the cursor after each letter; it now focuses once, on open (`e2e/settings.spec.ts` types a letter at a time). `GET /api/clients` lists joined trainers after the clients with `trainer: true` (`people()` in `server/app.ts`); Clients shows them as **Trainer**, Classes lets Annie tick them in (a new setup still starts with clients only), the Whole class count without classes and "In no class" leave them out, re-invite stays 404 for them, and `/api/export` → `clients` stays clients only.
- **Rename a trainer (merged Dec 10, PR #34):** Settings → Admin → Trainers → **Rename** on every trainer, owners included (`PUT /api/trainers/:id`, trainer-only; only the name changes). Paul's owner account was created as "Annie" by `ensureTrainers` (`server/seed.ts`), which names every new owner address "Annie"; Luke renames him with this. That default is unchanged (it only matters for a future owner address).
- **Largest-text fixes (merged Dec 10, PR #33):** the timer keeps one size at every text size (`html[data-text-size]:has(.player)` → 100%; Luke: "they are fine as is"); Schedule's dates go above the arrows on a phone (`.cal-title` order); One client… matches the chips; iPhone date and time boxes are plain boxes that fit their space (`@supports (-webkit-touch-callout: none)`), because a class's Time ran past its card on Luke's iPhone. Chrome doesn't reproduce the iPhone overflow, so `e2e/classes.spec.ts` checks the box stays inside its card on GitHub's iPhone (WebKit) run, and Luke checks on his phone.
- **Large text by default (merged Dec 10, PR #32):** every device starts at **Large** (112.5%) unless it chose Normal or Largest in Settings → Display (`src/prefs.ts` → `sizeOf`). Luke, Dec 10: Annie finds the screens hard to read. Reviewed every main screen at 390 px and 1440 px, light and dark; fixed what Large cut off: month titles wrap to two lines, Preview & send's left column grows with the text (`27.5rem`), text boxes grow with it (`max(16px, 1rem)`), the timer's "Set · Round" line wraps between its parts, a shorter picker search hint. At 320 px (an iPhone SE, or an iPhone set to Display Zoom → Larger Text) Large pushed Build, Exercises, Past workouts and Clients 10–60 px wider than the screen: the search box and the invite and class fields now shrink to fit. iPhone's own Larger Text (Dynamic Type) doesn't change the app, so the sizes don't stack.
- **Builder second pass (merged Dec 10, PR #31):**
  - **Favorite moves:** a star on every move in the picker and on Exercises (`Exercise.favorite`, on the server, in backups).
  - **Recent:** the picker opens with Favorites, then Recent (12 moves from her latest drafts and sent workouts; `shared/builder-tools.ts` → `recentMoves`), then every move.
  - **Save as template:** a visible button in the builder's summary strip, on a past workout and in a Schedule entry's actions; one naming sheet (`src/studio/SaveTemplate.tsx`), then "Saved. Find it on Build → Your templates" with Open Build. Build → **Your templates** starts a new draft from it; ⋯ renames or deletes it with Undo (`MyTemplate`, trainer-only `/api/templates`, `templates` in `/api/export`).
  - **Set ⋯:** Delete set (with Undo). Duplicate set was built, then removed after Luke's iPhone test (her formats have a fixed number of sets).
  - **American English** everywhere (Luke, Dec 10): AGENTS.md → Conventions; `shared/spelling.test.ts` guards it. Russian Twist's two keyframe labels are now "Center", which gave the picture a new version, so it's pending again until Luke or Annie approves it in Studio → Exercises → Pictures.
  - Tests: `shared/builder-tools.test.ts`, `shared/spelling.test.ts`, `server/api.test.ts`, `server/isolation.test.ts`, `e2e/builder-tools.spec.ts` (phone and laptop), `e2e/a11y.spec.ts`. Spec: product-spec → Build, Builder, Picker; acceptance S22–S23.
  - **Not built:** duplicate set, drag to reorder.
- **Open in app links (merged Dec 9, PR #29):** Claude puts a workout or a new exercise into a link or a code (`npm run link -- <file.json>`); a trainer opening it gets a new draft in the builder (class and day ready on Preview & send) or the new-move form, and nothing goes out until Send or Save. Moves are matched by id, exact name or a one-move alias, never guessed ("Not found, pick a move"; the server also refuses to send a move that isn't in the bank). Studio → Build → **Paste from Claude** takes the same code. `docs/family-project-plan.md` §7 has the design; `shared/claude-link.ts`, `src/studio/FromClaude.tsx`. **Luke's iPhone test (Dec 9) fixed on the branch:** a move to pick opens its set and has a button in the note; the cue box grows; chips no longer look half-chosen after a tap (iOS kept `:hover`, now only on devices with a mouse); `shared/bank.test.ts` allows moves from outside the spreadsheet by their `source`, so `npm run check` passes on Luke's Mac too.
- **Family Claude project (planned, Dec 9):** Paul and Annie will maintain the app through a Claude project on Paul's laptop. `docs/family-project-plan.md` holds the plan, the skills to write, the open questions, and a log; every change that affects maintenance updates it. **Shipping since Dec 9:** a GitHub ruleset makes `check` + `e2e` required on `main`, auto-merge is on, and CI runs in about 6 min.
- **Classes (merged Dec 9, PRs #21 and #26):** more than one class (Annie's 6 am and 7 am). Clients → Classes (name, time, people); Preview & send picks one class or several; the server shows clients only their classes' workouts (R7). `shared/classes.ts`, `src/studio/ClassesCard.tsx`; product-spec → Schedule → Classes. Follow-up (Dec 9): Schedule filters per class, a class picker on the invite form, Send again keeps the classes, Today names the class, and a warning when removing a class with upcoming workouts.
- **Merged Dec 9-10:**
  - the forest top bar in light mode (Studio on phone and laptop, the client pages; dark mode unchanged)
  - the start screen fits a sideways phone
  - "Clients and upcoming workouts" defaults to This week, and clients see their last 2 class workouts
  - Schedule filters by class; an invite picks a class; Send again keeps who it went to; Today names the class
  - phone and laptop ship together (AGENTS.md rule, `e2e/parity.spec.ts`)
  - **"Open in app" links** and Paste from Claude (PR #29, `shared/claude-link.ts`, `npm run link`)
  - GitHub's tests on 4 machines (about 6 min), with a ruleset requiring `check` + `e2e` and auto-merge
  - the tests run on Denver time (`playwright.config.ts` → TZ), so they no longer straddle midnight UTC at 5 pm
- **Production is live for testing** at https://app.annieeatsandexercises.com. `/api/health` shows the live version (the short commit of `main`). The email switch is **off** in production.
  - **GitHub:** `pauldmyer/annie-workout-app`, **public for the build month**, private again before launch (Launch checklist). Luke is a collaborator.
  - **Vercel** (Paul's Hobby account, team "Annie Exercises"): project `annie-workout-app`, production branch `main`. Each branch gets a test version at `https://annie-workout-app-git-<branch>-annie-exercises.vercel.app`. Luke keeps `first-preview` as his iPhone test address. **Vercel Authentication is off** while Luke tests on his phone; it goes back on before launch.
  - **Upstash:** one free database, `annie-production`, Production only. Test versions use the memory store.
  - **Resend, the app's address and Blob are done** (Paul's own Claude, `docs/ACCOUNTS.md` → N1–N4): email comes from `Annie <workouts@mail.annieeatsandexercises.com>`; videos go to the public Blob store `annie-videos`.
  - **Production settings:** `AUTH_SECRET`, `APP_URL`, `TRAINER_EMAILS`, `EMAIL_FROM`, `RESEND_API_KEY`, `KV_*`, `BLOB_READ_WRITE_TOKEN`, `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY`. Preview: `AUTH_SECRET`, `DEMO_MODE`.
  - **Trainers:** `TRAINER_EMAILS` holds Annie's address and paul@athian.ag; Paul is adding Luke's (and maybe pdmyer@gmail.com). After the Settings branch merges, more trainers are added in Studio → Settings → Admin, and `TRAINER_EMAILS` is the owner list.
  - **Test data:** Paul published a test workout on production. All test data goes before the reveal (Launch checklist).
- **`polish` (merged):** a usability and visual pass for Annie (CHANGELOG, Dec 7; `docs/product-spec.md` → Words, Workouts, Builder, Preview & send, Settings, the welcome, Design decisions 10–14; `docs/acceptance-tests.md` → UX1–UX12):
  - words: the Studio talks to the trainer signed in; Send / Take it down / "27 moves"; no behind-the-scenes text (the dev bar lists a draft's "Unconfirmed" values)
  - Workouts home: drafts, reuse a past workout (`#/studio/past` for all), templates; the builder's sets fold (remembered per device), Undo for deletes, a bottom "Preview & send" bar on phones, two columns from 960 px
  - **no publish day preselected** (Luke; `PUBLISH_DEFAULTS.daysAhead = null`, `docs/open-decisions.md` P13), so the S1 path is 10 taps (11 since the Build tiles, Dec 8)
  - Settings as a list of pages (Admin too: `#/studio/settings/admin/<page>`); clients list fixed on an iPhone SE
  - the welcome for trainers, once per account (a new optional `welcomedAt` on the user record, `POST /api/me/welcomed`; old records read as "not yet", so Paul and Luke see it once too)
  - visual: one solid button per screen, two pill styles, contrast at WCAG AA (axe in `e2e/a11y.spec.ts`, both themes), **dark mode** following the phone (Settings → Display → Appearance), Annie's mark on sign-in, empty states
  - tools: `npx playwright test -c scripts/screens` takes light/dark screenshots (iPhone 13, iPhone SE, laptop) into `private/screens/`; `@axe-core/playwright` is a new dev dependency.
- **Schedule (merged, PR #3):** a **Schedule** tab, first in the Studio (week agenda / month grid, filters, move with Undo, copy, edit as new, unpublish with "has anyone started it", "+ Schedule" on any day from today), the **Class schedule** and **Clients can see upcoming workouts** settings, and Workouts slimmed to the builder ("Next up", Past workouts as a list). Move keeps the same publication and snapshot and stores the new day beside the document (PR description; `docs/product-spec.md` → Schedule).
- **Build tab (PR #7, Dec 8):** the Workouts tab renamed **Build**: four template tiles first (example or empty in a sheet), **Copy last class**, **In progress** drafts (fill, last edited, ⋯ rename/delete), **Reuse a past workout** with search (Use again → an editable copy). "Next up" removed (Schedule has it). Second pass built Dec 10 (first bullet above); drag to reorder is not planned for now.
- **Luke's Dec 8 notes (PR #8):** Reorder (↑ / ↓) in each set; "Between rounds" label fixed and showing "Normal rest · 15s"; the timer's "Up next" line follows the next move's equipment (frozen in new snapshots as `equipment` / `equipmentEither`); Cardio is a beating heart; "Run or Farmer Carry" shows both pictures. The 8 cool-down stretches are drawn (PR #9, pending review on the Pictures page; Leg Crossover is the weakest from the side).
- **Friday Circuit stations (PR #11, Dec 8):** station board on the class TV, "pick your starting station" on phones, printable station signs, and a "turn sideways" hint on the TV view (mirroring follows the phone; a web app can't force landscape). `src/player/stations.ts`; product-spec → Timer. Needs a real class-TV check (mirror a sideways phone).
- **iPhone tab bar (Dec 8, night):** iOS 26 leaves the Home Screen app's viewport shrunk or shifted after the keyboard or a picker closes, so the fixed tab bar floats mid-screen. `src/pwa/viewport-heal.ts` re-measures it (iPhone/iPad Home Screen app only; a known WebKit bug, workaround not guaranteed). Needs a check on Luke's phone.
- **Warm-up lead-in (Dec 8, night):** "Starting warm-up in ten seconds." (new clip, rendered from the model copied off Luke's Mac; Luke asked to ship it straight away, so his listen comes after) when the workout opens with its warm-up.
- **Dec 8 evening (merged, PR #15):** Light is the default appearance (Settings → Display: Light / Dark / Match phone); the logo bar at the top of the Studio's phone screens; the logo on the printed station signs; the icon files renamed `.v2` so phones fetch the new icon (iOS's own Dark icon style still shows web-app icons on black: nothing a web app can change).
- **Official logo (Dec 8):** the designer's files are in `brand/official/`; `python3 scripts/make-logos.py` (needs ghostscript + poppler) writes `public/brand/annie-logo-*.svg` and the exact triangle `annie-mark.svg`; `npm run icons` renders the icons from it on #1e3218. The Home Screen icon only changes after removing and re-adding the app.
- **Warm-up & stretches (branch `warmup`, Dec 8):** every new 4x2, 3x3 and Blank workout opens with Annie's warm-up (8 moves × 0:20, Break 1:00; Friday only with "Friday Circuits too") and ends with the stretches (Blank now too). Settings → Admin → Warm-up & stretches holds the defaults (`warmup`, `warmupOnFriday`, `stretches` in AppSettings). "That's halfway" only for the closing plank. Plank 1:00 and stretches 0:30 with no breaks are confirmed (Luke). New exercises Walk-Outs, Front Lunge Twist, Cross Body Toe Touch (flagged "Warm-up: Annie to check the cue"; pictures pending).
- **Tests:** `npm run check` and `npx playwright test` (iPhone WebKit and desktop, plus the installed/offline app) pass on this Mac. CI runs both jobs on every pull request and on `main`.
- **Pictures:** every exercise in the bank is drawn (Windshield Wipers since Dec 8, head-on from the feet: A8; Walk-Outs, Front Lunge Twist, Cross Body Toe Touch for the warm-up), plus Run, Farmer Carry and the stretches. Approvals wait for Paul and Luke, or for Annie after the reveal (Launch checklist).
- **Voice:** every exercise, block item and stretch says its own name. Waiting for Luke's listen on `/#/studio/voice-check`: the 8 stretch clips (Dec 6) and "mountain clymers" (Dec 5). **Rendered Dec 8, waiting for a listen:** Walk-Outs, Front Lunge Twist, Cross Body Toe Touch (rendered in the cloud from the model copied off Luke's Mac: a re-render of Goblet Squat there matched the approved clip to within 1 sample step of 22,282).
- **Waiting on people:**
  - **Luke:** on a real iPhone: the welcome (add yourself as a new trainer, or use Settings → App → Welcome tour), the bottom "Preview & send" bar above the Home Screen app's safe area, dark mode at night. Still from before: try Back on a real iPhone (restart, previous, during a rest, paused) and the TV laptop's ←. Settle beeps vs a spoken countdown (P10). The two listens above. On a real iPhone: the update banner after a finished workout (O7) and the one-code join (R5b).
  - **Paul:** check the trainer list in Studio → Settings → Admin; keep "Send email to clients" off until launch. Set up the 6 am and 7 am classes and their people on **Clients → Classes**, and the class days in **Settings → Admin → Class days**. Clients see "This week" by default now (Settings → Admin → Clients and upcoming workouts). Answer his doc's blank rows (Friday run length, 12 or 13 stations, a switch before the run, a Friday plank, rests before the plank and between stretches, 0:30 per stretch).
  - **"Annie's" questions** (`docs/open-decisions.md` → For Annie) are Paul's and Luke's for now, or wait until after the reveal.
- **Next (Luke, Dec 10):**
  1. ~~The builder's second pass~~ (built Dec 10; PR waiting for Luke's "merge" and a try on his iPhone).
  2. Freeze features, then step 8: real-device QA and the rehearsal, with **Paul standing in for Annie**.
  3. The family project's skills (`docs/family-project-plan.md` §2), built against the finished app.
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
| Text wordmark | **Icon done (Dec 7 2026):** Annie's logo mark, the sage triangle "A" of her website logo, redrawn as one SVG (`public/brand/annie-mark.svg`, fitted to her logo's PNG) is every icon and the favicon (`npm run icons`), sage on forest. The in-app wordmark is still text. |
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
   - Manifest, icons (`npm run icons`, from Annie's logo mark `public/brand/annie-mark.svg` since Dec 7 2026) and the install hint / Install button.
   - New versions wait for a safe moment: "A new version of the app is ready · Reload", never during a timer.
   - Studio is its own bundle (clients never download it); main bundle 678 kB → 319 kB.
   - Still to confirm on a real iPhone: `docs/acceptance-tests.md` → O7.
6. **Voice extension.**
   - Extend `render-countdown.py` with `Start <name>.` prompts, render them, and listen to each one.
   - Move to one file per clip with a manifest. Keep the existing 8 clips byte-identical.
7. **Provisioning (only with Luke; Paul owns and creates every account, per `docs/ACCOUNTS.md`):**
   **Done (Dec 7 2026), option (a): Vercel Hobby with a public repository** for the build month, switched to private before launch. GitHub (`pauldmyer/annie-workout-app`, Luke a collaborator), the Vercel project with `main` as production, the Upstash database `annie-production` (Production only; the free plan allows one, so test versions use the memory store), and the Production and Preview settings. The first test version passed the iPhone check (O7).
   - [x] the Upstash driver behind `RedisLike` and the Vercel function entry for `/api`
   - [x] a **new** Vercel project (Hobby, public repository) and a **new** Upstash database (Vercel Marketplace), both under Paul
   - [x] production-only environment variables (and `AUTH_SECRET` + `DEMO_MODE=1` for Preview)
   - [x] a Resend domain (`mail.annieeatsandexercises.com`, Verified), `RESEND_API_KEY` and `EMAIL_FROM` (Paul's Claude, Dec 7 2026: `docs/ACCOUNTS.md` → N2)
   - [x] the app's address `app.annieeatsandexercises.com`, and `APP_URL` moved to it (N1)
   - [x] Vercel Blob `annie-videos` for Annie's videos, connected to Production (N3)
   - [ ] optional while the repository is public: GitHub branch protection on `main` requiring the `check` and `e2e` CI jobs (free for public repositories; GitHub Free drops it for private ones)
   - optional: long-lived cache headers for `/assets/*` (content-hashed); `/sw.js` must stay revalidated (Vercel's default for static files is fine)
   - nothing shared with Setwise
8. **Real-device QA** per `docs/acceptance-tests.md`, then a rehearsal with **Paul standing in for Annie** (the surprise): her class TV and one travel workout.

## Launch checklist (before any client gets access)

In order. Each line says who does it.

- [ ] **Pictures** (Paul and Luke, or Annie after the reveal): review each picture in Studio → Exercises → Pictures (**That's my version** / **Needs a change**). Then switch Studio → **Settings → Admin → Pictures** to **Approved only**, so no picture reaches clients (phones or the class TV) until it is approved. Until then clients see every picture except "Needs a change" (`docs/open-decisions.md` A6). Studio always shows every picture.
- [ ] **The rehearsal** (Paul stands in for Annie): her class TV and one travel workout, per `docs/acceptance-tests.md` → Real-device QA. Record it in `docs/qa-log.md`.
- [ ] **Remove the test data** on production (Paul's test workout and anything else made while testing). Download a backup first (Studio → Settings → Admin → Data and status, or the bottom of any Studio page). Take down sent workouts, delete drafts, and remove test clients; Claude can help with a list, but changes data only with Paul's OK.
- [ ] **Turn Vercel Authentication back on** for test versions (Paul: Vercel → the project → Settings → Deployment Protection). It was switched off so a Home Screen app could open a test version.
- [ ] **Make the repository private** (Paul: GitHub → Settings → General → Danger Zone → Change visibility → Private). From then on only Paul's commits deploy on Hobby, which suits life after launch (`docs/ACCOUNTS.md`, rule 2).
- [ ] **Email to clients on** (Paul, only when Luke says the app is ready): Studio → **Settings → Admin → Send email to clients**. Until then only trainers get sign-in codes, invites are copied as links and never emailed, and the Studio shows a banner.
- [ ] **The reveal** (Luke says when). Until then the surprise rule (top of this file) holds.
