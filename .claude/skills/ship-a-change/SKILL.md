---
name: ship-a-change
description: The one way any change to Annie's Workout App is tested, shown to Paul (or Annie) on a trial link, and made live. Use whenever a change is ready to try, when Paul or Annie says "ship it", "do it", "go ahead" or "yes" to a plan, or "undo that". Every other family skill ends here. Covers the branch, the checks, phone and laptop screenshots, the trial link, waiting for "ship it", merging, checking the live app, and undoing.
---

# Ship a change

Paul and Annie aren't technical. They see three things from you: **a short plan** (before), **a trial link with phone and laptop pictures** (to check), and **one line when it's live** (after). Everything else happens quietly. Never paste logs, diffs or code at them.

The repo is `pauldmyer/annie-workout-app`. The live app is `https://app.annieeatsandexercises.com`. Read `CLAUDE.md` → Maintainer mode first if you haven't this session.

## 0. Before you start

- You have a plan that Paul (or Annie, after the reveal) said yes to. If not, stop and get one: what will change, what won't, and how they'll check it.
- **The surprise:** until Luke says Annie knows, nothing may reach her (`CLAUDE.md`).
- Start from a fresh copy of `main`, on a new branch named for the change:
  ```bash
  git fetch origin main && git checkout -b <short-name> FETCH_HEAD
  ```
- **Commit as Paul.** Once the repo is private, Vercel only builds trial versions of commits by the account owner (`docs/ACCOUNTS.md`, rule 2). Set it once per session from his GitHub sign-in:
  ```bash
  git config user.name "$(gh api user --jq '.name // .login')"
  git config user.email "$(gh api user --jq '"\(.id)+\(.login)@users.noreply.github.com"')"
  ```

## 1. Make the change

The calling skill says how (pictures, voice, a template default, a fix…). Make the **smallest change** that does the job. No tidying elsewhere.

## 2. Prove it here

Run all three:

```bash
npm run check                                         # voice hashes, types, unit tests, build
npm run e2e:cloud -- e2e/<area>.spec.ts e2e/parity.spec.ts   # the tests for what changed, phone and laptop
```

- Pick the specs that cover the change (`ls e2e`). `parity.spec.ts` always runs: it checks every main screen on phone and laptop, light and dark.
- `npm run e2e:cloud` runs on an Android-size phone and a 1440 px laptop in this workspace's Chrome; GitHub runs the real iPhone tests afterwards. **Known to fail here only:** `builder.spec.ts:92`, `schedule.spec.ts:40` and `:102` on phone-chrome. Anything else that fails is real: fix it.
- Run the **whole** suite (`npm run e2e:cloud`, about 20 minutes) only when the change reaches everything: the color tokens, the timer engine, `compile()`, the store, sign-in or roles. Otherwise GitHub runs the rest. (Paul's Claude plan is Pro: keep runs lean.)
- A change to timing, voice or sending: re-read `docs/timing-rules.md` and run `npm test` first.

## 3. Look at it, on a phone and a laptop

Every change must work and look the same on both (`AGENTS.md` → "Phone and laptop stay in step").

```bash
SHOTS="annie /#/studio/clients; maya /#/today" npm run shots   # → /tmp/shots/<n>-<who>-<screen>-<phone|laptop>.png
```

- `annie` is the trainer, `maya` and `jordan` are made-up clients. The path is the screen (`/#/studio`, `/#/studio/schedule`, `/#/studio/exercises`, `/#/studio/clients`, `/#/studio/settings`, `/#/today`).
- A screen that needs taps first (a sheet, a pop-up, the timer): write a throwaway `e2e/zz-<name>.tmp.spec.ts` that signs in with `signInAs` from `e2e/helpers.ts`, taps through and calls `page.screenshot({ path: '/tmp/shots/…' })`. Run it with `npm run e2e:cloud -- e2e/zz-<name>.tmp.spec.ts`, then delete it. (`*.tmp.spec.ts` is never committed.)
- **Read every picture yourself** before showing anyone. Cut-off words, overlaps, something only on one size: fix it first.

## 4. Commit, plainly

- Commit in plain-English steps: `Area: what changed for Annie or her clients` (`Exercises: …`, `Timer: …`, `Pictures: …`).
- In the same change:
  - a dated line at the top of `CHANGELOG.md` in plain English ("Clients now see…")
  - `HANDOFF.md` → "Where things stand": a line for this change
  - `docs/family-project-plan.md` → Log, if it changes how the app is looked after (a new kind of content, a new setting, a new tool, a new place things live)
- Never commit backups, Annie's own files (photos, emails, her spreadsheet) or `.agents/`.

## 5. Open the pull request

```bash
git push -u origin HEAD                      # the branch only; never main
gh api repos/pauldmyer/annie-workout-app/pulls -f title="<plain title>" -f head=<branch> -f base=main -F body=@/tmp/pr.md --jq .number
```

The body says, in plain words: what changes for Annie or her clients, how it was checked, and what needs a person.

## 6. Wait for the checks (about 6 minutes; about 1 minute when only notes or skills changed)

```bash
bash tools/wait-for-checks.sh <n>
```

- One command, no checking by hand. It waits up to 9 minutes and ends with one of:
  - **"All checks passed"**: go on to step 7.
  - **"Still running … run this same command again"**: run it again (it picks up where it was).
  - **"A check failed"**: read that job's log (`gh api repos/pauldmyer/annie-workout-app/actions/jobs/<job id>/logs`), fix it, push again. Don't show Paul a trial until the checks pass.
- It also starts the tests if GitHub hasn't, and reruns a test machine **once** if a single test there ran out of time (a hang, not a wrong result). It says when it does either.
- A change to notes and instructions only (`docs/`, `.claude/`, `family/`, `*.md`) runs `check` but not the app tests: they can't be affected.

## 7. Show the trial

- The trial link is in the Vercel comment on the pull request:
  ```bash
  gh api repos/pauldmyer/annie-workout-app/issues/<n>/comments --jq '.[] | select(.user.login|test("vercel")) | .body' | grep -o 'https://[^ )]*vercel.app' | head -1
  ```
- Send the phone and laptop pictures (as files), then say in a few lines:
  - what changed, in their words
  - **exactly what to tap** on his phone, and where to look on a laptop
  - that the trial uses made-up people (Maya, Jordan…), never Annie's real clients
  - if Vercel asks him to sign in, it's his Vercel account
- **Things a person must approve first:**
  - **New voice clips:** Paul, Annie or Luke listens on the trial (**Settings → Admin → Voice check**) before shipping.
  - **New pictures** ship "pending". Annie approves them later in **Exercises → Pictures**. Say so.

## 8. Wait for "ship it"

Merge only when Paul (or Annie) says **"ship it"** or clearly the same ("yes, ship", "looks good, go live"). "Looks good" alone, about one part, isn't a go: ask "Ship it?"

## 9. Merge

```bash
bash tools/merge-when-green.sh <n>
```

- It waits while the checks run (with `tools/wait-for-checks.sh`), then merges **only** if `check` and `e2e` passed on the newest commit, and only that commit. Usually they passed in step 6, so it merges at once. **"Run this same command again"**: run it again. If a check failed it stops and says which: go back to step 6. It doesn't rely on GitHub's own "checks must pass" rule, which a private repository on GitHub's free plan doesn't have.
- Never merge any other way (no "merge anyway", no merge button on GitHub for Paul).
- Never force-push, never push to `main`, never deploy from the command line. A normal merge, by Paul's sign-in, is what Vercel deploys.

## 10. Check it's live (2–3 minutes)

1. Vercel reports on `main`:
   ```bash
   gh api repos/pauldmyer/annie-workout-app/commits/main/status --jq '.statuses[] | "\(.context): \(.state) \(.description)"'
   ```
   Wait for `Vercel: success … Deployment has completed`.
2. The live app answers with the new version: fetch `https://app.annieeatsandexercises.com/api/health?v=<anything new>` (the query dodges caching). `"ok": true`, and `version` is the first 7 characters of the merge commit (`gh api repos/pauldmyer/annie-workout-app/pulls/<n> --jq .merge_commit_sha`).
3. If the health check can't be reached from here, say so plainly and ask Paul to open the app once.

## 11. Report, in one or two lines

> Done, it's live: clients now see both pictures for "Bike or Run". Annie can approve the new pictures in Exercises → Pictures.

Add only what needs a person (Annie's review, a listen, a setting to flip). Then remind nobody of anything else.

## Undo

- **"The app is broken right now"** (class time): tell Paul how to roll back first: **vercel.com → the project → Deployments → the last good one → Instant Rollback**. Tell him too: after a rollback, Vercel stops making new merges live by itself until a newer deployment is promoted again (the fix's own deployment, promoted the same way). Then fix properly (the `fix-it` skill) and ship it.
- **"Undo the change about ___"**: find its merge commit, then on a new branch `git revert -m 1 <merge sha>`, and ship that like any change (steps 2–11). Undoing code never deletes workouts or clients.
