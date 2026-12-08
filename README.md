# Annie's Workout App

Annie builds a workout once. Her class runs it on the studio TV, and each client can run the same workout on an iPhone, iPad or laptop.

**Status:** production build in progress (HANDOFF steps 1–4 done). The app talks to its own API (`/api`, Hono). Locally the API uses an in-memory store with fictional demo people, and emails are printed in the terminal, never sent. No accounts, secrets or services are needed to run it. Read `HANDOFF.md` and `MAINTAINING.md`.

## Run it

Requires Node 22.12 or later (Node 24 is fine).

```bash
cd /Users/lukemyer/Documents/AnnieMyerWorkoutApp-V2
npm install
npm run dev
```

Then open <http://localhost:5173>.

To try it on an iPhone on the same Wi-Fi, use the "Network" address that `npm run dev` prints (for example `http://192.168.1.20:5173`). Audio needs a tap to start, which is iOS behaviour. Over plain `http`, iOS won't grant the screen wake lock. Production runs over HTTPS.

## Other commands

```bash
npm run check          # everything CI runs except the browser tests: voice hashes, types, unit + API tests, build
npm test               # Vitest (engine, compiler, schemas, API, role isolation) and the original AnnieTimerReference tests
npm run test:e2e       # Playwright: iPhone (WebKit) and desktop flows against the dev server
npm run typecheck
npm run build          # type-check + production bundle in dist/
```

## Using the prototype

In development only, a yellow bar at the top has **View as**. It signs you in as Annie (trainer) or a fictional client (Maya, Jordan, Priya, Tom, Rosa) through a dev-only endpoint. **Reset** reloads the demo data. The bar and its endpoints don't exist in production builds. To try the real sign-in, sign out and use `maya@example.com`: the 6-digit code is printed in the terminal.

| Try this | Where |
| --- | --- |
| Start from a template, swap two moves, send | Studio → Workouts → **4x2 · Start with an example** → tap a move → **Swap** → **Preview & send** → pick a day → **Send to class** |
| The Friday Circuit | Workouts → **Friday Circuit · Start empty** → Add exercises (13 stations) |
| Reuse a past workout | Workouts → **Reuse a past workout** → **Use again**, or **See all past workouts** → open one → **Send again** or **Edit a copy** |
| How a set runs | In the builder, open a set (tap its one-line summary), then **How it runs**: Circuit · N× through / Straight sets · N× each / One pass |
| Between-set and closing blocks | The **Then** row inside each open set, and **Then, to finish** at the end |
| Send to one person | Preview & send → **One person** |
| Client Today | View as Maya: the class workout plus **Just for you** |
| Solo timer | Today → **Start** |
| TV view | Studio → Schedule → a workout → **Run on TV** (`#/tv/<id>`). Space pauses, ← back, → skips, + adds 30 s |
| Role isolation | View as Jordan, then open `#/studio`, or a link to Maya's private workout |
| Pictures and their review | Studio → Exercises → **Pictures** |
| Import Annie's exercise bank | `npm run import-bank -- "private/source/Annie Exercise Library_1.xlsx"` (her spreadsheet is the source of truth; dry run first, `--apply` to write). Notes in .md/.json/.txt merge in the same way. |
| Record a name in Annie's voice | `~/.cache/annie-voice/venv/bin/python tools/render-names.py --only <exercise-id>` (model outside the repo; see `docs/timing-rules.md`) |
| The welcome, dark mode | Settings → App → **Welcome tour**; Settings → Display → **Appearance** (or the phone's dark mode) |
| Screenshots for a design review | `npx playwright test -c scripts/screens` (light and dark; `SCREENS_OUT=private/screens/<name>`) |
| Listen to every recorded name | `npm run dev` → `/#/studio/voice-check` (dev only) |
| Past workouts calendar | Workouts → Past workouts → **Week** / **Month** |
| Annie's form video | Exercises → a move → Edit → **Add your form video** (dev stores files in `.local-uploads/`) |

## Layout

```
shared/         template-defaults.ts (EVERY template and timer default), zod schemas (schema.ts) + types,
                Annie's bank (cards + bank-imported.json), art/ (one picture file per move), templates, dates,
                compile() = the one source of timer steps. Used by both the app and the API.
server/         Hono API: app.ts (routes, roles), db/ (RedisLike, memory driver, keys.ts, repo), auth,
                publish (idempotent, write-once), seed, dev-plugin (serves /api inside `npm run dev`)
e2e/            Playwright flows (iPhone WebKit + desktop)
scripts/        check-voice (approved audio hashes), import-bank + import-sheet (Annie's spreadsheet and notes)
tools/          render-names.py ("Start <name>." clips in Annie's approved voice), voice-overrides.json
public/timer/   the approved voice (byte-identical), thats-halfway.wav, names/ (one clip per exercise + manifest)
private/        Annie's source files (git-ignored; never committed)
src/
  store.ts      API-backed cache with the prototype's function names; draft autosave with compare-and-set
  api.ts        fetch helper
  timer/        engine.ts (TS port of the reference engine), voice.ts (adapter), useTimer.ts (React wiring)
  studio/       Annie's Studio: workouts home, editor, picker, preview & publish, bank, clients, art concepts
  client/       Today, workout detail, sign-in and invite
  player/       One timer for phone, tablet/laptop and TV
  ui/           icons, bottom sheet, movement illustrations
public/timer/   Approved voice + audio routing, byte-identical to AnnieTimerReference/dist
reference/annie-timer/   Read-only copy of the reference engine, voice, tests and render script
docs/           product spec, timing rules, open decisions, acceptance tests, sources
```
