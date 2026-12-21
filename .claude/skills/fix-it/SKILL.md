---
name: fix-it
description: Find and fix a problem in Annie's Workout App when Paul, Annie or a client says something is wrong ("the timer skipped a move", "a client can't see Thursday's workout", "the app is down", or a pasted "Problem report"). Logs and the live health check first, then reproduce it with a failing test, the smallest fix, phone and laptop proof, and ship it. Covers rolling back when people are affected right now, and when to call Luke.
---

# Fix it

A problem goes: **is it happening right now?** → **what exactly happened** → **see it fail here** → **the smallest fix** → **prove it** → `ship-a-change`. Always in that order. Never "try something" on the live app.

If you're with Paul (or Annie), follow "Maintainer mode" in `CLAUDE.md`: plain words, restate first, one question at a time, no logs or code pasted at them.

## Never

- Never change or delete stored data to make a symptom go away (workouts, clients, settings). A data change is a Luke call (below) and always needs a backup first (`backup`). Fix the code so it reads old data safely instead.
- Never sign in as anyone, never ask for a password or code, never send an invite or email to test.
- Never deploy from the command line or push to `main`. The fix ships through `ship-a-change` like everything else.

## 1. Is it happening right now? (one minute)

- `/api/health` on `https://app.annieeatsandexercises.com` (add `?v=<anything>`): `"ok": true` and a `version`.
- **People can't use the app right now** (it's down, class is starting, the timer won't run): give Paul the rollback first, then fix properly:
  > On vercel.com: the **annie-workout-app** project → **Deployments** → the last one that worked (before the newest) → **⋯** → **Instant Rollback**. It takes a few seconds.
  Tell him: after a rollback, Vercel stops making new changes live by itself until a newer deployment is promoted the same way. The fix's own deployment gets promoted when it ships (`ship-a-change` step 10).
- If a rollback didn't help, or the store is the problem (`"ok": false`, "Store not reachable"): **call Luke**.

## 2. What exactly happened

Restate it: *"So on Thursday, the 6:15 Crew's timer jumped from Squats to the stretches on the TV. Is that right?"* Then gather, one question at a time, only what's missing:
- **The "Problem report" text** if anyone saved one (Studio footer → **Report a problem**, or a client's Settings → **Report a problem**: it has the time, screen, app version, device and their note). Ask Paul to paste it.
- Which screen, which workout, which device (iPhone, laptop, the TV), roughly when.
- **No sound?** The report has **Sound on this device**: the audio's state then, the iPhone audio mode (**not available** means an iPhone before iOS 17, whose silent switch mutes the voice; **doesn't apply** means it isn't an iPhone or iPad), and the last 30 sound events (started, `audio suspended`/`interrupted` = the phone put it to sleep, woken on a tap, back from the background, didn't start, the voice didn't load). Its times are the phone's own (the `now` line names the time zone, usually Mountain time); the report's `Time:` line is on the same clock. (Reports from before Dec 21 2026 are in UTC; so are the server's own `[problem-report]` log times: 7 hours ahead of Mountain time in winter, 6 in summer.) Read it before anything else: most quiet timers are the phone's settings (`app-help` → "No sound from the timer"; the rules: `docs/timing-rules.md` → "The sound looks after itself").
- **The logs** around that time: with the Vercel connector, `get_runtime_errors` and `get_runtime_logs` for the `annie-workout-app` project (team "Annie Exercises"), narrowed to the minutes around the report. Problem reports appear there as `[problem-report]`, next to any `[api]` error from the same moment. Without the connector, ask Paul for a screenshot of the project's **Logs** page at that time.
- The data involved, if needed: a backup (`backup` skill). Read it, never paste it.

## 3. See it fail here

Reproduce it before changing anything:
- `npm run dev` with the demo people, or a unit test with the same data shape (copy only the shape from the backup, with fictional names and nothing personal).
- Best: a **failing test** first, a unit test (`*.test.ts` next to the code) or an e2e spec (`e2e/<area>.spec.ts`, phone and laptop), that fails for the reason in the report.
- If you can't reproduce it, say so plainly, list what you checked, and ask for the one detail that would tell (the device, the exact workout). Don't ship a guess.

## 4. Fix, small

- The smallest change that makes the failing test pass. No tidying nearby.
- Timing, voice or sending: re-read `docs/timing-rules.md` and run `npm test` first. Only `compile()` (`shared/compile.ts`) turns a workout into steps, so fix it there, not in one screen.
- A workout already sent keeps its snapshot (by design): a fix changes what's sent **from now on**. If a sent workout itself is wrong, the trainer sends a corrected one (Schedule → the workout → its actions). Say so.
- Phone and laptop together (AGENTS.md → "Phone and laptop stay in step").

## 5. Prove it and ship

`ship-a-change` from step 2: `npm run check`, the e2e spec for the area plus `e2e/parity.spec.ts`, phone and laptop pictures of the fixed screen, then the trial link with exactly what to tap to see it fixed. The commit says what changed for them: `Timer: the TV no longer skips the last move of a set`. Ship after "ship it". Then a one-line report, and tell whoever reported it (Paul passes it on).

## Call Luke (don't fix it yourself)

- Any sign that one client can see another client's workouts or details.
- Sign-in, invite or email problems (codes not arriving, someone locked out).
- The voice (anything in `public/timer/*.js` or `reference/`), or a data migration.
- An outage that a rollback didn't fix, or a store error.
- Anything in `docs/open-decisions.md` outside the "Pending Paul" table.

Tell Paul in plain words what you found and what you've already checked, so Luke starts from there.
