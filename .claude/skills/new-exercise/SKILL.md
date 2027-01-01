---
name: new-exercise
description: Add a new exercise to Annie's Workout App, or finish one Annie or Paul already made in the app, so it has a moving picture and says its name in the timer. Use when Paul or Annie says "I added an exercise", "add an exercise: …", "the new move has no picture", or names a move that isn't in her exercises yet. One plan, one "yes": her words in the app, then the picture and the voice, shipped together.
---

# New exercise

An exercise lives in two places:
- **The live app** (her words: name, cue, equipment, easier/harder…). Only a trainer saves it there, in **Exercises → + New move**. You never save it yourself.
- **The repo**, for what the app can't make on its own: its moving picture (`shared/art/<id>.json`) and its spoken name (`public/timer/names/<id>.wav`). For those, the repo needs a copy of the move with **the same id** (`shared/bank-imported.json`).

So the job is: get it into the app in Annie's words → copy it into the repo → picture + voice → one pull request.

If you're with Paul (or Annie), follow "Maintainer mode" in `CLAUDE.md`: plain words, restate first, one question at a time, one plan, wait for "yes".

## Never

- **Never invent her words.** The name, cue, equipment, easier/harder, muscles and sides come from Annie (directly, or through Paul). Missing → ask, or leave it empty; never fill it from the internet or from Setwise. Form research (ACE, NASM, ACSM, ExRx) is only for **drawing** the picture.
- A flag like "Claude's best guess, Annie to check" is a **question for Annie**, not a fact.
- **Never change her words in the repo copy** to fix them. Changes happen in the app (her edit), then a new backup. (The live app fills only fields that are empty there from the repo, so a repo edit would quietly reach her move.)
- Questions about how Annie teaches a move go to Annie (or Paul passes them on: "Do you know how Annie cues it?").

## 1. Understand the request

Restate: *"So you'd like 'Skater Hops' added, with its picture and the timer saying its name. Is that right?"* Then ask only what's missing, one question at a time. There are two cases:

**A. It's already in the app** ("I added Skater Hops"): go to step 3.

**B. It isn't yet** ("add an exercise: skater hops, she cues it 'leap side to side, land soft'"): step 2.

First check it isn't already there under another name: her repo bank (`shared/bank-imported.json`, names and `aliases`) or a backup. "She already has **Lateral Bound**: is that the same move?" Never guess that two moves are the same.

## 2. Get it into the app (case B)

Gather, from her words, what the app's form asks for. Required: **name** (exactly as she writes it), **category** (one of hers: Squat, Lunge, Hinge, Glutes, Chest, Shoulders, Back, Biceps, Triceps, Combo, Core, Cardio), **equipment**, and the **cue**. Keep the cue short, one line of about 60 characters at most, like "Leap side to side, land soft.": it prints on the station signs, and the moving picture shows the form (Luke, Dec 15 2026; `npm test` fails a bank cue over 75). If her words run longer, offer Paul a shortened version in her words and use it only on his yes. Ask for these; the rest only if she gave it: muscle groups, main and other muscles, easier, harder, demo video link, sides (alternating / switch each round / switch midway), an alias.

Write it as an exercise link file in a scratch folder (never in the repo):
```json
{ "kind": "exercise", "exercise": { "name": "Skater Hops", "category": "Cardio", "groups": ["Legs"], "equipment": ["Bodyweight"], "cue": "Leap side to side, land soft." } }
```
```bash
npm run link -- /tmp/new-move.json       # checks it, says if she already has that name, prints the link and the code
```
Tell Paul, on his laptop (signed in to the app):
> Open this link: <link>. It opens **Exercises** with **New move from Claude** filled in. Check it, change anything that's wrong, and tap **Save**. (On a phone: Studio → **Build** → **Paste from Claude**, and paste this code: `<code>`.)

Wait until he says it's saved.

## 3. Copy it into the repo

1. Look for the move in the newest backup in **Annie App → backups**. A move she just made won't be there: get one new backup yourself (the `backup` skill) and use it for every move she's added.
2. `npm run bank:add -- <backup.json>` lists the moves made in the app that the repo doesn't have yet, with their id, category, equipment and cue.
3. Pick the one(s) asked about: `npm run bank:add -- <backup.json> "Skater Hops"` (a dry run), then the same with `--apply`. It copies her words exactly, keeps the app's id, adds the timer's wording (`spoken`: her name in lowercase), and leaves out what only the app keeps (her star, video, picture review). Nothing else in the bank file changes.
4. Read her entry. If the **cue** or **equipment** is empty, or something reads like a guess, ask before drawing (the picture follows her cue). Fixes go in the app (step 2's form: Exercises → the move → **Edit**), then a new backup and `bank:add` again.

Never commit the backup.

## 4. The plan (one "yes")

> Here's my plan for **Skater Hops**:
> - **Picture:** a moving picture of it, drawn from Annie's cue ("Leap side to side, land soft."). It waits as "pending" until Annie looks at it in **Exercises → Pictures** (she approves it, never me).
> - **Voice:** the timer will say "Start skater hops." (and "Or skater hops." when it's an "or" choice). Luke listens before it goes live.
> - I won't change anything else.
> - You'll check it on a trial version: **Exercises → Pictures** for the picture, **Settings → Admin → Voice check** for the voice.
>
> Shall I go ahead?

## 5. Do it (after "yes")

On one branch (`ship-a-change` step 0), in this order:
1. **Picture:** the `exercise-pictures` skill, steps 2–7, for the new id. Leave it pending.
2. **Voice:** the `exercise-voice` skill, steps 1–4, for `<id>` and `or-<id>`.
3. `npm run check`, then `ship-a-change` from step 3: screenshots of the move's thumbnail and the Pictures page (phone and laptop), one commit per part (`Exercises: Skater Hops gets its picture and says its name`), a line in `CHANGELOG.md` ("Skater Hops now has a moving picture and the timer says its name").
4. On the trial link: Paul opens **Exercises → Pictures** and finds the move; Annie or Luke listens on **Voice check**.
5. Merge only after the listen and Paul's "ship it".

## 6. Report (one line)

*"Skater Hops is live with its picture (waiting for Annie's review in Exercises → Pictures) and the timer says its name."*

## Several new moves at once

Same steps; one backup, one `bank:add` with all the names, one plan listing each move, one pull request. If a move's cue or equipment is missing, leave that one out of the plan and say why; do the rest.
