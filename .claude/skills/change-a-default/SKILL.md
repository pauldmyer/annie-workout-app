---
name: change-a-default
description: Change how new workouts start in Annie's Workout App, such as the 4x2's or 3x3's sets and rounds, what runs between sets (rest, cardio, run or carry), the plank and stretches at the end, the Friday Circuit's stations and timings, "That's halfway", the lead-in, or the work/rest, warm-up, stretches and countdown defaults. Use for "change the 4x2 rest to…", "make the plank 45 seconds", "the Friday run should be 1:00", or Paul's answers to the templates doc. Some are a tap in Settings, the rest a one-file code change.
---

# Change a default

First decide **where** the default lives. Some are kept by the live app in **Settings**, and a code change there does nothing on the live app. The rest live in **one file**, `shared/template-defaults.ts`.

If you're with Paul (or Annie), follow "Maintainer mode" in `CLAUDE.md`: plain words, restate first, one plan, wait for "yes".

## 1. Understand it

Restate it with the numbers: *"So in the 4x2, the rest between sets goes from 0:15 to 0:30, for new workouts. Is that right?"* Say plainly: **workouts already sent, drafts already started and her saved templates don't change**, only new workouts from the template. If they want one existing workout changed, that's an edit in the builder (`app-help`).

## 2. Is it a Settings tap? (no code, nothing to ship)

These are saved by the live app (Studio → **Settings** → **Admin**). Tell them where to tap, and don't touch code:

| They want to change | Where |
| --- | --- |
| Work / rest for a **Blank** workout | **Workout defaults** → **Work**, **Rest** |
| Countdown length and sound on new devices | **Workout defaults** → **Countdown**, **Countdown sound** |
| The warm-up's moves and times, and whether Friday Circuits get it | **Warm-up** (and **Friday Circuits too**) |
| The stretches at the end, their order and times | **Stretches** |
| Which class days are flagged when empty | **Class days** |

Each device can still choose its own countdown (the timer's settings). Done: a one-line answer, nothing to ship.

## 3. Otherwise: `shared/template-defaults.ts` only

Everything else: the **4x2** and **3x3** layouts (`TEMPLATES`), **Between sets** (`BETWEEN_SETS`), the **Plank & stretch** closing (`CLOSING_PLANK_AND_STRETCH`), the **Friday Circuit** (`FRIDAY_CIRCUIT`: stations, rounds, run and break, lightning round), **"That's halfway"**, the **lead-in**, the countdown in rests and the picture during a rest (`TIMER_DEFAULTS`), the 4x2/3x3 work and rest (`DEFAULT_WORK_SECONDS`, `DEFAULT_REST_SECONDS`), and the filled examples (`EXAMPLES`). (`WARMUP` and `STRETCHES` there are only the first-time defaults: the live app uses its Settings, step 2.)

1. Re-read `docs/timing-rules.md` (how a workout becomes timer steps, and the voice rules) and the comment above the value.
2. Plan, for their "yes":
   > I'll change the **rest between sets** in the 4x2 and 3x3 from **0:15** to **0:30**. A new 4x2 will be **52:30** (now **50:15**). Workouts already sent, drafts and her own templates stay as they are. You'll check it on a trial version: **Build** → **4x2** → the time on the tile.
   Get the new totals from the tests (step 3), never by hand.
3. On the branch (`ship-a-change` step 0), change **only that value**. Then `npm test`:
   - `shared/templates.test.ts` pins every template's total. If one moves, that's expected: confirm the new total with them in plain words (as in the plan), then update the pinned number.
   - Any other failing test means the change reaches further than planned. Stop and explain before going on.
4. **A new spoken line?** (e.g. a renamed block item the timer should say). That needs the `exercise-voice` skill and Luke's listen. Say so in the plan.
5. Docs in the same change:
   - `docs/open-decisions.md`: the row for that value (P1–P17) gets the new value and **"Confirmed (Paul, <date>)"**.
   - `CHANGELOG.md`: "New 4x2 and 3x3 workouts now rest 0:30 between sets (was 0:15)."
6. `ship-a-change` from step 2 (`npm run check`, `e2e/templates.spec.ts` + `e2e/parity.spec.ts`, phone and laptop pictures of **Build** with the new time), then the trial link.

## Paul's templates doc

His answers come from the Google Doc "Annie's Workout App: Workout Templates to Confirm" (`docs/open-decisions.md` → Pending Paul). Apply each answer as above, in one change, and list back any rows he left blank. Don't edit the Google Doc unless Luke asks.

## Ask Luke first

A default that isn't in either place (it would need a new setting or a change to how `compile()` works), or anything in `docs/open-decisions.md` outside the "Pending Paul" table.
