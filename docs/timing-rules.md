# Timing rules (the contract)

`compile(workout)` in `shared/compile.ts` is the only code that expands a workout into timer steps. Preview, the durations shown on Today and on the Workouts home, the phone timer and the TV all use what it returns. Tests: `src/timer/engine.test.ts` (engine and compile) and `shared/templates.test.ts` (template totals and shapes).

**Every template and timer default lives in one file: `shared/template-defaults.ts`.** Paul answered most of his doc on Dec 6 2026; values still marked "pending Paul" wait on the rest of his doc "Annie's Workout App: Workout Templates to Confirm" (see `docs/open-decisions.md`). To change one, edit that file, run `npm test`, and update the pinned totals in `shared/templates.test.ts` if the change is intended.

## Defaults

- Work **45 s**, rest **15 s**, everywhere, unless something more specific says otherwise. The most specific setting wins: **move → round → set → workout**. Editing uses presets (work 30/40/45/60, rest 0/10/15/20/30) or ±5 s, so Annie can set anything, for example 1:00 work.
- A set can have **timing by round** ("Different each round" in the builder): one work/rest pair per round. The Friday Circuit uses this.

## How a set runs (mixed freely within one workout)

The builder shows one control per set, "How it runs", with a sentence such as "Goes through these 4 moves 2 times".

| Choice | Order for moves A, B with 2 rounds |
| --- | --- |
| Circuit · N× through | A B A B |
| Straight sets · N× each | A A B B |
| One pass | A B (the round count is ignored) |

## Expansion

0. The workout's **warm-up** block (if it has one) runs first, right after the lead-in ("Starting in 10 seconds"): its items in order, ending with its own break before Set 1. Like every block, it gets no "That's halfway".
1. Inside a set, every work interval is followed by its rest, except the set's last work interval. In station sets (the Friday Circuit), the rest is called **Switch**.
2. **Between rounds** (circuits only): if the set has a between-rounds block, it runs after the last move of every round except the last, **in place of** that move's rest.
3. After a set's last work interval:
   - If the set has a **Then** block (e.g. "Between sets"), its items run in order, **in place of** the set's last rest. The block carries its own leading rest if it has one.
   - If it has no block, the normal rest runs, then the next set.
4. After the last set, the workout's **closing** block runs, in place of the last move's rest. Like a **Then** block, it carries its own leading rest if it has one (the 4x2 and 3x3 closing opens with Rest 0:15).
5. Items set to 0 s are dropped. Sets with no moves are skipped.
6. A program never ends on a rest: trailing rests are removed.

## Templates (values in `shared/template-defaults.ts`; Paul's answers of Dec 6 2026)

**The warm-up** (Paul, Dec 8 2026), first in every new 4x2, 3x3, Friday Circuit (Paul, Dec 11 2026) and Blank workout: High Knees, Bodyweight Squat (slow, "air squats"), Bird Dog, Walk-Outs, Jumping Jacks, Front Lunge Twist, Cross Body Toe Touch, Squat Jumps, 0:20 each with no breaks, then a Break 1:00 before Set 1 (**3:40**, 220 s). On the Friday Circuit too, unless Annie turns off "Friday Circuits too" (on by default since Dec 11 2026; the class TV shows the warm-up moves, then sends everyone to their starting station). A Friday Circuit with the warm-up and the stretches is **57:10** (53:30 without the warm-up). Each move is a bank exercise, so it shows its picture and says its name. Annie changes the warm-up and the 14 stretches for new workouts in Settings → Admin → Warm-up & stretches (`warmup`, `warmupOnFriday`, `stretches` in the settings); workouts already built keep theirs, and each one is still editable in the builder.

| Template | Shape | Between | Closing | Total |
| --- | --- | --- | --- | --- |
| **4x2** | Sets 1–3: 4 moves, circuit, 2× through. Set 4 (core): 4 moves, 2×. 45/15. | After sets 1–3: Rest 0:15 · Cardio 0:30 · Rest 0:15 · Run or Farmer Carry 1:00 · Break 1:45 (3:45) | After the last core move: Rest 0:15 (Luke, Dec 31 2026), Plank 1:00, then the 14 stretches × 0:30 with no rests between (8:15) | **54:10** (3250 s) with the warm-up; 50:30 without |
| **3x3** | Sets 1–3: 3 moves, 3× through. Set 4 (core): 3 moves, 2×. | Same as 4x2 | Same as 4x2 | **55:10** (3310 s) with the warm-up; 51:30 without |
| **Friday Circuit** | 13 stations, 3 rounds, same order each round. Round 1: 1:00 work / 0:15 switch. Round 2: same. Round 3 (lightning round): 0:30 / 0:10. | Between rounds 1→2 and 2→3: Run 1:30 · Break 1:30 (no run after round 3) | The 14 stretches × 0:30 (no plank by default) | **46:30** (2790 s) before stretches, **53:30** (3210 s) with them |
| **Blank** | The warm-up, then one empty set, circuit 2×, 45/15 | — | The 14 stretches × 0:30 | — |

**The 14 stretches**, in order (the repeats are the second side): Child’s Pose, Cat Cow, Straight Leg Up, Leg Crossover, Figure 4, Straight Leg Up, Leg Crossover, Figure 4, Runner Lunge, Pull Back, Runner Lunge, Pull Back, Standing Quad Stretch, Standing Quad Stretch.

Arithmetic (pinned in `shared/templates.test.ts`):
- 4x2: a 4-move set twice through = 8 × 45 + 7 × 15 = 465 s. 4 × 465 + 3 × 225 + 495 = **3030 s**.
- 3x3: a 3-move set three times = 9 × 45 + 8 × 15 = 525 s; the 3-move core twice = 6 × 45 + 5 × 15 = 345 s. 3 × 525 + 345 + 3 × 225 + 495 = **3090 s**.
- With the warm-up: + 8 × 20 + 60 = 220 s → 4x2 **3250 s**, 3x3 **3310 s**.
- Friday Circuit: round 1 = 13 × 60 + 12 × 15 = 960, + run & break 180 = 1140; round 2 the same; round 3 = 13 × 30 + 12 × 10 = 510. 1140 + 1140 + 510 = **2790 s**, + 14 × 30 = **3210 s**.

**Examples** (Start with an example on the Workouts home): the 4x2 example is card #01 Back, Biceps & Legs with the 4x2 blocks (the card itself says 2:30 between sets; the example notes this). The 3x3 example is the "Upper Back, Biceps & Quads 3×3" card as printed: its 3-move core set now matches the template (51:30). The Friday Circuit and Blank have no example; none is invented from bank moves.

**Annie's cards as printed** (2:30 rest between sets, no closing) are kept unchanged and seeded as Past workouts. Card #01 runs 38:30 as printed.

## Side notes on one-sided moves (from the card labels)

- "alternating" → "Alternate sides".
- "switch each round" → "Right side this round" on odd rounds, "Left side this round" on even rounds.
- "switch at 22s" → "Switch sides at 0:22", half of the move's work time.

Shown on screen only; no spoken cue (open decision 5).

## Timer engine

`src/timer/engine.ts` keeps the reference `timer()` semantics:
- Deadline-based. One tick can cross several intervals, so it recovers after the phone throttles timers.
- Pause keeps the remaining milliseconds. Skip starts the next step from now.
- **+30 s** applies only while the current step is a rest.
- **Back** restarts the current exercise or goes to the previous one, from now (rules below).
- The countdown is **3 s (default), 5 s or 10 s**, style **Beeps** (default) or **Count** (spoken).
- It plays at the **end of exercises only** (Paul, Dec 6 2026): every work interval, block item (cardio, run/carry, plank, stretches) and the lead-in. Rests, switches and breaks run out quietly, then "Start [name]." marks the change. `TIMER_DEFAULTS.countdownInRests` turns it back on for rests; the rule is `countsDown()` in `src/timer/run-steps.ts`. Chosen per device and changeable on the Ready screen or **during a workout** from the timer's header ("3s · Count"). A change applies from the next whole second; the timer keeps running.
- **Halfway** is an opt-in engine event (rules below). Without it, the engine's events are exactly the reference's.

## Back (Dec 2026)

The timer's **Back** works like a music player's back button. The rule is `backTarget()` in `src/timer/engine.ts`, and the engine's `back()` applies it. Tests: `src/timer/back.test.ts` and `e2e/timer-back.spec.ts`.

"A work step" here means an exercise, a circuit station, a block item (Cardio, Run or Farmer Carry, Run, Plank, a stretch) or the lead-in. Rests, switches and breaks are never a destination.

| Where you are | Back goes to |
| --- | --- |
| A work step, **more than 3 s in** | Its own start: it restarts at full length |
| A work step, **in its first 3 s** (3.0 s included), or **within 3 s of the previous Back** | The start of the **previous** work step, passing over any rests, switches and breaks in between |
| A rest, switch or break (any point, with or without +30) | The start of the work step **just finished** |
| The lead-in ("Starting in") | The lead-in again, from the start |
| The first exercise's first 3 s | The lead-in |
| After "All done!" ("Back to the last exercise", or ← on a keyboard) | The start of the last work step, running again |
| Before Start | Nothing (Back isn't shown) |

Examples:
- in a 4x2, Back in Cardio's first 3 s goes to the set's last move (passing over the block's Rest)
- Back in the first 3 s of set 2 goes to Run or Farmer Carry (passing over the Break)
- in the Friday Circuit, Back in the first 3 s of round 2's first station goes to the between-rounds Run
- Back in the Plank's first 3 s goes to the last core move (passing over the Rest)

Engine semantics (the reference behaviors all hold):
- **From now**, like Skip: the step gets its full length, and its deadline is now plus that length. Late ticks still catch up afterwards.
- **Paused stays paused:** Back moves the position and keeps the full length for Resume. It never resumes by itself. The 3 s window uses the timer's own position, so while paused a second Back always goes one further back.
- **+30 is dropped:** an extended rest goes back to its own length once Back moves past it. The extension was only ever held by the step that was running.
- The countdown and "That's halfway" belong to each run of a step. A restarted step counts down again and gets its own halfway, once. The left run's midpoint never fires late.
- A tick that was due is applied first, so Back is measured against the step the clock is really in.

Voice and cues (`src/timer/useTimer.ts`):
- Back stops everything from the step it leaves at once, with a short fade: queued cues, the spoken count or beeps, a pending "Rest." or name, and the "Halfway" label. Nothing of it can play late.
- Arriving at a work step plays its normal opening: "Start [name]." (or the recorded "Start."). Arriving at the lead-in plays "Starting in ten seconds.".
- **While paused**, that opening waits and plays on Resume.
- After the end, Back wakes the audio inside the tap, if it slept.
- The voice files are untouched, and no browser speech is used.

What it never changes: the publication snapshot (the session runs on the copy it loaded), the progress shown for the workout (it follows the new position straight away), the "started" signal (sent once per session), and the update banner (Back after the end makes the timer busy again, so the banner waits).

## Lead-in ("Get ready")

- On **Start** and **Start again** (not on Resume), the voice says **"Starting in ten seconds."**, then a 10-second timer runs, then the first exercise's name plays.
- The end of that timer uses the device's own countdown setting, like every other interval: with the default 3 s Beeps, three low beeps then the high one; with 5 s, five; with Count, "three, two, one". It is never a forced count from 10.
- It lasts `phraseSeconds + countSeconds`, now 0 + 10 s (Luke, Dec 8 2026): the count starts the moment Start is tapped and the phrase plays over its first seconds (it was 1.8 s of room first, which held the clock on 10). Values are in `TIMER_DEFAULTS.leadIn`. If `countSeconds` changes, re-render the phrase.
- The voice is ready before Start: when the timer opens, `VoiceDriver.prepare()` fetches the clips, makes the audio context (silent until Start resumes it inside the tap) and decodes every clip, so the phrase plays at the tap instead of ~3 s later on an iPhone.
- On screen: "Starting in" with the big count (10 … 1), plus the first exercise's name, cue and animation.
- **A workout that opens with its warm-up** (Luke, Dec 8 2026): the voice says **"Starting warm-up in ten seconds."** (clip `lead-starting-warmup-in`, 1.63 s) and the screen says "Starting warm-up in". The same 10 s count from the tap (`warmupPhraseSeconds`: 0). The warm-up's steps are marked `warmup` in `compile()`; `withLeadIn` checks the first step.
- **Skip** during the lead-in starts the first exercise straight away.
- The lead-in is **not part of the workout**: totals, progress and Today's durations leave it out. The preview lists it first as "Get ready · 'Starting in 10 seconds' (not counted)".
- If the phrase isn't recorded, the lead-in still runs, and the preview says the phrase is missing.

## Spoken cues

All speech is Annie's approved recording (Supertonic 3 · F2 · 24 kHz mono). Browser speech is never used.

| Cue | When | Clip |
| --- | --- | --- |
| "Starting in ten seconds." | Start / Start again, before the 10-second lead-in | `public/timer/names/lead-starting-in.wav` |
| "Start [name]." | Every work interval: the first exercise, after a rest, the first of each set after a block, every circuit station in every round (the lightning round too), after Skip | One clip per exercise, found by **exercise id** (`public/timer/names/<id>.wav`; the original three inside `voice-track-time.js`). Block items by name: Cardio, Run or Farmer Carry, Plank, Run, and the 8 stretch names |
| "Start." | A work interval with no recorded name (the explicit fallback; e.g. a block item Annie renames, or a move she adds later) | `start` |
| "Rest." | A rest or switch begins | `rest` |
| "Three, two, one" (or 5 / 10) | The countdown, in Count style, at the end of exercises (not rests) | `countdown` track, joined at a whole word |
| "That's halfway." | Halfway through a work interval (rules below) | `public/timer/thats-halfway.wav` |
| "You are all done." | The workout ends | `done` |

"Time." (`time`) is still in the file, byte-identical, but **no longer played** (Luke, Dec 4 2026): an interval ends straight into the next opening cue. `voice.js` still returns `time` from `cuesFor()`; `src/timer/voice.ts` drops it.

Cue rules (from `voice.js`, unchanged):
- **First interval:** after audio is confirmed running, the opening cue.
- **Natural end of an interval:** the next opening cue (`rest`, `start:<name>` or `start`). Cues queue through `voice.js`, 35 ms apart, never overlapping.
- **Countdown (Count):** joins at a whole word, never mid-number, after any cue has finished.
- **Countdown (Beeps, the default)** (`src/timer/beeps.ts`): a soft sine pip each second (880 Hz, 0.14 s), so three low beeps with the 3 s default, then a longer higher tone (1319 Hz, 0.42 s) exactly when the interval ends. They're put on the audio clock half a second *before* the count starts, so a late timer tick can never drop the first beep. A beep noticed up to 0.3 s late plays at once rather than being skipped. Same audio routing as the voice. The next spoken cue waits for the end tone.
- **Skip / pause / Back:** stop the voice and beeps with a short fade. Skip and Back then play the opening cue of where they land (Back while paused: on Resume).
- **+30 s:** fades the active countdown, so a fresh one plays later.

### "That's halfway" (values in `TIMER_DEFAULTS.halfway`, pending Paul)

- Once per **work** interval, at exactly half its length: 22.5 s of 45, 30 s of 60, 15 s of 30. Every exercise and every circuit station, the lightning round too.
- **Not** during rests or switches. **Not** during block items (the warm-up, cardio, run/carry, stretches) unless `inBlocks` is switched on. The one exception is an item marked `halfway`: the closing **plank** (Luke, Dec 8 2026). The rule is `HALFWAY` in `src/timer/halfway.ts`, tested in `halfway.test.ts`.
- **Skipped** when the interval is under 10 s, or when the midpoint is within 1.5 s of the countdown starting (e.g. 20 s with a 10 s countdown).
- **Never replayed** once the midpoint has passed: not after pause/resume, not after a late tick (a midpoint noticed more than 1 s late stays quiet). Skip starts a new interval with its own midpoint.
- Played with `voice.announce(['halfway'])`, so it queues behind any other cue. Plays in both Count and Beeps styles; silent when sound is off.
- A brief on-screen **"Halfway"** label shows either way (for the TV and for sound off).
- The clip is fetched when the timer screen opens, base64-encoded and merged into the assets passed to `TimerVoice.create` under the key `halfway`, before Start. It keeps working with Wi-Fi off after Start. It is approved audio: never edited or re-encoded, and pinned by hash in `npm run check:voice`.

### Recorded names (`tools/render-names.py`, Dec 2026)

- **Voice:** Supertonic 3 (Hugging Face `Supertone/supertonic-3`, revision in the manifest), style F2, speed 1.03.
- **Processing:** `render()` and `encode()` loaded from `reference/annie-timer/tools/render-countdown.py`, unchanged: 24 kHz mono 16-bit, trimmed to speech with the same margins and 10 ms ramps, peak-normalized to .68.
- **Proof before rendering:** a copy of the reference script re-rendered the approved clips with this setup. Same lengths, correlation 1.000000, at most 1–7 sample steps of difference.
- **The model:** lives outside the repo (`~/.cache/annie-voice/`). Only the WAVs and `public/timer/names/manifest.json` are committed.
- **"Or" moves** (Luke, Dec 11 2026): a move with an "or" choice opens with "Start bike." then "Or run.". Each move has an "Or <name>." clip in the same voice; the app joins the two clips (Annie's samples copied as they are, with 0.18 s between them) and voice.js plays them as that step's one clip. Without the second clip it says just "Start bike.". Timing is the first choice's; the "or" changes nothing about time.
- **Wording:** each exercise has a `spoken` name ("Start goblet squat."). Parentheses are dropped, one wording is picked for " / " names, and "+" is said as "and".
- **Seeds:** each phrase has a fixed seed, so a re-render reproduces the same take byte for byte. For another take, set a new `seed` (or `spoken`) in `tools/voice-overrides.json` and run `--only <id>`.
- **Checks:** `npm run check` checks every file against the manifest's sha256 and pins the manifest's own hash. After an approved re-render, update `NAMES_MANIFEST` in `scripts/check-voice.mjs`.
- **Loading:** when the timer opens, it loads only the clips this workout uses (plus "Starting in ten seconds." and the halfway clip), before Start. They're merged into the assets passed to `TimerVoice.create` as `start:<display name>`, so `voice.js` stays byte-identical and Wi-Fi can drop after Start. Each clip's address carries its own hash (`clipUrl`: `/timer/names/<file>?v=<sha256 prefix>`), so a re-rendered clip is a new address. Opening a workout also caches its clips on the device, and the service worker serves them, and the approved voice files, byte for byte: a workout opened once runs offline later (`docs/product-spec.md` → Offline).
- **Lookup:** by exercise id, so a renamed exercise keeps its clip. "Overhead Triceps Extension" still plays the original "Start overhead triceps extensions."
- **Listening:** Studio → Settings → Admin → **Voice check** (`/#/studio/voice-check`, in every build since Dec 11 2026, so on a preview link too; trainers only) plays every clip, marks it "Sounds right" or "Re-render", and lists exercises with no clip.
- **A move Annie adds later** opens with "Start." until it's rendered (`docs/roadmap.md` item 6). No live TTS service, ever.

## Station circuits on the class TV (Dec 8 2026)

The class TV runs a station circuit with no move names on its station steps (`boardSteps` in `src/player/stations.ts`): the board shows every station, and the voice falls back to plain "Start." (no clip matches), which is right for everyone. A client's phone runs `fromStation(steps, start)`: the same steps, order and timing (the shared clock), with each station step's move swapped for the one at their station. Nothing in the snapshot or the compiled steps changes. With a warm-up first, its break before the first station says "Up next — go to your starting station" ("back to the stations" between rounds).

## Live class: phones follow the class TV (Dec 14 2026)

A client at class taps **Join live class** on the Start screen of today's class workout (trainers taking the class too, from **Do this workout**). Their phone follows the class TV; **Start** still runs a phone on its own, for working out at home.

- **The TV leads.** When a trainer runs **Run on TV**, every press (Start, Pause, Resume, Skip, Back, +30 Rest, and the pause when the TV's page is hidden) goes to the server with its time on the server's clock (`POST /api/live/:id`; `useTimer`'s `onControl`, `useLiveLead` in `src/live.ts`). **Resume** also carries the TV's place (the step and the time left), and phones go exactly there, so a press that got lost never leaves them out of step (`LivePlace` in `shared/live.ts`). Start on a fresh timer opens a new session; **Start again** after the end does too. Nothing else changes for the trainer.
- **Phones replay the presses.** A joined phone reads the presses about once a second (`GET /api/live/feed/:feed`, `LIVE.pollMs`) and replays them through its own copy of the engine at their own times (`replayTimer` in `src/timer/live-replay.ts`), then runs on its own clock. The engine is deadline-based and deterministic, so the same presses at the same times give the same step and the same time left (`src/timer/live-replay.test.ts`: joining at any moment, after pause, skip, back and +30, on a phone whose clock is 7.5 s off). Each device lines its clock up with the server's (`GET /api/live/clock`, the quickest of three round trips, again every minute).
- **Before the TV starts**, a joined phone shows "Waiting for the class to start…" (no Start button) and starts when the TV does. **Arriving late** lands at the current step and second. **Paused** on the TV shows "The class is paused".
- **A joined phone has no buttons** (a bar says "Following the class TV"), and it is **silent by default**: the TV calls out the moves. Each person can turn their own sound on for this class; that doesn't change their device's setting. Leaving the screen doesn't pause the class: the phone goes quiet and catches up when it's back. Without Wi-Fi it keeps running on its own ("Reconnecting…") and catches up with any presses it missed.
- **Friday Circuit:** the phone runs `fromStation(steps, start)` as usual (the same timing as the TV's board, so the same presses apply). The station is asked once: the one picked before **Join live class** is kept (Luke, Dec 14 2026). If the stations have already begun when the phone joins, that station is where the person is now, and it is turned into a starting station from where the class is; before they begin (lead-in, warm-up) it is the starting station. Choosing again in follow mode asks "Which station are you at right now?" once they've begun (`classStation` in `src/player/Player.tsx`; `e2e/live-class.spec.ts`).
- **Who can join:** anyone who can read the workout (same rule and same 404 as reading it); a live publication only. The button shows for class workouts dated today.
- **Cost:** the feed is served from Vercel's cache for a second (`s-maxage=1`), so however many phones join, the database is read about once a second per class. The TV writes once per press. Sessions are forgotten 4 hours after the last press.

## Move animations in the timer

- **During work:** the current move's animation (start ↔ end loop) shows, if the move has a picture **and** it's switched on for that move in this workout. That's "Show animation in the timer" in the move sheet, which defaults to the bank's "Show this picture in workouts", which defaults to on.
- **During a rest:** the **next** move's animation shows under "Up next" (`TIMER_DEFAULTS.artDuringRest`, default on).
- **During the lead-in:** the first move's animation.
- **Block items** (Luke, Dec 8 2026): a block item shows the picture named for it (`blockItems`: Run, Farmer Carry, Plank). **Cardio** shows a beating heart (`src/ui/HeartBeat.tsx`), since Annie calls a different cardio move each class. An item named "A or B" (**Run or Farmer Carry**) shows both pictures with "or" between them, or just the one that may show.
- **The line over the next move during a rest** (`src/player/up-next.ts`): "Up next — grab your weights" only when the move needs dumbbells or a kettlebell; "weights optional" when bodyweight also works; "no weights needed" otherwise. Block items by name: Cardio "get your heart rate up", Run or Farmer Carry "run, or grab heavy dumbbells", Run "get ready to run", Plank "get on the floor", the stretches "time to stretch". Each move's equipment is frozen in the snapshot from Dec 8 2026 (`equipment`, `equipmentEither`); a workout sent before then says just "Up next". Text only: nothing new is spoken.
- **Layout:**
  - phone portrait: above the move name, with the clock still the largest thing
  - landscape, laptop and TV: in the info column, large on the TV
  - the space is kept for the whole workout whenever any move has a picture, so nothing jumps between intervals
- **Reduced motion:** the end pose, still.
- **Frozen:** each move's setting is recorded in the publication's snapshot, so a running session never changes.

## Running a session

- A session runs from the publication's frozen snapshot, captured once when the timer screen loads. Once loaded, nothing in it needs the network.
- When the timer leaves the screen (lock, app switch, phone call, opening a "Watch how" video), it **pauses** and offers Resume. We do not promise audio while the screen is locked.
- **The sound looks after itself** (Luke, Dec 21 2026; `src/timer/voice.ts`, `useTimer.ts`; `e2e/sound.spec.ts`). An iPhone can put a web app's sound to sleep at any time, and lets it be woken only inside a tap:
  - **Back on screen:** the old audio is dropped (an iPhone can report it as playing and play nothing, WebKit bug 291892), a fresh one is made and the voice decoded again quietly. **Resume** (a tap) starts it. A phone following the class, which keeps running, shows the bar below.
  - **Every tap** on the timer (Pause, Resume, Skip, Back, +30) wakes the sound if it's asleep.
  - **Asleep mid-workout** (a call, Siri, an alarm): the timer tries to wake it, and shows a large **Tap to turn the sound back on** bar until it's awake. Never shown while the sound works.
  - **Start waits for a slow voice:** the phone's audio must start within 2.5 s of the tap; the voice may take up to 30 s to load. After 2.5 s the screen says **Getting the voice ready…**, and the opening cue plays when it's ready if the timer is still on that step. "Silent Mode" is mentioned only when the audio itself didn't start.
  - **An iPhone before iOS 17** (no audio mode switch, so the silent switch mutes the voice) says so on the start screen, in place of the usual small print (so a sideways iPhone SE still fits without scrolling).
  - **A log:** the last 30 sound events on the device (started, asleep, woken, back from the background, didn't start) go with **Report a problem**, in the device's own time with its time zone named (the report's `Time:` line too).
- While the timer runs, it asks to keep the screen awake. If the browser refuses, the timer shows a short message.

## A paused workout

Annie, Dec 23 2026: the phone locked during a pause, and after a while she had to start over.

- **The screen stays awake while paused** too, for up to **15 minutes** from the pause (`PAUSE_AWAKE_MS` in `src/timer/useTimer.ts`), then the phone may lock as usual. Resume asks again. **Settings → Keep the screen awake** off turns both off.
- **The place is kept while paused** (`src/timer/progress.ts`, on the device only): the step and the time left, saved on every pause (Pause, leaving the screen, Back or Skip while paused). If the phone closed the app in the meantime, opening the same workout again shows it **paused at that place**, with "Picked up where you left off. Tap Resume to continue." **Resume** says the move's name. A Friday Circuit goes straight back to its station (no picker).
- **It must match:** the same workout, started the same way (the same station, phone or TV) and the same number of steps, paused less than **3 hours** ago. Otherwise it starts fresh.
- **Forgotten** at the end, on **Start again**, and when she closes the timer herself (**Leave this workout?** says "Your place won't be saved."). A "+30" on a rest is kept.
- **Run on TV too** (Annie, Dec 23 2026: that's where she lost her place), the Friday board included. Phones that joined show the class as paused and land on the TV's place when it resumes, even if the pause never reached the server; if the class's session is gone, Resume opens a new one. A phone following the class keeps no place of its own: the TV says where it is.
- **The next class with the same workout:** a picked-up timer also offers **Start from the beginning instead** (it asks first), until Resume.
