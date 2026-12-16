# Open decisions

Each item below is unconfirmed. Until it is settled, the app makes the choice configurable and labels it in the UI ("Unconfirmed"). Owner: **A** = Annie, **P** = Paul, **L** = Luke.

> **The surprise (Dec 2026):** the app is a Christmas surprise for Annie. Until Luke says it has been revealed, nobody asks her anything about it and nothing reaches her address. Every **A** (Annie's call) below is **Paul's and Luke's for now**, or waits until after the reveal. Where they decide for her, note it ("Paul and Luke, for Annie, Dec …") so she can change it later.

## Pending Paul: "Annie's Workout App: Workout Templates to Confirm"

Paul's Google Doc (owned by Luke, shared with Paul). Paul started answering on **Dec 6 2026**. **Every value is in `shared/template-defaults.ts`**: when Paul answers, change that file only, run `npm test`, and update the pinned totals in `shared/templates.test.ts` if they move. **Confirmed** rows hold his answer; the rest are still waiting.

| # | Question for Paul | Value now | Where in `template-defaults.ts` |
| --- | --- | --- | --- |
| P1 | Between sets in the 4x2 and 3x3: order and length of each item | **Confirmed (Paul, Dec 6):** Rest 0:15 · Cardio 0:30 · Rest 0:15 · Run or Farmer Carry **1:00** · Break **1:45** (**3:45**), after sets 1–3, replacing the set's last rest | `BETWEEN_SETS` |
| P2 | The 4x2 / 3x3 closing: plank length; straight from the last core move? | **Confirmed (Paul):** no cardio after the core set, straight into the plank. **Confirmed (Luke, Dec 15 2026):** the plank is **0:45** (was 1:00, Dec 8), then the stretches with no breaks; the plank is the only closing item with “That’s halfway” | `CLOSING_PLANK_AND_STRETCH`, `STRETCHES` |
| P3 | Names, order and length of the 14 stretches; any rest between them? | **Names confirmed (Paul's doc):** Child’s Pose, Cat Cow, Straight Leg Up, Leg Crossover, Figure 4, Straight Leg Up, Leg Crossover, Figure 4, Runner Lunge, Pull Back, Runner Lunge, Pull Back, Standing Quad Stretch, Standing Quad Stretch. Each says its own name. **Confirmed (Luke, Dec 8 2026):** **0:30** each, no rests between them, no “That’s halfway”. Annie can change them for new workouts in Settings → Admin → Warm-up & stretches | `STRETCHES` |
| P4 | 4x2 layout | Sets 1–3: 4 moves, 2× through; core: 4 moves, 2×; 45/15 → **50:15** (was 51:00; Paul: "I was off by 15 sec total" per between-set block) | `TEMPLATES['4x2']` |
| P5 | 3x3 layout, and the core set: 3 or 4 moves? | Sets 1–3: 3 moves, 3×; core: **3 moves, 2×** (Paul: "I think it is only three exercises two times through", matching the card) → **51:15**. Annie to confirm | `TEMPLATES['3x3']` |
| P6 | Friday Circuit: number of stations, work/switch per round | 13 stations; rounds 1–2: 1:00 / 0:15; round 3 (lightning): 0:30 / 0:10 (**confirmed**) → **46:30**. **Still pending:** 12 or 13 stations; the same stations in the same order each round; a 0:15 switch before the run? | `FRIDAY_CIRCUIT.stations`, `.rounds` |
| P7 | Friday Circuit: what runs between rounds; does it end with a plank too? | Run 1:30 · Break **1:30** (Paul: "Go with 1:30") after rounds 1 and 2, no run after the lightning round (**confirmed**) → **53:30** with the stretches. **Still pending:** the run's length (blank; the 4x2's run is 1:00), and a plank at the end (no for now) | `FRIDAY_CIRCUIT.betweenRounds`, `.closingPlank` |
| P8 | Is the 4x2 example right? (card #01 with the 4x2 blocks, not its printed 2:30) | Card #01 + 4x2 blocks, noted in the draft | `EXAMPLES['4x2']` |
| P9 | "That's halfway" in block items (cardio, run/carry, plank, stretches)? | **Confirmed (Paul):** off, "just during regular exercise" | `TIMER_DEFAULTS.halfway.inBlocks` |
| P10 | Countdown default for a new device | 3 s and **Beeps**, both **confirmed** (Beeps: Luke, Dec 11 2026, after the rehearsal review with Paul; Paul's earlier yes to a spoken "3, 2, 1" is superseded). Each client can still pick Count in Settings or mid-workout | `TIMER_DEFAULTS.countdownSeconds`, `.countdownStyle` |
| P10b | Countdown at the end of rests too? | **Confirmed (Paul):** "Only end of exercises". Rests, switches and breaks run out quietly; exercises, cardio, run, plank, stretches and the lead-in keep it | `TIMER_DEFAULTS.countdownInRests` |
| P11 | "That's halfway" on at all; skip rules | **Confirmed (Paul):** on, at the middle of every exercise. Skip under 10 s or within 1.5 s of the countdown | `TIMER_DEFAULTS.halfway` |
| P12 | Default work / rest | **Confirmed (Paul):** 45 s / 15 s | `DEFAULT_WORK_SECONDS`, `DEFAULT_REST_SECONDS` |
| P13 | Default publish day | **Changed (Luke, Dec 7 2026):** no day preselected: the trainer picks one (the Send button waits; from Schedule, its day is filled in). Before: tomorrow, weekends included (Paul). | `PUBLISH_DEFAULTS.daysAhead` (`null`; a number of days ahead brings a default back) |
| P15 | **Lead-in** before the first exercise: on? how long? | On: "Starting in ten seconds.", a 10 s timer ending with the device's countdown (3 low beeps + 1 high by default); not part of workout times | `TIMER_DEFAULTS.leadIn` |
| P16 | Show the **next move's animation during a rest**? | On | `TIMER_DEFAULTS.artDuringRest` |
| P14 | Past workouts: the exact dates of card #02 (shown as "mid-October 2026") and Lower Back, Triceps & Glutes ("early November 2026") | Oct 15 and Nov 2, both marked approximate | `server/seed.ts` → `PAST_CARDS` |
| P17 | Warm-up on the **Friday Circuit**? | **Confirmed (Paul, Dec 11 2026): yes**, like every other workout. Annie can still edit it or pick None in the builder, or switch off "Friday Circuits too" in Settings → Admin → Warm-up & stretches. A Friday Circuit is 57:10 with it (53:30 without) | `WARMUP.onFriday` |

## For Annie: her exercise bank (from her spreadsheet)

The bank is now exactly the 121 exercises in "Annie Exercise Library" plus one card-only move (`npm run import-bank`, Dec 2026).

| # | Question for Annie | What the app does now |
| --- | --- | --- |
| A1 | **Kettlebell High Pull** is on her "Upper Back, Shoulders & Legs" card but not in the spreadsheet. Keep it? Which category? | Kept, tagged "On a card, not in the spreadsheet", category **Back** (a guess) |
| A2 | 23 coaching cues differ between her cards and the spreadsheet (the importer's report lists them) | The spreadsheet's wording is used; the card wording is gone |
| A3 | How the voice says names with " / " or a number: "donkey kicks", "toe touches", "incline curl", "diamond push-up", "V-sit biceps hold", "twenty-one curls", "five push-ups to ten mountain climbers", "J M press". "+" is said as "and". | As listed (`SPOKEN_OVERRIDES` in `scripts/import-sheet.ts`); a different wording means re-rendering that clip |
| A4 | Stretch names (P3) | Named in Paul's doc (Dec 6 2026) and rendered in the same voice ("Start child's pose.", "Start figure four."…): waiting for Luke's or Annie's listen on the Voice check page |
| A5 | "Start run." was recorded too (the Friday Circuit's Run), beyond the list Luke gave | Used for the Run item between rounds |
| A6 | **Which exercise pictures do clients see?** Every picture except the ones Annie marked "Needs a change", or **only the ones she approved** ("That's my version")? | **All except "Needs a change"** while we build (Luke, Dec 2026), so new pictures show while they're reviewed. **At launch it switches to approved-only** (HANDOFF.md → Launch checklist): Studio → **Settings → Admin → Pictures → Approved only** (a stored setting since Dec 2026; no code change). Applies to "See the moves" and the timer (phones and the class TV); Studio always shows every picture. Until the reveal, Paul and Luke review for Annie, or it waits for her. |
| A7 | **Overhead press grip: palms forward or palms in?** | Drawn palms forward (the dumbbells show end-on). Palms in would show the whole dumbbell from the side. |
| A9 | **The 11 new moves from the Friday Circuit of Dec 11 2026** (TRX Tricep Extension, Quad Raises on Bench, Chest Press on Bench, Med Ball Slams, Bike, Run, Squat 3 Pulse, Curtsy to 3 Tri Kickbacks, Balance Squats, Battle Rope and Jump Rope; the card's "Bike or Run" and "Battle Rope or Jump Rope" are two moves each): only their names were on the station cards | Cues, muscles, equipment and sides are **Claude's best guess** (Luke, Dec 11 2026: "I will confirm once built"), each flagged "Friday card: Claude's best guess, Annie to check" in Exercises; pictures pending. "Squat 3 Pulse" is a separate move from Squat Pulses (one squat, three pulses at the bottom). Luke (or Annie after the reveal) corrects them in Exercises. **Quad Raises on Bench: answered by Paul (Dec 11 2026)**: the bench's leg-extension attachment with weights on it, at the end of the bench; redrawn with both legs (the cue's wording is still a guess) |
| A8 | **Windshield Wipers' picture** | **Drawn (Luke, Dec 8 2026):** seen from her feet, lying on her back with the arms out on the mat, the legs swing left and right like a wiper. Pending Annie on the Pictures page. (Before, it had none: it reads best from above.) |

## For Annie: how the timer behaves

| # | Question for Annie | What the app does now |
| --- | --- | --- |
| A9 | **Leaving the app mid-workout: pause (current) or keep counting silently and catch up?** (Luke's iPhone check, Dec 7 2026: switching to another app or locking the phone pauses the timer.) | **Pauses**, and offers Resume when the client comes back (see #14 below). Keeping count would mean the timer jumps ahead to wherever the workout would be, with no voice cues for the part that was missed. No code change until Annie answers. |

## Earlier questions

| # | Question | What the sources say | Prototype default | Owner |
| --- | --- | --- | --- | --- |
| 1 | What runs between sets? | Every card prints **"2:30 rest between sets."** Paul describes rest 15 · cardio 30 · rest 15 · run/carry 1:30 · recovery 1:45. | **Confirmed by Paul, Dec 6 2026:** 4x2 and 3x3 use Rest 0:15 · Cardio 0:30 · Rest 0:15 · Run or Farmer Carry 1:00 · **Break 1:45** (3:45; see P1). Cards as printed keep 2:30. | **P (done)** |
| 2 | How does the last move lead into cardio (build plan Q1)? Is it the normal 15 s rest, or an extra 15 s? | Not specified | The block starts with its own Rest 0:15, which replaces the move's normal rest (see P1) | **P (pending)** |
| 3 | What happens right after the core set (build plan Q2)? | "All workouts end with a timed 1 minute plank, then … 14 directed stretches at 30 s each." | **Updated:** straight from the last core move into Plank 1:00, then the 14 named stretches, no rests (see P2, P3; confirmed by Paul, Dec 6 2026). The Friday Circuit ends with stretches only (P7). | **P (pending)** |
| 4 | The **names and order of the 14 stretches**. Is there any rest between them? | Paul's doc, Dec 6 2026 (see P3) | Named; no rests until Paul answers | **P (rests pending)** |
| 5 | Side switches: a spoken "Switch sides" halfway? (build plan Q7) | The cards say "switch at 22s" and "switch each round". Paul: "She usually calls out switch sides." | On-screen note only, no sound | A |
| 6 | What do "about 40 / 44 minutes" include? (build plan Q4) | Superseded by the templates (Paul's doc, Dec 6 2026): 4x2 = 50:15, 3x3 = 51:15, Friday Circuit = 46:30 + 7:00 of stretches. A card as printed = 38:30. | Totals always come from compile() and are pinned in `shared/templates.test.ts` | P |
| 7 | Countdown style | Seconds Pro beeps for the last 3 s. The approved voice counts 10 (or 5). | Each client picks 10 / 5 / 3 s and Count or Beeps, also mid-workout. **Default: 3 s Beeps** (confirmed Dec 11 2026, see P10). "Time." is no longer spoken. | **P (done)** |
| 8 | Annie's **logo file** | The newsletter uses a horizontal logo (triangle mark + "Annie · eats and exercises") | **Done (Luke, Dec 8 2026):** her designer's official files are in `brand/official/` (EPS, stacked and side by side, plus a 1000×1000 JPG). `scripts/make-logos.py` makes the app's SVGs in her website's colors (triangle #9fba9d, "Annie" #1e3218, script #597153; dark mode: cream lettering). The app icon and browser icon are the exact triangle, no words, on #1e3218. The sign-in shows the stacked logo; headers, loading and the Studio menu the side-by-side one | L |
| 9 | Numbering for circuits without a number in their file name | Only #01 and #02 are numbered | Shown by title and date | A |
| 10 | Equipment per move | Inferred from each card's equipment line | Marked "(check)" in the bank | A |
| 11 | Cues for Narrow Squat, Hammer Curl, Overhead Tricep Extensions, Squat - Curl | These four appear only in Paul's example set | Empty, with a "Cue needed" tag | A |
| 12 | Easier/harder modifications | Only "knees to scale" appears on the cards | Filled for Push-Up and Triceps Push-Up only | A |
| 13 | Which workouts clients see (build plan Q6) | "Past workouts would be nice for travel days" | Today's class (or the next one), Just for you, and the **2** most recent class workouts (Luke, Dec 9 2026; was 5; `config.recentClassWorkouts`). **Since Dec 2026 a setting:** "Clients can see upcoming workouts" (Settings → Admin): **This week by default** (Luke, Dec 9 2026; was Off), or Off | P |
| 18 | **Class days and time** (Schedule flags days without a class workout) | The monthly schedule lists weekday classes at 6:15 and 7:30 am | **Not assumed:** empty until a trainer sets them in Settings → Admin → Class schedule (Paul and Luke for now; Annie after the reveal) | P/A |
| 14 | Behavior after an interruption (build plan Q8) | Option A suggested | Pause and offer Resume | P |
| 15 | Annie's TV setup (build plan Q9) | Unknown: AirPlay, HDMI from a laptop, or the TV's own browser | The TV view works for any of the three. Must be tested on her actual TV. | P/L |
| 16 | Illustration style and variants | **Updated Dec 2026:** one house style (`docs/art-style.md`): keyframes that move smoothly, side or front view, a shared equipment set. The first six were redrawn in it. | Studio → Exercises → Pictures: Annie marks each "That's my version" / "Needs a change" with a note (saved on the server, tied to the picture's version: a redraw comes back as pending). Who sees what: A6 | A |
| 19 | **Who sees class workouts** (Luke, Dec 10 2026; **confirmed by Paul, Dec 11 2026**) | Annie runs the 6:15 Crew and the 7:30 Crew; clients may go to either, or both | **Everyone sees every class** by default (confirmed): every client sees every class's workouts, labeled with the class, and goes to whichever they like; workouts sent to one person stay theirs. Clients → Classes → "Class workouts" switches to **Only their own class** (the Dec 9 setup, people ticked per class), and the people ticked are kept either way | **A** (Paul and Luke until the reveal) |
| 17 | Default publish day | The monthly schedule lists weekday classes at 6:15 and 7:30 am | **Updated (Dec 7 2026):** none preselected; Today / Tomorrow / pick a date (see P13) | **P (pending)** |

## Decided for launch (from Luke's brief)

- **Sign-in:** each client gets an individual, expiring, one-use email invitation, then signs in with a verified email. Recovery is by email. No recovery keys. Google/Apple sign-in waits.
- **"Push" means "appears in the app."** No push notifications.
- **Haptics:** none at launch. We won't fake them or go native for them.
- **Video:** Annie uploads her own form videos from her iPhone (MP4/MOV, up to 300 MB each, 1 GB in total on the free plan), or pastes a YouTube or other https link. See "Annie's videos" below.
- **Completion tracking with a note, and "who finished today":** wait (see product-spec §Later).


## Proposals (not built; for Luke and Paul to decide)

### Annie's videos: public or private storage

Annie can upload her own form videos (built; Vercel Blob in Paul's project, 1 GB on Hobby).

- **Now: public, unguessable URLs.** Each file sits at a long random address (e.g. `videos/goblet-squat/k3J…22 characters….mp4`). Anyone with the exact link could watch it, but nobody can find or guess it. Fastest playback, and no extra cost.
- **Private (later, if wanted):** the API checks who's asking before handing out a short-lived link. Clients can still play it, but every view costs an extra request, and links expire mid-session.
- **Decide:** Annie and Paul. Are her form videos sensitive? Default: public and unguessable.

### Cleaning up replaced videos

Replacing or removing a video never deletes the old file, because published workouts may still point at it. Old files still count towards the 1 GB.

- **Proposal:** a "clean up videos" task (Paul asks Claude) that deletes only files that no exercise and no publication references. It always runs after a backup, and only with Paul's OK.
- **Not built yet.** Today the storage meter includes replaced files.

### Server video transcoding (later)

iPhones record HEVC by default, and some laptop browsers can't play it. Today:
- the upload screen suggests Settings → Camera → Formats → Most Compatible
- clients get "Open video" when their browser can't play the file

**Later option:** convert each upload to H.264 MP4 on a service such as Mux. It costs per minute of video; see `docs/roadmap.md` item 4.

### A public demo and an interest form

- **Public demo:** a read-only page (e.g. `/#/demo`) that runs one sample workout on the timer with the approved voice, no sign-in, no client data. Linked from Annie's website.
- **Interest form:** on Annie's website (or `/#/interest`): name, email, an optional note, and consent to be contacted. Saved as "Interested" in **Studio → Clients**. Annie reviews each one and taps **Invite**, which creates the normal one-use invite (a real email, so it follows the email rules).
- **Safety:** a public, rate-limited endpoint with a hidden honeypot field and Vercel Firewall rules; nothing is emailed automatically; people Annie declines are deleted after 90 days.
- **Needs:** Annie's OK on the wording, Paul's OK to send invite emails, and a decision on where the form lives (her website or the app).
