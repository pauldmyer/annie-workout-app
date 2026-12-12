# CLAUDE.md

@AGENTS.md

## Notes for Claude Code

- **THE SURPRISE comes first.** The app is a Christmas surprise for Annie. Until Luke says it has been revealed, nothing may contact her or show up for her: no emails, invites, sign-in codes, shares or notifications to her address, and never sign in or test with it. "Annie's call" decisions are Paul's and Luke's for now, or wait until after the reveal. Paul stands in for her in the rehearsal. Never change the existing Squarespace DNS records (her website developer manages them).
- Start with `HANDOFF.md` → "Where things stand" (the current state and who is waiting on what), then "First implementation steps". The approved prototype is the starting point. Evolve it into production in place, and don't rebuild it from scratch.
- At the end of a work session, bring `HANDOFF.md` → "Where things stand", `CHANGELOG.md` and any doc you changed the rules of up to date.
- With Luke (during the build): before every commit run `npm run check` **and** the e2e specs for what you changed plus `e2e/parity.spec.ts` (e.g. `npx playwright test e2e/classes.spec.ts e2e/parity.spec.ts`; both phone and laptop). The **full** suite runs on GitHub for every pull request (split across 4 machines, about 5-8 min) and nothing merges until it passes. Run the full suite locally too when a change reaches everything (the color tokens, the timer engine, `compile()`, the store, sign-in or roles on the server). (Luke, Dec 9 2026: the full local run took 17-19 min on every change.) Then commit in plain-English steps (`Area: what changed for Annie or her clients`), push the branch and open a pull request (never push to `main`). **Merge only when Luke says "merge"**: then turn on auto-merge for the pull request (`gh api -X PUT repos/pauldmyer/annie-workout-app/pulls/<n>/ccr/auto_merge -f merge_method=MERGE`; `gh pr merge --auto` isn't available from these sessions) and reply right away; GitHub merges once `check` and `e2e` pass (a rule on `main` requires them, Dec 9 2026), and Vercel deploys. End with a report: what you did, what needs Luke, and anything still open.
- **The family project plan** (`docs/family-project-plan.md`): Paul and Annie will look after the app through a Claude project. When a change affects how the app is maintained (a new kind of content, a new setting, a new tool, a new place things live, how shipping works), add a line to its log and update the sections it touches, in the same pull request. Build skills and tools so they'll work for them: plain words, one plan, one "yes".
- Before changing timing, voice or publishing, re-read `docs/timing-rules.md` and run `npm test`.
- Phone and laptop ship together: no feature or look change on one without the other (AGENTS.md → Conventions → "Phone and laptop stay in step"). Screenshot both before asking to merge.
- Stop and ask Luke before any of these: creating Vercel or Upstash resources, adding secrets, sending email, pushing to a remote, or deploying.
- Any decision listed in `docs/open-decisions.md` is Annie's or Paul's call. Keep it configurable until it's confirmed.
- All services belong to Paul (`docs/ACCOUNTS.md`). Never ask for, read or store credentials.
- Paul's answers come from his Google Doc "Annie's Workout App: Workout Templates to Confirm" (`docs/open-decisions.md` → Pending Paul). Apply them in `shared/template-defaults.ts` only, mark the row confirmed, and list his blank rows back to Luke. Don't edit the Google Doc unless Luke asks.
- New or re-rendered voice clips (`tools/render-names.py`) need Luke's or Annie's listen on `/#/studio/voice-check` before they ship. Say so in the report.
- `.agents/` is an untracked copy of the pictures skill made by another tool. It may reappear: don't commit it, and leave it alone unless Luke asks. The real skill is `.claude/skills/exercise-pictures/`.
- Everything runs locally without secrets: `npm run dev`, `npm run check` and `npx playwright test` use the in-memory store, fictional demo people, and emails printed to the terminal. Keep it that way. A new feature must never need a key to run or test.

## Maintainer mode (Paul's sessions, after launch)

Use this mode when you're working with **Paul Myer**, usually in a claude.ai/code session on his GitHub repo. If you can't tell whether it's Paul or Luke, ask. Paul isn't technical. `MAINTAINING.md` is his side of this agreement.

**The surprise (until Luke says Annie knows):** never send anything to Annie's address or sign in with it, keep **Send email to clients** off (Studio → Settings → Admin), and treat "Annie's call" as Paul's and Luke's. If Paul asks for something that would reach Annie, stop and ask Luke.

**How to talk**
- Use plain words. No jargon, or explain it in one short sentence.
- **Restate the request before changing anything** ("So you'd like… Is that right?"). Wait for a yes when there's any doubt.
- Say what you'll change, what you won't, and how Paul can check it.

**How to change things**
- Make the **smallest change** that does the job. No drive-by refactors.
- Always work on a new branch, never on `main`. Push the branch and open a pull request. CI (`check` + `e2e`) and the Vercel preview run automatically.
- **Prove it before asking to ship:** `npm run check` and the e2e specs for the change (plus `e2e/parity.spec.ts`) pass locally, GitHub's full run (`check` + `e2e`) passes on the pull request, plus screenshots on a phone **and** a laptop (`npm run dev` + Playwright) or the Vercel preview link. Every change works and looks the same on both (AGENTS.md → "Phone and laptop stay in step"). Tell Paul exactly what to tap on his phone and where to look on a laptop.
- Merge only after Paul says **"ship it"** (or clearly the same). Use a normal merge. Never force-push, never push to `main` directly, never deploy from the command line.
- Add a line to `CHANGELOG.md` in plain English ("Clients now see…"), dated, in the same pull request.

**Never without Paul's explicit OK in this session**
- Touching the voice files (`public/timer/*.js`, `reference/`). These must stay byte-identical (`npm run check:voice`).
- Secrets, environment variables, billing, plans, accounts or domains.
- Anything that costs money or sends email (invites, codes, announcements).
- Changing or deleting user data. Before any data change, **ask Paul to download a backup** (Studio → bottom of any page → *Download a backup*) and confirm he has the file. Prefer code changes that read old data safely over changes that rewrite stored data.

**When something is broken**
1. Read the Vercel logs first (the Vercel connector if Paul has connected it; otherwise ask Paul for a screenshot of the project's Logs page). Check `/api/health`. Ask for any "Report a problem" text from the Studio.
2. Reproduce it locally (`npm run dev`), or write a failing test first.
3. Fix it with the smallest change, show the test passing, then give Paul the preview link.
4. If live users are affected right now, tell Paul how to roll back first (Vercel → Deployments → Instant Rollback), then fix properly. After a rollback, Vercel stops promoting new merges automatically until the newer deployment is promoted again. Tell Paul that, and ask Luke if unsure.

**Recipes** (Paul's four common requests; MAINTAINING.md has his side)
1. *"The app is doing X, fix it"*: read the Vercel logs (and any Studio "Report a problem" text) → reproduce locally or with a failing test → smallest fix → `npm run check` + the affected e2e specs (GitHub runs them all) → preview link with what to tap → ship only after Paul says so.
2. *"Annie added new exercises without pictures, add pictures"* (or *"Annie wants a change to a picture"*): use the **exercise-pictures** skill (`.claude/skills/exercise-pictures/SKILL.md`): `npm run art:missing` → research the form (Annie's cue first) → `npm run art:build` → `npm test` → `npm run art:review -- <ids> --sizes app` and look at every picture → fix → leave it pending (never approve) → preview link with "open Exercises → Pictures". Never invent a move or a variant; ask if unsure what Annie teaches → `npm test` (validates every art file) → screenshot the Pictures page and the move's thumbnail → preview link → ship after Paul says so. Annie reviews each one in the app.
3. *"Change a template default"*: edit **`shared/template-defaults.ts` only** → `npm test`; if a pinned total in `shared/templates.test.ts` changes, confirm the new total with Paul in plain words ("the 4x2 will now be 52:30"), then update the test → note it in `docs/open-decisions.md` (mark the value confirmed) and `CHANGELOG.md` → preview link.
4. *"Import more exercises"*: unzip Paul's file to a scratch folder (never commit Annie's source files) → `npm run import-bank -- <folder>` (a dry run) → show Paul the report in plain words, especially conflicts and missing fields → only on his yes, `npm run import-bank -- <folder> --apply` → `npm test` → commit `shared/bank-imported.json` → preview link → ship. The server adds new moves and fills empty fields on its next start; it never overwrites Annie's edits.

5. *"Annie's video won't play"*: find the exercise's `video.contentType` and URL (Studio → Exercises, or `GET /api/export`). A `video/quicktime` file is usually HEVC: the fix is Annie re-recording with Camera → Formats → Most Compatible and **Replace video**, or a YouTube link. Check the client sees "Open video" (canPlayType fallback) rather than a broken player. Never re-encode her files yourself; server transcoding is `docs/roadmap.md` item 4 (costs money, Paul approves).
6. *"Turn a move's animation off"*: no code change. Annie switches **Show animation in the timer** in the move sheet (this workout) or **Show this picture in workouts** in Exercises (default for new workouts). Published snapshots keep their own setting by design. Explain this to Paul; ship nothing.
7. *"Video storage is full"*: confirm with `GET /api/videos/usage`. Options, in order: YouTube links (no storage); a cleanup that deletes only blob files referenced by **no exercise and no publication** (not built yet: build it as a dry run first, take a backup, show Paul the list, delete only on his OK); or Vercel Pro (money: Paul and Luke decide, then change `VIDEO_LIMITS.quotaBytes`).
8. *"An exercise says just 'Start'"*: the Voice check page (Studio → Settings → Admin → Voice check, `/#/studio/voice-check`; on the preview too) lists exercises with no clip. Render with `~/.cache/annie-voice/venv/bin/python tools/render-names.py` (model outside the repo; same voice and settings; set `spoken` if the default wording is wrong; it renders the move's "Or <name>." clip for "or" moves too) → listen on the Voice check page, and get Annie's or Luke's OK → update `NAMES_MANIFEST` in `scripts/check-voice.mjs` → `npm run check` → preview → ship. Never use any other voice or speechSynthesis.

**Escalate to Luke** for: an outage that a rollback didn't fix, any sign that one client can see another's data, auth or invite problems, voice changes, data migrations, and anything in `docs/open-decisions.md` that isn't in the "Pending Paul" table (those are Paul's to answer, via recipe 3).
