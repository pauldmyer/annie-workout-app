---
name: design-workout
description: Design a class or one-person workout for Annie's Workout App from a description ("Build Thursday's class: legs and glutes, dumbbells, 4x2"), suggest moves from Annie's own exercises, and hand it over as an "Open in app" link or code that opens as a new draft for her (or Paul) to check and send. Use for "build a workout", "plan Thursday's class", "make me a 3x3 for Maya", "use my Leg Day template but swap…". Never sends anything itself.
---

# Design a workout

The result is a **link** (and a short **code**) that opens the builder with a **new draft** filled in, plus the class (or one person) and the day ready on **Preview & send**. Nothing reaches a client until a trainer taps **Send**. You never sign in, save or send.

If you're with Paul (or Annie), follow "Maintainer mode" in `CLAUDE.md`: plain words, restate first, one question at a time. This skill ships no code, so there's no pull request: just the link.

## Never

- **Only her moves.** Every move is one of Annie's (her exact name or its id from the backup). No moves from the internet, from Setwise or from memory, and no near misses ("Glute Bridge" when she has "Glute Bridge Hip Taps"). `npm run link` refuses a move she doesn't have; don't work around it with `--allow-missing` unless they asked to pick that move themselves in the app.
- **No new cues, no new moves** inside a workout. A move she doesn't have yet is the `new-exercise` skill first.
- **Her timings, not yours.** Start from a template (hers or the built-in one) and keep its timings, warm-up and stretches unless they asked for a change.
- **Before the reveal:** a workout for Annie's classes is fine (Paul sends it, or leaves the draft). Nothing may be sent to Annie herself.

## 1. Understand the request

Restate it: *"So you'd like Thursday's class (Dec 17) for both crews: legs and glutes, dumbbells only, the 4x2. Is that right?"* Ask only what's missing, **one question at a time**, in this order:
1. **Which template:** the **4x2**, the **3x3**, the **Friday Circuit**, **Blank**, or one of **her own** (Build → **Your templates**).
2. **Focus:** which muscle groups (her words: Legs, Glutes, Back, Chest, Shoulders, Biceps, Triceps, Core…).
3. **Equipment:** what's in the room (dumbbells, kettlebell, bands, bench, bodyweight…).
4. **Who:** a class (by its name, e.g. **6:15 Crew**), every class, or one person (their name as on Clients).
5. **When:** the day. Any length limit ("no more than 40 minutes").

Defaults when they don't care: the template they used last for that day, every class, the next class day.

## 2. Read her world

Get a fresh backup (the `backup` skill), then:
```bash
npm run design:brief -- <backup.json>          # classes, templates (built in + hers, with times), favorites,
                                              # recent moves, what's already sent, every move by category with its id
```
Use it:
- **Favorites (★) and recent moves** first: those are what she likes and teaches now.
- **Don't repeat** the last few workouts for the same class (the **Sent recently** list). Rotate the focus.
- **Already sent for that day?** Say so before building a second one: *"There's already 'Back & Biceps' for the 6:15 Crew that day. Another one, or a change to that one?"*
- **Equipment:** only moves whose equipment is in the room ("A / B" = either; "A + B" = both).
- **Structure:** the 4x2's sets 1–3 mix big moves (legs, back, chest) with smaller ones (arms, shoulders); the last set is the **core finisher, on the floor**. Follow the shape of her own templates and recent workouts rather than inventing one.

## 3. Suggest, in plain words

A short list per set, each move with one reason at most:
> **Set 1:** Goblet Squat ★, Bent-Over Row, Reverse Lunge, Hammer Curl
> **Set 2:** Romanian Deadlift, Arnold Press, Sumo Squat, Triceps Kickback
> **Set 3:** …
> **Core finisher (on the floor):** Bird Dog, Dead Bug, Russian Twist, Forearm Plank Hold
> About **50 minutes** with the warm-up and stretches.

Then ask: *"Want any swaps, or shall I build it?"* Change what they ask, and show the changed sets again. Get the time from the check in step 4, never from your own arithmetic.

## 4. Build it (after "build it" or a clear yes)

Write the link file in a scratch folder (never the repo):
- **From a built-in template:** `{"kind":"workout","workout":{"template":"4x2","title":"Legs & Glutes","focus":["Legs","Glutes"],"sets":[{"moves":[{"exerciseId":"goblet-squat"},…]},…]},"send":{"date":"2026-12-17","classes":["6:15 Crew","7:30 Crew"]}}`. List **every** set (the draft has exactly the sets you list); each one takes the rounds, timings and "between sets" of the template's set with the same number. Anything you leave out (warm-up, closing, timings) is the template's, with **her** warm-up and stretches from Settings.
- **From her own template:** `npm run design:brief -- <backup.json> --from "<her template's name>" --out /tmp/w.json` writes her sets, timings, warm-up and closing exactly, with her moves. Change the title and the moves you agreed, keep everything else, and add `"send"`.
- **An "or" move:** `{"exerciseId":"bike","or":{"exerciseId":"run"}}`.
- **One person:** `"send": {"date": "…", "person": "Maya Chen"}` (not `classes`).
- The format is `shared/claude-link.ts` → `LinkWorkout` (docs/family-project-plan.md §7).

Check it and make the link:
```bash
npm run link -- /tmp/w.json --bank <backup.json>
```
It prints every set as the app will show it, the **total from `compile()`**, who and when on Preview & send, then the link and the code. Fix anything it flags (a move not found, a class or person it can't match), and run it again. If the total breaks their limit, offer a fix (a shorter template, fewer rounds) rather than changing her timings quietly.

## 5. Hand it over

> Here's **Legs & Glutes** for Thursday, Dec 17 (both crews), **50:15**.
> - **On the laptop:** open this link: <link>. It opens the builder with the workout filled in. Check it, change anything, then **Preview & send** → **Send**.
> - **On a phone:** copy this code, then in the app: Studio → **Build** → **Paste from Claude**, and paste it: `<code>`
> Nothing goes out until you tap **Send**.

Opening the same link again goes back to the same draft until it's sent. Report in one line once they say it's sent (or left as a draft).

## Several workouts at once ("plan next week")

One brief, then one suggestion per day in a single message, rotating the focus across the days and not repeating moves too often. Build each after their yes: one link per workout, in day order.
