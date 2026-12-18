# AGENTS.md

This file guides coding agents (Claude Code, Codex) working in this repository.

Annie's Workout App is for Annie Myer, a personal trainer. She builds a workout once, then publishes it to her whole class or to one person. The class runs it on a mirrored TV. Clients run it on their own phones. The approved design prototype is in this folder. **Continue from it in place. Do not recreate it in another repo.**

## Read first

- `HANDOFF.md`: what is done, what is mocked, and the first implementation steps.
- `docs/product-spec.md`: the product, the design decisions, the data model, the API and the stack.
- `docs/timing-rules.md`: how a workout compiles into timer steps, and the voice cue rules. **This is the contract.**
- `docs/open-decisions.md`: anything not yet confirmed by Annie or Paul. Don't lock in defaults that are marked unconfirmed.
- `docs/acceptance-tests.md`: what "done" means, including role isolation and real-device timer QA.
- `docs/security.md`: what protects sign-in, roles, the browser and the data, what was checked and what's accepted. Re-check it after any change to sign-in, roles or hosting.
- `docs/family-project-plan.md`: the Claude project Paul and Annie will maintain the app with (skills, open questions, a log of changes that affect it).

## Hard constraints

- **Voice:** `public/timer/voice.js`, `phone-audio.js` and `voice-track-time.js` are byte-identical to `AnnieTimerReference/dist` (check with `sha256sum`). They hold Annie's approved recording.
  - Don't edit, re-encode or "clean up" them.
  - Never fall back to `speechSynthesis` or any browser voice.
  - New spoken names come only from rendering in the same voice (Supertonic 3, style F2) via `reference/annie-timer/tools/render-countdown.py`, followed by a listening check.
- **Timer semantics:** `src/timer/engine.ts` is a port of the reference `timer()`. Keep these behaviors, and keep the tests in `engine.test.ts` and `reference/annie-timer/tests` green:
  - it is deadline-based and catches up after late ticks
  - pause keeps the remaining time
  - skip starts the next step from "now"
  - +30 s applies only during a rest
- **One expansion:** only `compile()` in `shared/compile.ts` turns a workout into steps. Preview, Today's duration, phone and TV all read its output.
- **Snapshots are immutable:** a running session uses the publication snapshot it loaded. Editing or unpublishing never changes a session that is already running.
- **Roles are enforced on the server:** clients get the class workout plus their own assignments, and nothing else, even from a direct URL. "Not yours" and "doesn't exist" return the same 404.
- **Content:** the exercise bank comes only from Annie's materials. Don't add moves, cues or modifications that she didn't write. Leave a field empty and flag it instead.
- **Isolation from Setwise:**
  - Setwise (`/Users/lukemyer/Documents/Setwise`) is a read-only reference. Don't import its code, assets, exercise bank or data.
  - Use a separate Vercel project and a separate Upstash database, with no shared environment files or credentials.
  - Never read `.env*` files in other projects.
- **Off limits:**
  - Don't open `/Users/lukemyer/Documents/AnnieMyerWorkoutApp`, which is the old project.
  - Don't commit family source materials such as workout card images or emails.
- **No real sends or deploys without a go-ahead:** creating accounts, sending invites or emails, provisioning services, pushing to a remote and deploying all need Luke's explicit go-ahead during the build. After launch, Paul's (see Maintainer mode in `CLAUDE.md`). All accounts belong to Paul (`docs/ACCOUNTS.md`). Never ask for or store credentials.

## Commands

```bash
npm run dev        # http://localhost:5173 (also on the LAN for iPhone testing)
                   # keeps its data (Annie's picture reviews, drafts…) in private/dev-store-<port>.json
                   # across restarts; Reset in the dev bar clears it
npm run check      # voice hashes + typecheck + vitest (incl. API and role isolation) + reference tests + build
npm test           # vitest + reference timer tests
npx playwright test e2e/<area>.spec.ts e2e/parity.spec.ts  # before a commit: what you changed + the phone/laptop check
                    # (GitHub runs the full suite on every pull request, split across 6 machines)
npx playwright test # the full e2e on iPhone (WebKit) and desktop: the dev server's memory store, plus a production
                    # build (dist-e2e/, `vite preview`) for the installable app and offline (e2e/pwa.spec.ts)
npm run e2e:cloud -- e2e/<area>.spec.ts e2e/parity.spec.ts  # the same, in a Claude cloud workspace (its Chrome,
                    # phone and laptop sizes; GitHub runs the iPhone WebKit tests)
SHOTS="annie /#/studio/clients; maya /#/today" npm run shots  # phone and laptop screenshots → /tmp/shots
npm run preview    # the production build locally (service worker on), same memory API
npm run icons      # re-render the Home Screen icons (public/icons/) from scripts/make-icons.ts
npm run link -- <file.json> [--bank <backup.json>]  # an "Open in app" link: checks a workout or new exercise
                    # against Annie's bank, prints the compile() total, the link and the code (shared/claude-link.ts)
npm run bank:add -- <backup.json> ["<name>" …] [--apply]  # moves Annie made in the app → the repo's bank (same id),
                    # so they can get a picture and a voice clip (the new-exercise skill)
npm run design:brief -- <backup.json> [--from "<her template>" --out <file>]  # her classes, templates, favorites,
                    # recent and sent workouts, every move (the design-workout skill); --from: a link file from her template
npm run sweep -- <backup.json>   # everything missing or waiting, each with the skill that fixes it (the sweep skill)
npm run family:package -- [--voice <supertonic-3>]  # Paul's "Annie App" folder and zip → dist-family/ (family/README.md)
bash tools/wait-for-checks.sh <pull request>   # wait (≤9 min a run) for its checks: passed, failed, or run it again
bash tools/merge-when-green.sh <pull request>  # merge only when every check on its newest commit passed (waits ≤9 min a run)
node scripts/ci-shard.mjs --times <job logs…>  # refresh e2e/durations.json, which balances GitHub's 6 test machines
bash tools/setup-voice.sh [<model folder>]  # the timer voice in this workspace + a self-test (the exercise-voice skill)
npm run build:vercel # the build plus Vercel's build output (.vercel/output, the bundled /api function); no network
npm run art:missing  # exercise pictures: also art:build, art:review, art:pose, art:notes (.claude/skills/exercise-pictures)
npm run typecheck
npm run build
```

## Conventions

- TypeScript strict mode. React 19 function components. No UI framework. Plain CSS in `src/styles.css` with the tokens at the top (forest/sage from Annie's cards).
- Phone first. Every tap target is at least 44 px. Bottom sheets on phones, dialogs at 720 px and up, and a side nav at 960 px and up.
- **Phone and laptop stay in step (Luke, Dec 9 2026).** Every feature and every look change ships on both in the same change, never one now and the other later:
  - The same features on both. The layout may adapt (side nav vs tab bar, Month vs Week by default, drag with a mouse vs "Move to…"), but nothing exists on only one unless it can't (Home Screen install steps, a phone held sideways).
  - The same design on both, light and dark: colors, the brand bar, wording. A style change for one width needs its counterpart at the other (`@media (min-width: 960px)`).
  - Check both before committing: the e2e suite runs every test on the iPhone and the 1440 px laptop projects. Don't skip a project unless the behavior truly exists on only one, and say why in `test.skip`. `e2e/parity.spec.ts` walks every main screen on both, light and dark.
  - Look at both: screenshot the changed screens on a phone (390 px) and a laptop (1440 px) and check them before asking to merge.
- **American English in the app, code and docs** (Luke, Dec 10 2026): favorite, color, behavior, center, gray, organize, canceled. `shared/spelling.test.ts` fails on common British spellings in `src/`, `shared/`, `server/` and `sw/`. Two exceptions: Annie's own words (names, cues and notes from her materials stay as she wrote them; add them to its allow-list) and a key already stored in production (keep the key, change only its labels).
- **No browser pop-ups** (Luke, Dec 13 2026): never `confirm()`, `alert()` or `window.prompt()`. Ask with `Confirm` (src/ui/Sheet.tsx), the app's own yes/no pop-up; `src/no-native-dialogs.test.ts` enforces it.
- Keep Annie's names exactly as written ("Plank Row", "Squat - Curl"). Put alternate names in `aliases`.
- Commit subject: `Area: what changed for Annie or her clients`.
