---
name: sweep
description: Check Annie's Workout App for everything missing or waiting, and offer to fix it. New moves with no picture or spoken name, pictures Annie marked "Needs a change", notes to check, videos and storage, class days with no workout, invites that ran out, and whether the live app is healthy. Use for "check for anything missing", "is everything OK with the app?", "what needs doing?", or a weekly check-in. Reads only; fixes go through the other skills after a "yes".
---

# Sweep

A read-only check of the whole app, ending with one short list in plain words and an offer: *"Want me to fix the first two?"* Nothing changes until they say yes, and then each fix is its own skill.

If you're with Paul (or Annie), follow "Maintainer mode" in `CLAUDE.md`.

## 1. The live app

- `/api/health` on `https://app.annieeatsandexercises.com` (add `?v=<anything>` so you get a fresh answer): `"ok": true` and a `version`. Compare the version with `main`: `git rev-parse --short=7 origin/main`. If they differ, the newest change isn't live: look at the deployment's status (`gh api repos/pauldmyer/annie-workout-app/commits/main/status`) before saying anything is wrong. (After an Instant Rollback, Vercel stops making merges live until a newer deployment is promoted: see `ship-a-change` → Undo.)
- **The nightly backup:** the same answer's `lastBackup` is the day of the app's last automatic backup. Today or yesterday is fine. Older (or `null` once the backups store is connected) means a night was missed: tell Paul in one line that the app's nightly copy didn't run, nothing is lost, and you'll let Luke know. No `lastBackup` at all means the backups store isn't connected (`family/SETUP.md` §3).
- If the Vercel connector is connected: `get_runtime_errors` for the last 7 days on the `annie-workout-app` project (team "Annie Exercises"). A handful of errors from one moment is worth a look (`fix-it`); none is the usual answer.
- If `ok` is false or the app doesn't answer: stop the sweep and go to the `fix-it` skill.

## 2. Everything in her data

Use today's backup if **Annie App → backups** has one; otherwise get one (the `backup` skill), since this check is about what's there now. Then:
```bash
npm run sweep -- <backup.json>
```
It lists, with the skill that fixes each:
- **!** to fix: moves made in the app with no picture or spoken name yet (`new-exercise`), moves with no picture (`exercise-pictures`) or that the timer can't name (`exercise-voice`), pictures Annie marked **Needs a change**, with her note (`exercise-pictures`), video storage past 80%.
- **·** worth knowing: pictures waiting for Annie's look, moves with a note to check (best-guess cues, questions for Annie), iPhone-format videos, class days in the next two weeks with no workout yet, invites that ran out.

It reads the backup and the repo only. The three original names (Narrow Squat, Hammer Curl, Overhead Triceps Extensions) are recorded inside the voice file, so they count as named.

## 3. Report, short

Lead with what needs doing, then one line for what's fine. Use the app's words, no ids:
> **Needs doing (2):**
> - **Skater Hops** (made Dec 12) has no picture and the timer just says "Start". I can do both in one change.
> - Annie marked the **Goblet Squat** picture "Needs a change": "Knees further forward". I can redraw it.
>
> **Worth knowing:** 12 pictures are waiting for Annie's look; the 6:15 Crew has no workout for Thursday or Friday yet; Pat's invite ran out (tap **Re-invite** on **Clients** if you'd like).
>
> **All good:** the app is up and on the newest version, video storage is at 12%.
>
> Want me to start with the first one?

"Annie's look" items and questions for Annie are hers (Paul can pass them on).

## 4. Fix, one at a time

On a yes, run that item's skill from its start (its own plan and "yes"), not a batch of everything. Never re-invite, send or approve anything yourself: invites and sends are a person's tap, approvals are Annie's.
