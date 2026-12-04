# Acceptance tests

Status key:
- **P**: passes in the prototype (automated Playwright run, Dec 4 2026)
- **U**: unit-tested
- **D**: real-device QA, still to do
- **B**: production build, still to do

## Annie's Studio

| ID | Test | Status |
| --- | --- | --- |
| S1 | From Workouts, copy circuit #01, swap two moves, preview, publish to the whole class. **9 taps. Under 3 minutes for Annie, unaided** (time her once). | P (taps) · D (Annie) |
| S2 | Every section has **Add exercises**. Pick 3 moves; they are added in tap order. A chip removes one before adding. | P |
| S3 | Create a move inline from the picker. "Save to my exercise bank" on: it appears in Exercises. Off: it appears only in this workout. | P (manual) |
| S4 | One workout mixes Circuit, Straight sets and One pass. The total updates live. | P |
| S5 | Workout, section and move timing overrides apply in that order. Presets and ±5 s work. | P (manual) · U |
| S6 | The between-sets preset changes one set or all sets. The closing block can be added, removed and edited. | P |
| S7 | The preview timeline matches the timer step for step: same names, durations and order. | U (compile is the only source) |
| S8 | The audience (Whole class / one named person) and the day are stated in a sentence before Publish. | P |
| S9 | Double-tapping Publish creates one publication (idempotency key). | U (API, concurrent retry test) |
| S10 | Editing a published workout makes a new version. Unpublishing hides it from Today. **A session already running is unaffected.** | P (snapshot captured on mount) · B |
| S11 | Drafts sync between Annie's phone and laptop, and a conflict is surfaced. | U (API compare-and-set) · P (autosave survives reload) · D (two devices) |

## Clients and role isolation

| ID | Test | Status |
| --- | --- | --- |
| R1 | A client sees today's class (or the next one), their own "Just for you", and recent class workouts, and nothing else. | P |
| R2 | Client B can't see client A's private workout on Today, by direct `#/workout/:id`, or by `#/play/:id`. The response is the same "not found" as for a missing ID. | U (API: identical 404 body) · P |
| R3 | A client opening any Studio URL gets "not available". In production, every `/api/workouts`, `/api/exercises`, `/api/clients`, `/api/invites`, publish and unpublish route returns 403/404 to a client cookie. | U (every route, and nothing changes) · P |
| R4 | The client bundle receives no drafts, roster or other people's assignments (check the network payloads). | U (payload scan) |
| R5 | An invite is one-use, tied to its email, and expires after 7 days. Reusing it, using it from another email, or using it after expiry fails. Recovery is by email code. | U · P (invite → code → Today) |
| R6 | Unpublishing removes the workout from Today on the next load. A client already mid-workout finishes it. | U (API) · D (mid-workout) |

## Timer and voice (unit)

| ID | Test | Status |
| --- | --- | --- |
| T1 | The countdown speaks once per second from 10, 5 or 3 to 1, or beeps once per second with a higher tone at the end. The length and style can be changed mid-workout without stopping the timer. A rest follows the end of work, with no "Time.". | U · P (3 s beeps mid-workout: 3 pips + 1 end tone) · D (listen on iPhone) |
| T2 | Pause keeps the remaining time. Resume sets a new deadline. Late ticks catch up. | U |
| T3 | Skip works while paused. +30 s works only during rest. | U |
| T4 | The original reference tests (18) still pass: voice sequencing, no overlap, whole-word countdown entry, clip format. | U (`npm run test:reference`) |
| T5 | Card #01 compiles to 38:30. The 3×3 card compiles to its formula. Format A/B produce 3 Cardio blocks and 14 stretches. | U |

## Real-device QA plan (before Annie uses it with a client)

Run one full Format A and one full Format B on each row of the matrix below. On each run, listen for:
- the opening "Start …" is never clipped (it plays only after audio is confirmed running)
- countdown numbers are always whole words, never cut mid-word, including after +30 s and after Skip
- "Time." then the next cue, with no overlap and no gap longer than about 0.1 s
- "You are all done." at the end
- the next move is readable during the 15 s rest from about 2 m (phone) or across the room (TV)

| Device / setup | Specific checks |
| --- | --- |
| iPhone, Safari tab | Silent switch on and off. Volume. Screen stays awake while running. Lock → returns paused with Resume. |
| iPhone, **Home Screen app** | Same as above, plus: signs in inside the installed app (separate storage), and the session persists for weeks. |
| iPhone + **podcast playing** (Apple Podcasts / Overcast) | The voice plays over the podcast. The podcast keeps playing (audio session "playback" routing from phone-audio.js). Nothing ducks for too long. |
| iPhone + **AirPods / Bluetooth** | Countdown alignment with the on-screen clock given Bluetooth latency of about 150–250 ms. Record the observed offset. |
| iPhone, **Wi-Fi off after Start** | The whole workout finishes. Reopening Today offline shows the last loaded data. |
| iPad, portrait and landscape | Layout switch and controls. |
| Laptop (Chrome and Safari) → **Annie's actual TV over HDMI** | Readable from the back of the room. Keyboard controls. Screen saver doesn't kick in. |
| iPhone/iPad → **AirPlay mirroring to Annie's TV** | Letterboxing is acceptable. Audio comes out of the TV or the phone, as Annie prefers. Lag between phone and TV. |
| Incoming call / Siri mid-interval | It pauses, and Resume continues correctly. |
| Low Power Mode | Timer accuracy over 45 minutes (drift under 1 s, because the timer is deadline-based). |

Record results in `docs/qa-log.md` with the date, device, iOS version and outcome.
