# Timing rules (the contract)

`compile(workout)` in `shared/compile.ts` is the only code that expands a workout into timer steps. Preview, the durations shown on Today, the phone timer and the TV all use what it returns. Tests are in `src/timer/engine.test.ts`.

## Defaults

- Work **45 s**, rest **15 s** ("the 45/15 almost never changes"). Annie can override at three levels, and the most specific one wins: **workout → section → move**. Editing is done with presets (work 30/40/45/60, rest 0/10/15/20/30) or ±5 s.
- **Rounds:** Format A sets run 2 times through. Format B sets 1–3 run 3 times through, and its core set runs 2.

## Section types (mixed freely within one workout)

| Type | Order for moves A, B with 2 rounds |
| --- | --- |
| Circuit | A B A B |
| Straight sets | A A B B |
| One pass | A B (the round count is ignored) |

## Expansion

1. Inside a section, every work interval is followed by that move's rest, except the section's last work interval.
2. After a section's last work interval:
   - If the section has a **Then** block (for example "Between sets"), the block's items run in order. The block includes its own leading rest if it has one.
   - If it has no block, the normal rest runs, then the next section.
3. After the last section, the workout's **closing** block runs, if there is one.
4. Items set to 0 s are dropped. Sections with no moves are skipped.
5. A program never ends on a rest: trailing rests are removed.

## Named blocks (editable; presets in `shared/templates.ts`)

| Preset | Items | Source | Status |
| --- | --- | --- | --- |
| Rest 2:30 | Rest between sets 2:30 | Printed on all five of Annie's cards | Default for copied cards |
| Class transition | Rest 0:15 · Cardio 0:30 · Rest 0:15 · Run or Farmer Carry 1:30 · Recovery 1:45 (= 4:15) | Paul, questionnaire Q1 | **Unconfirmed order.** Default for Format A/B |
| Plank & stretch | Rest 0:15 · Plank 1:00 · Stretch 1–14 × 0:30 (= 8:15) | Paul, Q1 ("all workouts end with…") | **Unconfirmed.** Stretch names unknown; the rest before the plank is a guess |

Checking against Paul's estimates:
- Format A with the class transition and no closing comes to **43:45**. Paul said "about 40".
- Format B with the class transition comes to **44:45**. Paul said "about 44".
- Card #01 as printed (2:30 between sets) comes to **38:30**.

So the class transition fits B but makes A run long. Annie needs to confirm against one real Seconds Pro timer for each format (see open-decisions.md, items 1–4).

## Side notes on one-sided moves (from the card labels)

- "alternating" → shown as "Alternate sides".
- "switch each round" → "Right side this round" on odd rounds, "Left side this round" on even rounds.
- "switch at 22s" → "Switch sides at 0:22", which is half of the move's work time.

These are shown on screen only. No spoken cue exists yet (open decision 5).

## Timer engine

`src/timer/engine.ts` keeps the reference `timer()` semantics:
- The timer is deadline-based. One tick can cross several intervals, so it recovers after the phone throttles timers in the background.
- Pause keeps the remaining milliseconds. Skip starts the next step from now.
- **+30 s** applies only while the current step is a rest. It extends that step and resets the countdown.
- The countdown is **10 s (default), 5 s or 3 s**, in one of two styles: **Count** (the approved spoken "Ten … One", default) or **Beeps**. Both are chosen per device (saved in the browser) and can be changed on the Ready screen or **during a workout** from the timer's header ("10s · Count"). A change applies from the next whole second, and the timer keeps running.

## Voice (approved recording, Supertonic 3 · F2 · 24 kHz mono)

The clips in `public/timer/voice-track-time.js`:

| Key | Spoken |
| --- | --- |
| `countdown` | "Ten … One": a 10-second track with one word per second. The 5-second option starts it at offset 5. |
| `start` | "Start." |
| `rest` | "Rest." |
| `time` | "Time." (still in the file, byte-identical, but **no longer played** since Dec 4 2026) |
| `done` | "You are all done." |
| `start:Narrow Squat` / `start:Hammer Curl` / `start:Overhead Tricep Extensions` | "Start narrow squats." / "Start hammer curl." / "Start overhead triceps extensions." |

Cue rules come from `voice.js` and are unchanged:
- **First interval:** after audio is confirmed running, play `start:<name>` if that clip exists, otherwise `start`.
- **Natural end of an interval:** straight into the next opening cue (`rest` for a rest, `start:<name>` or `start` for work). There is no "Time." (Luke, Dec 4 2026). `voice.js` still returns `time` from `cuesFor()`; `src/timer/voice.ts` drops it, so `voice.js` stays byte-identical.
- **End of the workout:** `done` ("You are all done."), with no "Time." before it.
- **Countdown (Count):** joins at a whole word and never mid-number. It waits until the opening cue has finished. A 3-second count plays "Three, two, one" from the same recorded track (offset 7).
- **Countdown (Beeps)** (`src/timer/beeps.ts`): one short, soft sine pip per second (880 Hz, 0.14 s) from 10/5/3 down to 1, then a longer, higher tone (1319 Hz, 0.42 s) exactly when the interval ends. They're scheduled on the audio clock, so they don't drift, on the same AudioContext as the voice, so the routing is the same. The next spoken cue waits until the end tone has finished. Beeps are generated tones, not speech.
- **Skip / pause:** stop the voice and any beeps with a short fade. Skip then plays the next opening cue.
- **+30 s:** fades the active countdown (voice or beeps), so a fresh one plays later.
- **Changing the countdown mid-workout:** the current countdown stops. If the interval is already inside the new window, the new one joins at the next whole second.

**Fallback (explicit):** a move without its own clip opens with the recorded generic "Start." Preview & Publish shows how many of the workout's moves have their own clip. Browser speech is never used.

**Extending the voice to Annie's names (proposal):**
1. Add `Start <name>.` prompts to `reference/annie-timer/tools/render-countdown.py`. Use the same model, the F2 style, speed 1.03, the same trim and normalise steps, and a fixed seed per phrase.
2. Render all ~55 bank names plus the block names (Cardio, Run or Farmer Carry, Plank, Recovery, each stretch).
3. Luke or Annie listen to each clip once. Re-render any bad take with the next seed.
4. In production, store each clip as its own file (for example `/voice/start-plank-row.wav`) listed in a manifest, precached by the service worker. The bytes and decoding stay the same. Keep the existing 8 clips byte-identical.
5. For a move created later in the app, either render it on demand with the same offline script, or keep the "Start." fallback, which Preview flags. A live TTS service is not used.

## Running a session

- A session runs from the publication's frozen snapshot, captured once when the timer screen loads. Once loaded, nothing in it needs the network.
- When the timer leaves the screen (lock, app switch, phone call), it **pauses** and offers Resume. This follows build-plan option 8A, and the reference app did the same. We do not promise audio while the screen is locked.
- While the timer runs, it asks to keep the screen awake. If the browser refuses, the timer shows a short message.
