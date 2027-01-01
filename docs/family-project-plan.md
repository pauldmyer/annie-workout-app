# The family Claude project: running plan

Luke's goal (Dec 9 2026): once Annie has the app, Paul and Annie look after it themselves through a Claude project on Paul's laptop, under Paul's Claude account. They aren't technical. They say what they want in plain words, and Claude does everything behind the scenes: code, pictures, voice, tests, merging and checking the live app. Luke sets it up and is the person to call.

**This is a living plan, not the final package.** Nothing here gets built as "the project" until Luke asks. Until then, every change to the app that affects how it's maintained adds a line to the log at the bottom (rule in `CLAUDE.md`) and updates the sections it touches.

## 1. What Paul and Annie will say, and what happens

| They say | Claude does | They see |
| --- | --- | --- |
| "I added a new exercise" | Finds it in the app, fills gaps in its description (asking about form only where Annie's words don't say), draws its moving picture, renders its spoken name, then shows the plan | A short plan: "Wall Sit: here's the picture and the voice, the cue reads…  OK?" → "Done, it's live" |
| "Add an exercise: …" | Same, but creates the exercise first, in Annie's words | Same |
| "I want a workout for Thursday: legs and glutes, 45 minutes" | Asks only what's missing (template, class or person, equipment, day), suggests moves and order from her bank, then on "build it" creates and schedules it | The suggested workout, then "Scheduled for Thu, 6 am class" and a link to it |
| "Check for anything missing" | Sweeps for moves with no picture, no voice clip, a broken video, pictures marked "Needs a change", class days with no workout | A short list and one "fix all of these?" |
| "The app is doing X and we don't like it" | Reads the logs and the report, reproduces it, makes the smallest fix, tests on phone and laptop | Before/after screenshots and a trial link, then "Fixed, it's live" |
| "Change the 4x2 rest to 20 seconds" | Changes the setting or the template default | The new total ("the 4x2 is now 55:10") and "Done" |
| "How do I …?" | Answers from the app's own guide, no code | Steps with the screen names they'll see |
| "Undo that" / "the app is down" | Rolls back first, then fixes | "Back to how it was. Working on the fix." |

The pattern for every change is **understand → ask only what's missing → show the plan → "yes" → build, test, merge, check live → one-line report**. "Yes", "do it", "ship it" and "build it" all mean go.

## 2. Skills (planned)

Skills live in the repo (`.claude/skills/<name>/SKILL.md`) so they're versioned with the code, and get packaged for Paul's account at setup if the project needs them there (see §4).

| Skill | Status | What it does | Uses |
| --- | --- | --- | --- |
| `exercise-pictures` | **Exists** | Draws or redraws a move's moving picture in the house style; leaves it pending for Annie | `npm run art:*`, `docs/art-style.md` |
| `exercise-voice` | **Exists** (Dec 13 2026) | Sets up the voice (`tools/setup-voice.sh`: the model from Paul's **Annie App** folder, checked byte for byte, pinned packages, a self-test against a shipped clip), renders only the asked-for "Start …"/"Or …" clips, updates the manifest hash, the listen on Voice check | `tools/render-names.py`, `tools/setup-voice.sh`, Voice check page, `scripts/check-voice.mjs` |
| `new-exercise` | **Exists** (Dec 13 2026) | "I added / add an exercise": an exercise link for Paul to **Save** in the app (if it isn't there yet), a backup, `npm run bank:add` to copy it into the repo with the app's id, then `exercise-pictures` and `exercise-voice`, one plan, one "yes", one pull request | the two above, `npm run link`, `npm run bank:add`, `backup`, `ship-a-change` |
| `design-workout` | **Exists** (Dec 13 2026) | "Describe a workout": asks template (the four built-in ones or **her own**, saved with Save as template), focus, equipment, length, who and when; suggests moves and order from her bank, leaning on her favorite and recent moves; "build it" makes an Open in app link (§7) she opens and sends | `npm run design:brief` (her classes, templates with times, favorites, recent and sent workouts, every move; `--from` turns her own template into a link file), `npm run link` (checks the moves, prints the `compile()` total, the link and the code) |
| `sweep` | **Exists** (Dec 13 2026) | Finds everything missing or waiting (new app moves, pictures, voices, "Needs a change", notes to check, videos and storage, empty class days, expired invites, the live version) and offers to fix, one skill at a time | `npm run sweep` (a backup + the repo), `/api/health`, Vercel `get_runtime_errors` |
| `fix-it` | **Exists** (Dec 13 2026) | Bug reports: is it happening now (rollback first) → the report, logs and data → a failing test → smallest fix → phone and laptop proof → ship; when to call Luke | Vercel logs, "Report a problem" text, `backup`, `ship-a-change` |
| `change-a-default` | **Exists** (Dec 13 2026) | Template and timer defaults: a Settings tap when the live app keeps it (warm-up, stretches, Blank's work/rest, countdown, class days), otherwise `shared/template-defaults.ts` only, with the pinned totals confirmed in plain words | `shared/template-defaults.ts`, `shared/templates.test.ts`, `docs/open-decisions.md` |
| `ship-a-change` | **Exists** (Dec 13 2026) | The one way every skill ships: branch → PR → checks → screenshots (phone and laptop) → auto-merge → wait for live → check `/api/health` → report. Every other skill ends by calling it | `gh`, the CI rule on `main` |
| `app-help` | **Exists** (Dec 13 2026) | Plain "how do I" answers from `MAINTAINING.md`, no code | docs |
| `backup` | **Exists** (Dec 13 2026) | Before any data change: get a backup, keep it, restore if needed | Studio → Download a backup, `/api/export` |
| `plan-the-week` | Idea | Plans the week's classes so muscle groups rotate and recent workouts don't repeat | Schedule, past workouts |
| `voice-check` / `picture-review` | Idea | Walks Annie through reviewing new pictures and clips on her phone | Pictures page, Voice check |
| `whats-new` | Idea | Explains what changed recently in plain words | `CHANGELOG.md` |
| `upkeep` | Idea | Monthly: dependency updates, the Playwright container tag, storage, costs | CI, `scripts/ci-config.test.ts` |

## 3. Big design decisions still open (the holes)

1. **Where Claude runs (settled, Dec 9 2026):** the same kind of setup Luke builds with. Claude in the Claude app with a cloud workspace that runs code (tests, pictures, voice rendering, `gh`), GitHub connected with push access to the repo, the Vercel connector, and the desktop app linked to Paul's laptop for his folders and its browser. Luke sets up the connectors on Paul's account. What has to be replicated, from what this build needed:
   - **GitHub:** Paul's account connected with push access to `pauldmyer/annie-workout-app` (the session clones it and uses `gh`).
   - **The desktop app open on Paul's laptop**, with the project folder connected, whenever Claude needs his files or his signed-in browser.
   - **The voice model** (hole 4): the cloud workspace can't download it, so it came from Luke's Mac through the desktop link.
2. **The folder should be a copy of the GitHub repo, not a frozen zip.** The repo is the source of truth; the cloud session clones it fresh each time. Paul's local folder (from the zip) should hold the project's own material (instructions, the voice model, backups), and if it holds the code too, Claude updates it from GitHub at the start of a session so it never drifts.
3. **How Claude acts inside the live app without passwords.** "Build it and schedule it" and "find the exercise she added" need the live app as a trainer. Rules forbid storing credentials. Options:
   - (a) Claude uses the browser Paul or Annie is already signed into (Claude in Chrome / the built-in browser) and clicks through the Studio. No secrets, slower.
   - (b) **"Open in the app" links.** Claude writes the workout or exercise into a link; tapping it opens the builder pre-filled, and Annie taps Send. No secrets, Annie stays in control. A small feature to build.
   - (c) A proper connector (an MCP server for the app with its own sign-in). The most capable, the most work, and a new security surface.

   **Recommendation:** (b) for workouts and exercises, (a) for reading what's there (or a backup file Paul shares).
4. **The voice model isn't on GitHub.** Rendering a clip needs the Supertonic model and its Python setup: 634 MB in `~/.cache/annie-voice`. It had to be copied from Luke's Mac because Hugging Face is blocked in the cloud sessions. Options:
   - keep a copy where sessions can fetch it (a private release asset or Blob storage)
   - install it once on Paul's laptop
   - render clips in a GitHub Action

   Must be decided before `exercise-voice` works without Luke. **Decided** (below) and built (Dec 13 2026): `tools/setup-voice.sh`.
5. **GitHub after the repo goes private.** The rule on `main` (checks must pass) and auto-merge only work on a free plan while the repo is public. Private needs GitHub Pro (about $4/month), or Claude goes back to watching the checks itself. See `docs/ACCOUNTS.md`.
6. **Vercel only deploys commits it trusts** (Hobby: the owner's). Merges made as Paul deploy; anything else may not. The `ship-a-change` skill must merge as Paul (his GitHub sign-in in his session).
7. **Paul's Claude plan.** Coding sessions, screenshots and test runs use a lot of a plan's allowance. Paul's plan needs room for it (Max, or Pro with patience).
8. **One-time setup Paul can't do alone:** GitHub sign-in for Claude, the Vercel connector, possibly the voice model, Chrome with Claude in Chrome. Luke does this in person or on a call. List it in a setup checklist.
9. **Annie's content rule.** Claude never invents moves, cues or modifications. `new-exercise` asks Annie whenever her words don't cover something, and checks form against ACE/NASM/ACSM/ExRx only to draw it.
10. **Approval in the right place.** Pictures stay "pending" until Annie approves them in the app. New voice clips need a listen. "Merge" without those means a picture clients can't see yet, by design.
11. **Their data.** Every data change starts with a backup (Studio → Download a backup). The project should keep these backups somewhere Paul controls, not only in chat.
12. **The surprise** (over since Dec 21 2026). The project was set up for Paul first; Annie now uses it too.

### Decisions (Luke, Dec 9 2026)

- **Voice model (hole 4):** keep the model files (`supertonic-3`, about 380 MB, the same on any machine) in Paul's project folder, plus a spare copy in his Google Drive. `exercise-voice` copies them into the cloud workspace and builds its Python setup there on first use. The setup itself isn't copied, because it's machine-specific. Built Dec 13 2026: `tools/setup-voice.sh` checks the files against `tools/voice-model.sha256`, installs `tools/voice-requirements.txt`, and runs `render-names.py --selftest`. A render on another machine isn't byte-identical (rounding: the goblet-squat clip came out the same length with samples at most 1 apart of 32768), so the self-test allows 4; a wrong model, style or speed is far outside that.
- **Folder (hole 2):** the zip holds no code, only the project's own material:
  - the instructions
  - the voice model
  - a `backups/` folder
  - a short README

  The code always comes fresh from GitHub in the cloud session, so nothing drifts and Paul's laptop needs no developer tools.
- **Acting in the live app (hole 3):** agreed.
  - **Build "Open in app" links before launch** (§7). Claude puts a workout or a new exercise into a link; opening it shows the builder (or the new-exercise form) filled in, and Annie or Paul taps Send or Save. No passwords, a person confirms. About a day's work.
  - **Reading what's there:** Claude uses Paul's signed-in browser (Claude in Chrome) to open the Studio or download `/api/export`. Nothing is stored.
- **GitHub (hole 5): stay on the free plan for now** (Luke). While the repo is public, "checks must pass" and auto-merge keep working. If it goes private on the free plan, both stop: Claude then waits for the checks itself before merging (slower, same safety). Revisit Pro if that becomes a nuisance. **Built Dec 14 2026:** `tools/merge-when-green.sh <n>` (the `ship-a-change` skill, step 9) is now the only way to merge, public or private.
- **Deploys (hole 6):** after handover every merge goes through Paul's project (his GitHub sign-in), so Vercel deploys it. If Luke makes a change later, he opens the pull request and Paul's project ships it ("ship it"). Prove it during setup with a harmless test change.
- **Claude plan (hole 7): Pro** (Luke built the whole app on Pro). Skills should stay lean: the affected tests locally, GitHub runs the rest.
- **Rehearsal:** in the first week after setup, Paul runs three real requests in his project with Luke watching:
  - "add an exercise"
  - "build Thursday's class"
  - "something looks wrong"

## 4. What goes in the package (built Dec 13 2026: `family/`)

Built as `family/` in the repo: `SETUP.md` (Luke's checklist), `project-instructions.md` (pasted into the project), `REHEARSAL.md`, and `annie-app/` (the folder's README, `backups/`, `voice-model/`). `npm run family:package -- --voice <supertonic-3>` builds the **Annie App** folder and its zip (checks the voice model file by file; adds `MAINTAINING.md` as "Looking after the app.md"). The first draft, kept for the record:

- **Project instructions** (pasted into the project): who Paul and Annie are, how to talk (plain words, restate, one question at a time, show the plan, wait for "yes"), the change pattern from §1, what never happens without a yes, when to call Luke.
- **The repo**, with `CLAUDE.md` (Maintainer mode), `AGENTS.md`, `MAINTAINING.md` (Paul's side), `docs/` and the skills.
- **A glossary of the app's words** ("Send", "Take it down", "Class days", "Needs a change"…), so Claude speaks the way the screens do.
- **A "where things are" sheet:** GitHub repo, Vercel project, live address, Studio pages. Never passwords.
- **Setup checklist** for Luke (accounts, sign-ins, connectors, voice model, a test run with a fake change).
- **Memory:** durable facts live in the repo (`HANDOFF.md`, `docs/`, the log below), not only in Claude's memory, so a new session or a new account starts with everything.

## 5. Already in place that the project builds on

- `CLAUDE.md` → **Maintainer mode**: how to talk to Paul, restate first, smallest change, prove it, "ship it", eight recipes.
- `MAINTAINING.md`: Paul's side.
- `exercise-pictures` skill and the `art:*` tools.
- `tools/render-names.py` and the Voice check page.
- `npm run import-bank`.
- Download a backup and `/api/export`.
- Report a problem.
- `/api/health` (shows the live version).
- CI: `check` plus `e2e` on 6 machines, balanced by run time (about 6 min; about 1 min for notes and skills only). The rule on `main` that checks must pass, and auto-merge.
- Phone and laptop parity check (`e2e/parity.spec.ts`).
- **Open in app links** (§7): `npm run link -- <file.json>`, `#/studio/from-claude/<code>`, Studio → Build → Paste from Claude.
- **Her own templates and favorite moves** (Dec 10 2026): Save as template (the builder, a past workout, or a Schedule entry) and Build → Your templates; the star on a move. Both are on the server and in Download a backup (`templates`, `exercises[].favorite`), so Claude can read them from her backup or her signed-in browser.

## 7. "Open in app" links (built Dec 9 2026)

How Claude gets a workout or a new exercise into the app with no password, and a person always confirms. Code: `shared/claude-link.ts` (the format and its checks), `src/studio/FromClaude.tsx` (the screens), `scripts/link.ts` (`npm run link`).

**Workout:**
1. Annie describes it and Claude suggests moves.
2. She says "build it" and Claude makes a link.
3. She opens it. The Studio shows "From Claude: check this workout", with the builder filled in as a **new draft**:
   - the template, the title, the sets in order with Annie's own moves, the times, the warm-up and stretches (left out of the link: the template's, with her own warm-up and stretches from Settings)
   - the class (or one person) and day she asked for, chosen on Preview & send. This is remembered on the device that opened the link.
   - a move that isn't in her bank shows as **"Not found: “…”"**, and tapping it offers **Pick a move**. It can't be sent until every move is one of hers (the server refuses too).
   - an "or" move (Dec 11 2026): `{ "name": "Bike", "or": { "name": "Run" } }` (id or exact name, like any move). An "or" choice that isn't in her bank is left out and said in the notes, never guessed.
4. Nothing is sent until she taps **Send to …**. She can change anything first. Opening the same link again goes back to the same draft (until it's sent).

**New exercise:** the link opens Exercises with the new-move form filled in (name, aliases, category, muscle groups, equipment, cue, easier/harder, demo link). What the form has no field for (sides, main and other muscles, the label under the name, the spoken name) is listed under the form and saved with it. If she already has a move by that name, the form says so. She taps **Save**. Claude then sees the new move (her signed-in browser or the export), and runs pictures and voice.

**How it works:**
- **The link itself:** the details travel in the link after `#` (`…/#/studio/from-claude/<code>`), compressed. That part of a link never reaches the server. The code is `aw1.<compressed JSON>.<checksum>`. A full 4x2 workout makes a link of about 460 characters.
- **Matching moves:** by Annie's exercise id (from her backup), or by her exact name (case, spaces and dash styles don't matter), or by an alias only one move has. Nothing else: a near miss ("Glute Bridge" when she has "Glute Bridge Hip Taps") is "not found, pick a move", never guessed. Classes and people match by name or id the same way; one that doesn't match is said in the builder, and she picks on Preview & send.
- **Checks:** the app checks the details with the same schemas as everything else (`shared/schema.ts`), and the draft must pass the app's own Workout check. Fields only the app sets (an id, "sent", a video, a picture review) can't be in a link. The checksum only catches a code that was cut off or garbled in copying; it isn't a lock. The safety is what a link can do, and a person confirming.
- **Who can use it:** only a trainer. A client opening it sees "This page isn't available". Signed out, the link opens after signing in.
- **What it can't do:** it can't overwrite, save or send anything, only fill in a new draft or form.
- **Versions:** the code starts with its format version (`aw1`). Every version's reader stays in the app, so links from an older Claude still open (the tests pin a version 1 code). A link from a newer app says "update the app" instead of guessing.
- **The phone catch:** on a phone, a link opens in the phone's default browser (Safari, Chrome or another), not in the Home Screen app, and that browser may not be signed in. So Studio → Build has **Paste from Claude**: copy the code in the chat and paste it there (a whole link works too). On the laptop (where Paul's project runs), the link just works in the signed-in browser.
- **Claude's side:** `npm run link -- <file.json> [--bank <backup.json>]` checks the workout against her bank (the repo's, or her backup's with `--bank`, which also checks classes and people), shows the total time from `compile()`, and prints the link and the code. A move that isn't hers stops it (`--allow-missing` makes the link anyway, for Annie to pick in the app). `design-workout` and `new-exercise` use it.
- **Tests:** `shared/claude-link.test.ts` (bad, old, newer and tampered links; drafts, moves, classes and people), `scripts/link.test.ts`, the server refusing a move not in the bank (`server/api.test.ts`), and `e2e/from-claude.spec.ts` on phone and laptop (link → draft → pick a move → Send; paste code → form → Save; a client is refused; a broken link; a link opened signed out).

## 6. Log: changes that affect this plan

Newest first. One line each: what changed and which section it touches.

- **Dec 31 2026:** Backups are reused (Luke: the Save box came up on every change on Annie's laptop). No download for pictures, voice, wording, screens, printing or timings; Annie's data comes from the newest file in **Annie App → backups**; a fresh one before any change to saved data. Touches `backup`, `design-workout`, `new-exercise`, `sweep` and `family/project-instructions.md` (paste the new version into the project).
- **Dec 26 2026:** Full check before Paul sets up his project: `MAINTAINING.md` (pausing, the picture guide, the welcome video), the glossary, `where-things-are.md`, the launch checklist and `CHANGELOG.md` (its heading said "Not live yet" over changes that were live) brought up to date. `family/project-instructions.md` didn't change.
- **Dec 23 2026:** Invite emails link a Google Doc picture guide (`shared/links.ts`; keep it shared by link, and update its pictures when phones change). The Christmas welcome stays, in Settings → Admin → Welcome video. Touches `app-help`.
- **Dec 23 2026:** A paused workout keeps the screen on (15 min) and keeps its place on the phone; `app-help` answers "should I keep my screen on?" (no Auto-Lock change needed). Touches the skills table (§2) only through `app-help`.
- **Dec 21 2026 (later still):** **Email to clients**: Annie decides when it goes on, Paul gives the yes and turns it on (every guide, `CLAUDE.md`, the glossary and the app's own page). `fix-it`: a report's sound times are the phone's own time. `app-help` and `MAINTAINING.md` use the Welcome tour's AirPlay order, plus the step for when the sound stays on the phone.
- **Dec 21 2026 (later):** Before packaging for Paul: `app-help`, `MAINTAINING.md` and the glossary know about making a move in the builder (**Create a new move**) and a quiet timer (the phone's settings, **Tap to turn the sound back on**, AirPlay sound, older iPhones); `fix-it` reads the **Sound on this device** part of a problem report; `SETUP.md` and `REHEARSAL.md` drop the surprise and mark the backup store done.
- **Dec 21 2026:** **Annie knows** (Luke gave her the app). The surprise rules are lifted in `CLAUDE.md`, `docs/family-context.md`, `family/project-instructions.md` (Paul pastes the new version into the project's settings) and the skills: "Annie's call" is hers, and she may use the project. Still never sign in or test with her address.
- **Dec 18 2026:** Shipping is quicker. GitHub's app tests run on 6 machines, each given files that take about as long (`scripts/ci-shard.mjs`, times in `e2e/durations.json`; about 6 min, was 10 to 30); a change to notes and skills only runs `check` (about 1 min); a merge to `main` runs only `check`. `tools/wait-for-checks.sh <n>` is the one command for step 6 of `ship-a-change`: it waits up to 9 minutes (Claude's command limit) and says passed, failed or "run it again", starts the tests if GitHub didn't, and reruns a machine once when a single test hung. `merge-when-green.sh` uses it.
- **Dec 16 2026:** `change-a-default`: a shared default (the plank ends both the 4x2 and the 3x3) is named in the plan with every workout it changes, and asked about first; the screen tests' pinned times are listed, and the checks that only run on GitHub (laptop- and iPhone-only tests) are waited for before the trial link.
- **Dec 15 2026:** `backup` skill: Claude says "a box will pop up asking to save a file: tap **Save**" before each download (the desktop app's own check; the file stays the one way, no reading the data from the page); a "denied or failed" page load on `/api/export` is the download itself; a same-day backup gets the time in its name instead of replacing one (`MAINTAINING.md` says so too).
- **Dec 15 2026:** Backups are automatic: the app saves one every night (last 30, Settings → Data and status), and the `backup` skill fetches a fresh copy itself through the signed-in built-in browser (Paul taps nothing; it asks once for read-only Downloads access). `sweep` flags a missed night. `family/SETUP.md` §3 (the private store) and §5 (browser sign-in, Downloads).
- **Dec 15 2026:** `npm run art:review` makes its PNG sheets in the cloud workspace too (it uses the installed Chrome when Playwright's browser is missing), so `exercise-pictures` works there without `--no-png`.
- **Dec 15 2026:** Claude's helper commands (`npm run link`, `sweep`, `bank:add`, `art:*`, `design:brief`, `import-bank`) need `vite-node` in `package.json` (vitest 5 stopped bringing it; `scripts/ci-config.test.ts` guards it). Paul's cloud environment must allow `app.annieeatsandexercises.com` so `sweep` and `fix-it` can read `/api/health` (`family/SETUP.md` §3).
- **Dec 15 2026:** Move descriptions (cues) stay one short line, about 60 characters: they print on the station signs, and the picture shows the form. `new-exercise` says so; `npm test` fails a bank cue over 75 characters.
- **Dec 14 2026:** **Refresh** on Today and Schedule; a Friday Circuit join asks for the station once. Words in `docs/glossary.md`; `app-help` answers "a new workout doesn't show up".
- **Dec 14 2026:** **Join live class** (phones follow the class TV). Rules in `docs/timing-rules.md` → Live class; the words in `docs/glossary.md`; `app-help` answers "how do phones follow the TV?". A problem with it goes to Luke (it's the timer).
- **Dec 14 2026:** The Christmas welcome video lives at `public/welcome/` (page `src/ChristmasWelcome.tsx`, `#/welcome`). It was temporary; since Dec 23 2026 it's kept in Settings → Admin → Welcome video.
- **Dec 14 2026:** **Do this workout** (Schedule's sheet, the Sent screen, a past workout): trainers run the timer themselves to take the class. Added to `docs/glossary.md` and the `app-help` skill's quick answers.
- **Dec 14 2026:** Security sweep (`docs/security.md`): a daily cap of 15 wrong sign-in codes per address, 60 sign-in requests per network per 15 minutes, a client's Today limited to today ± 1 day, security headers and a Content-Security-Policy on every answer (`scripts/vercel/headers.mjs`; checked by `e2e/csp.pwa.spec.ts`), trial versions refuse the live database, links only for web addresses, `@vercel/blob` 2.9 and `vitest` 5. For the family project: a client who says "it won't take my code" may be locked out for the day after too many wrong codes (the app says so; it clears itself the next day). Removing the lock early is a data change, so call Luke.
- **Dec 14 2026:** Merging no longer leans on GitHub's rule on `main` or auto-merge: `tools/merge-when-green.sh <n>` waits for the checks and merges only when `check` and every `e2e` job passed on the newest commit (and only that commit). `ship-a-change` step 9 and `CLAUDE.md` use it, so making the repository private on the free plan (hole 5) changes nothing for Paul.
- **Dec 13 2026:** **Build-out step 4 (the package).** `family/` (§4): Luke's setup checklist, the project instructions, the rehearsal, and the Annie App folder's contents; `npm run family:package` builds the folder and zip (voice model checked against `tools/voice-model.sha256`, a damaged file refused). Rehearsed here on demo data: the package with the voice unzipped as Paul's folder → `tools/setup-voice.sh` from it says "Same voice"; a move made in the app → backup → `npm run sweep` lists it → `npm run bank:add` finds it; her saved template → `design:brief --from` → `npm run link` (38:30) → opened cold in a new tab as a trainer: a draft at 38:30 with both crews and Thursday on Preview & send, nothing sent. `docs/where-things-are.md` ends with a setup-check line, the first change Paul's project ships (proves his merges deploy). The build-out is done; what's left is Luke's setup with Paul and the rehearsal.
- **Dec 13 2026:** **Build-out step 3 (workouts, checks, fixes, defaults).** Skills `design-workout`, `sweep`, `fix-it`, `change-a-default` (§2); every row of `CLAUDE.md`'s skill table now has a skill. New: `npm run design:brief -- <backup.json>` (what a suggestion starts from; `--from "<her template>"` writes her template as a link file whose draft matches her own copy, `draftFrom`, move for move and second for second) and `npm run sweep -- <backup.json>` (everything missing or waiting, each with the skill that fixes it). Lesson kept in `change-a-default`: the live app saves its Settings in full, so the warm-up, stretches, Blank's work/rest and the countdown are changed in Settings, not in code. Next: step 4 (the package and a rehearsal).
- **Dec 13 2026:** **Build-out step 2 (new moves and their voice).** Skills `new-exercise` and `exercise-voice` (§2); `exercise-pictures` now copies app moves in first. New: `npm run bank:add -- <backup.json>` copies a move Annie made in the app into `shared/bank-imported.json` with the app's id (her words exactly; not her star, video, picture review or "Show this picture"), so its picture and clip attach to it. Such moves are marked by the app's own `custom: true`, keep the app's source line and **carry no flag** (they're her words; this replaces the Dec 9 note for app moves, `shared/bank.test.ts`), and a spreadsheet re-import keeps them. `tools/setup-voice.sh` sets up the voice in any workspace from the **Annie App → voice-model → supertonic-3** folder and proves it's her voice (hole 4). Next: step 3 (`design-workout`, `sweep`, `fix-it`, `change-a-default`), step 4 (the package and a rehearsal).
- **Dec 13 2026:** **Build-out step 1 (foundations)** (Luke: "Same project on dad's account"; Annie joins it after the reveal). Skills `ship-a-change`, `backup`, `app-help` (§2). `CLAUDE.md` → Maintainer mode is now the front door: read `docs/family-context.md`, `HANDOFF.md` and `docs/glossary.md` first, then a request → skill table (recipes stay as the fallback until steps 2–3). New docs: `docs/family-context.md` (who's who, the classes, the surprise), `docs/glossary.md` (the app's words), `docs/where-things-are.md` (addresses and the **Annie App** folder: `README.md`, `backups/`, `voice-model/`). Tools for the cloud workspace: `npm run e2e:cloud` (phone and laptop in its Chrome) and `npm run shots` (phone and laptop screenshots). `MAINTAINING.md` now starts from the Claude app's **Annie App** project. Next: step 2 (`new-exercise`, `exercise-voice`), step 3 (`design-workout`, `sweep`, `fix-it`, `change-a-default`), step 4 (the package and a rehearsal).
- **Dec 13 2026:** Clients can be edited (name, email), put in classes and removed from the Clients page (tap a person). "Remove someone" or "fix a client's email" is now something Annie or Paul does in the app, not a code change; removing can't be undone (invite them again).
- **Dec 11 2026:** **Voice check** is a Studio page in every build (Settings → Admin → Voice check), so Paul or Annie can listen to new clips on a preview link, with "Start …" and "Or …" shown apart. The picker can join two picked moves into an "or" move (tap **or** between them).
- **Dec 11 2026:** **"Or" choices** on any move (move sheet → Add an “or” choice): "Bike or Run" shows both pictures in the timer and says "Start bike. Or run." `design-workout` can suggest them, and links write them as `"or": { "name": … }` (§7). Every new exercise needs an "Or <name>." clip as well as its "Start <name>." clip (`tools/render-names.py` renders both; `new-exercise` and voice recipe 8 cover it).
- **Dec 11 2026:** Pictures can show equipment that leaves the hands (a slammed med ball), a stationary bike, a jump rope and a bench's leg-extension attachment (`docs/art-style.md` §6). Next: an "or" choice on any move in the builder ("Bike or Run"): the timer shows both pictures and says "Start bike. Or run." (Luke, Dec 11 2026).
- **Dec 11 2026:** The Friday Circuit now has an example (the 13 stations of Dec 11), so `design-workout` can offer it like the 4x2 and 3x3 examples. Eleven moves were added from those cards with best-guess cues, flagged "Friday card: Claude's best guess, Annie to check": `new-exercise` should treat such a flag as a question for Annie, not a fact. New equipment names (TRX, Med Ball, Bike, Battle Rope, Jump Rope) and new picture gear (med ball, TRX strap, battle rope; `docs/art-style.md` §6) for the `exercise-pictures` skill.
- **Dec 11 2026:** Friday Circuits open with the warm-up by default (Paul); `design-workout` should expect it and total a Friday at 57:10. A one-time **Start fresh** tool exists in Settings → Admin → Data and status until the reveal; it is not part of Paul's toolkit and comes out in launch week.
- **Dec 10 2026:** New setting **Class workouts** (Clients → Classes): **Everyone sees every class** by default, or **Only their own class**. A "who sees what" question from Annie or a client now starts there (open decision #19). Also: trainers are listed on Clients and can be put in a class; any trainer can rename any trainer (Settings → Admin → Trainers).
- **Dec 10 2026:** Builder second pass built: favorite moves (a star, kept with the move: `exercises[].favorite`), Recent in the picker (worked out from her workouts, never stored), **Save as template** (from the builder, a past workout or a Schedule entry; Build → Your templates; trainer-only `/api/templates`; in backups as `templates`). Duplicate set was built and then dropped (Luke's iPhone test: her formats have a fixed number of sets). American English everywhere (AGENTS.md → Conventions, `shared/spelling.test.ts`): skills and their words should say "favorite", "color", "center". `design-workout` can start from her own templates and lean on her favorites, read from a backup (§2, §5). The "Open in app" link format is unchanged: a link still describes the whole workout, never "start from template X" (§7).
- **Dec 10 2026:** Tests run on Denver time (`playwright.config.ts` → TZ; `e2e/clock.spec.ts`), so `ship-a-change` won't hit a 5 pm midnight-UTC failure. Builder second pass (recent and favorite moves, Save as my template, duplicate a set) comes before the skills, so `design-workout` can start from her templates.
- **Dec 9 2026:** Moves added outside Annie's spreadsheet are allowed by the bank check when their `source` says where they came from and they carry a flag (`shared/bank.test.ts`); spreadsheet moves still must match it exactly. `new-exercise` and `import-bank` should keep setting both (§2). A move still to pick from a link opens its set and has a button in the note (§7).

- **Dec 9 2026:** "Open in app" links built (§7): `npm run link`, `#/studio/from-claude/<code>`, Paste from Claude on Build. A link opens in the phone's default browser, not only Safari (§7 corrected). `design-workout` and `new-exercise` use `npm run link` (§2); listed in §5.

- **Dec 9 2026:** Auto-merge plus a rule on `main` requiring `check` and `e2e` (§2 `ship-a-change`, §3.5). CI split across 4 machines in Playwright's container, about 6 min (§5). Local tests before a commit are now only the affected specs plus parity.
- **Dec 9 2026:** Phone and laptop must ship together; `e2e/parity.spec.ts` checks every main screen (`ship-a-change` must screenshot both).
- **Dec 9 2026:** Multiple classes (6 am, 7 am): `design-workout` asks which class; invites pick a class; Schedule filters by class (§1, §2).
- **Dec 9 2026:** "Clients and upcoming workouts" defaults to This week; clients see their last 2 class workouts.
- **Dec 9 2026:** Decisions (Luke): GitHub free for now, Paul on Claude Pro, everything else as recommended; "Open in app" links designed (§7), to build before launch.
- **Dec 9 2026:** Hole 1 settled: Paul's project runs like this build (Claude app, cloud workspace, GitHub and Vercel connectors, desktop link to his laptop).
- **Dec 9 2026:** Plan started (Luke).
