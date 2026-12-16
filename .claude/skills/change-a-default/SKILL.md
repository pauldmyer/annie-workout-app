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
2. **Which workouts does it reach?** Many values are shared. Find every use (`grep -n <NAME> shared/templates.ts`) and name each workout it changes. For example, the plank (`CLOSING_PLANK_AND_STRETCH`) ends **both** the 4x2 and the 3x3 (and the Friday Circuit too if `FRIDAY_CIRCUIT.closingPlank` is on), and the 4x2/3x3 work and rest (`DEFAULT_WORK_SECONDS`, `DEFAULT_REST_SECONDS`) are shared the same way. If it reaches more than they named, **ask first**, before the plan: *"The plank is the same in the 4x2 and the 3x3, so both would end with 0:45. Change both, or only the 4x2?"* Only one of them would need a new per-template value in `shared/templates.ts`, so that's a bigger change: say so, and ask Luke before building it.
3. Plan, for their "yes", naming **every** workout it changes and each new total:
   > I'll change the **rest between sets** in the 4x2 and 3x3 from **0:15** to **0:30**. A new 4x2 will be **<new total>** (now **53:55**) and a new 3x3 **<new total>** (now **54:55**). Workouts already sent, drafts and her own templates stay as they are. You'll check it on a trial version: **Build** → **4x2** → the time on the tile.
   Get the new totals from the tests (step 4), never by hand. **Build**'s tiles round to whole minutes, so a change of a few seconds may not show there: in the plan, point them to the time at the end of the builder's timeline instead.
4. On the branch (`ship-a-change` step 0), change **only that value**. Then `npm test`:
   - `shared/templates.test.ts` pins every template's total. If one moves, that's expected: confirm the new total with them in plain words (as in the plan), then update the pinned number.
   - **The screen tests pin the same times too** (Dec 15 2026: the plank at 0:45 moved six of them). Search `e2e/` for each old time (`53:55`), its no-warm-up time (`50:15`), the block's own length (`Plank & stretch · 8:00`), and times worked out from them, like a total after a swap in the builder (`51:55`). Update the ones that are the same change moving; any other failure means the change reaches further than planned.
   - Any other failing test means the change reaches further than planned. Stop and explain before going on.
5. **A new spoken line?** (e.g. a renamed block item the timer should say). That needs the `exercise-voice` skill and Luke's listen. Say so in the plan.
6. Docs in the same change:
   - `docs/open-decisions.md`: the row for that value (P1–P17) gets the new value and **"Confirmed (Paul, <date>)"**.
   - `CHANGELOG.md`: "New 4x2 and 3x3 workouts now rest 0:30 between sets (was 0:15)."
7. `ship-a-change` from step 2 (`npm run check`, `e2e/templates.spec.ts`, every other spec you changed, and `e2e/parity.spec.ts`; phone and laptop pictures of **Build** with the new time), then the trial link.
   - **Some checks only run on GitHub.** In the cloud workspace, `npm run e2e:cloud` skips the tests written for the `desktop` or `iphone` project only (for example the builder's laptop timeline, `builder.spec.ts` "laptop: two columns…"), so a pinned time there passes locally and fails on GitHub. Wait for GitHub's full run before the trial link. If an `e2e` job fails, read its log (`gh api repos/pauldmyer/annie-workout-app/actions/jobs/<id>/logs`): when it's the same total moving, update that number, run the spec again, push, and wait for the run again.

## Paul's templates doc

His answers come from the Google Doc "Annie's Workout App: Workout Templates to Confirm" (`docs/open-decisions.md` → Pending Paul). Apply each answer as above, in one change, and list back any rows he left blank. Don't edit the Google Doc unless Luke asks.

## Ask Luke first

A default that isn't in either place (it would need a new setting or a change to how `compile()` works), or anything in `docs/open-decisions.md` outside the "Pending Paul" table.
