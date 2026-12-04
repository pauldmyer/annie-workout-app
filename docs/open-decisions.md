# Open decisions

Each item below is unconfirmed. Until it is settled, the app makes the choice configurable and labels it in the UI ("Unconfirmed"). Owner: **A** = Annie, **P** = Paul, **L** = Luke.

## Pending Paul: "Annie's Workout App: Workout Templates to Confirm"

Defaults from Luke and Paul's call, used until Paul fills in the Google Doc. **Every value is in `shared/template-defaults.ts`**: when Paul answers, change that file only, run `npm test`, and update the pinned totals in `shared/templates.test.ts` if they move.

| # | Question for Paul | Default now | Where in `template-defaults.ts` |
| --- | --- | --- | --- |
| P1 | Between sets in the 4x2 and 3x3: order and length of each item | Rest 0:15 · Cardio 0:30 · Rest 0:15 · Run or Farmer Carry 1:30 · Break 1:30 (4:00), after sets 1–3, replacing the set's last rest | `BETWEEN_SETS` |
| P2 | The 4x2 / 3x3 closing: plank length; straight from the last core move? | Plank 1:00, then the stretches, no rest before or between | `CLOSING_PLANK_AND_STRETCH`, `STRETCHES` |
| P3 | Names, order and length of the 14 stretches; any rest between them? | "Stretch 1–14", 0:30 each, no rests ("Name needed from Annie") | `STRETCHES` |
| P4 | 4x2 layout | Sets 1–3: 4 moves, 2× through; core: 4 moves, 2×; 45/15 → **51:00** | `TEMPLATES['4x2']` |
| P5 | 3x3 layout, and the core set: 3 or 4 moves? (the 3x3 card prints 3) | Sets 1–3: 3 moves, 3×; core: 4 moves, 2× → **54:00**. The example keeps the card's 3 and is flagged | `TEMPLATES['3x3']`, `EXAMPLES['3x3'].coreFlag` |
| P6 | Friday Circuit: number of stations, work/switch per round | 13 stations; rounds 1–2: 1:00 / 0:15; round 3 (lightning): 0:30 / 0:10 → **47:30** | `FRIDAY_CIRCUIT.stations`, `.rounds` |
| P7 | Friday Circuit: what runs between rounds; does it end with a plank too? | Run 1:30 · Break 2:00 after rounds 1 and 2; closing = stretches only → **54:30** with them | `FRIDAY_CIRCUIT.betweenRounds`, `.closingPlank` |
| P8 | Is the 4x2 example right? (card #01 with the 4x2 blocks, not its printed 2:30) | Card #01 + 4x2 blocks, noted in the draft | `EXAMPLES['4x2']` |
| P9 | "That's halfway" in block items (cardio, run/carry, plank, stretches)? | Off | `TIMER_DEFAULTS.halfway.inBlocks` |
| P10 | Countdown default for a new device | 3 s, spoken Count | `TIMER_DEFAULTS.countdownSeconds`, `.countdownStyle` |
| P11 | "That's halfway" on at all; skip rules | On; skip under 10 s or within 1.5 s of the countdown | `TIMER_DEFAULTS.halfway` |
| P12 | Default work / rest | 45 s / 15 s | `DEFAULT_WORK_SECONDS`, `DEFAULT_REST_SECONDS` |
| P13 | Default publish day | Tomorrow, weekends included | `PUBLISH_DEFAULTS.daysAhead` |
| P14 | Past workouts: the exact dates of card #02 (shown as "mid-October 2026") and Lower Back, Triceps & Glutes ("early November 2026") | Oct 15 and Nov 2, both marked approximate | `server/seed.ts` → `PAST_CARDS` |

## Earlier questions

| # | Question | What the sources say | Prototype default | Owner |
| --- | --- | --- | --- | --- |
| 1 | What runs between sets? | Every card prints **"2:30 rest between sets."** Paul describes rest 15 · cardio 30 · rest 15 · run/carry 1:30 · recovery 1:45. | **Updated after Luke & Paul's call:** 4x2 and 3x3 use Rest 0:15 · Cardio 0:30 · Rest 0:15 · Run or Farmer Carry 1:30 · **Break 1:30**, marked **Unconfirmed** (see P1). Cards as printed keep 2:30. | **P (pending)** |
| 2 | How does the last move lead into cardio (build plan Q1)? Is it the normal 15 s rest, or an extra 15 s? | Not specified | The block starts with its own Rest 0:15, which replaces the move's normal rest (see P1) | **P (pending)** |
| 3 | What happens right after the core set (build plan Q2)? | "All workouts end with a timed 1 minute plank, then … 14 directed stretches at 30 s each." | **Updated:** straight from the last core move into Plank 1:00, then Stretch 1–14, no rests (see P2). The Friday Circuit ends with stretches only (P7). | **P (pending)** |
| 4 | The **names and order of the 14 stretches**. Is there any rest between them? | Missing from every source | "Stretch 1…14", no rests, shown as "Name needed" | A |
| 5 | Side switches: a spoken "Switch sides" halfway? (build plan Q7) | The cards say "switch at 22s" and "switch each round". Paul: "She usually calls out switch sides." | On-screen note only, no sound | A |
| 6 | What do "about 40 / 44 minutes" include? (build plan Q4) | Superseded by the call's templates: 4x2 = 51:00, 3x3 = 54:00, Friday Circuit = 47:30 + 7:00 of stretches. A card as printed = 38:30. | Totals always come from compile() and are pinned in `shared/templates.test.ts` | P |
| 7 | Countdown style | Seconds Pro beeps for the last 3 s. The approved voice counts 10 (or 5). | Each client picks 10 / 5 / 3 s and Count or Beeps, also mid-workout. **Default: 3 s Count** (see P10). "Time." is no longer spoken. | **P (pending)** |
| 8 | Annie's **logo file** | The newsletter uses a horizontal logo (triangle mark + "Annie · eats and exercises") | Text wordmark | L to supply the file |
| 9 | Numbering for circuits without a number in their file name | Only #01 and #02 are numbered | Shown by title and date | A |
| 10 | Equipment per move | Inferred from each card's equipment line | Marked "(check)" in the bank | A |
| 11 | Cues for Narrow Squat, Hammer Curl, Overhead Tricep Extensions, Squat - Curl | These four appear only in Paul's example set | Empty, with a "Cue needed" tag | A |
| 12 | Easier/harder modifications | Only "knees to scale" appears on the cards | Filled for Push-Up and Triceps Push-Up only | A |
| 13 | Which workouts clients see (build plan Q6) | "Past workouts would be nice for travel days" | Today's class (or the next one), Just for you, and the 5 most recent class workouts | P |
| 14 | Behaviour after an interruption (build plan Q8) | Option A suggested | Pause and offer Resume | P |
| 15 | Annie's TV setup (build plan Q9) | Unknown: AirPlay, HDMI from a laptop, or the TV's own browser | The TV view works for any of the three. Must be tested on her actual TV. | P/L |
| 16 | Illustration style and variants | Six drawn, now data files in `shared/art/` | Studio → Exercises → Pictures: Annie marks each "That's my version" / "Needs a change" (saved on the server); moves without one are listed | A |
| 17 | Default publish day | The monthly schedule lists weekday classes at 6:15 and 7:30 am | **Updated:** tomorrow, weekends included (Today / Tomorrow / pick a date) (see P13) | **P (pending)** |

## Decided for launch (from Luke's brief)

- **Sign-in:** each client gets an individual, expiring, one-use email invitation, then signs in with a verified email. Recovery is by email. No recovery keys. Google/Apple sign-in waits.
- **"Push" means "appears in the app."** No push notifications.
- **Haptics:** none at launch. We won't fake them or go native for them.
- **Video uploads:** wait. Demo links (YouTube or any https video, including one of Annie) are supported now; see the proposal below.
- **Completion tracking with a note, and "who finished today":** wait (see product-spec §Later).


## Proposals (not built; for Luke and Paul to decide)

### Uploading Annie's own videos

Today Annie pastes a link (YouTube, or any https video). The editor shows a disabled "Upload a video (coming soon)" next to the link field.

- **Storage:** a Vercel Blob store inside Paul's Vercel project (no new vendor, billed with Vercel). Upload goes straight from Annie's phone to Blob with a short-lived, trainer-only upload token issued by `/api`, so videos never pass through the function.
- **Access:** unguessable URLs per video, or private blobs served through `/api` with the same visibility rules as workouts. Private costs more requests; unguessable URLs are simpler. Decide with Luke.
- **Size limits:** clips of up to 60–90 s; reject anything over 50 MB before upload; one video per exercise (replacing deletes the old one).
- **Compression on the phone:** re-encode in the browser before upload (WebCodecs H.264, 720p, about 2.5 Mbit/s, so about 20 MB per minute), with a progress bar. If the browser can't, upload the original if it is under the limit, otherwise ask Annie to trim it.
- **Cost (estimate, confirm on Vercel's pricing page):** about 60 clips × 20 MB ≈ 1.2 GB stored. Viewing is the main cost: each "Watch how" streams one clip (about 10–20 MB), so 10 clients watching 4 clips a week ≈ 2–3 GB a month. Expected to stay within a few dollars a month on Pro, but set a Blob spend alert first.
- **Needs from Paul:** a go-ahead to add Blob to his project and a spend limit.

### A public demo and an interest form

- **Public demo:** a read-only page (e.g. `/#/demo`) that runs one sample workout on the timer with the approved voice, no sign-in, no client data. Linked from Annie's website.
- **Interest form:** on Annie's website (or `/#/interest`): name, email, an optional note, and consent to be contacted. Saved as "Interested" in **Studio → Clients**. Annie reviews each one and taps **Invite**, which creates the normal one-use invite (a real email, so it follows the email rules).
- **Safety:** a public, rate-limited endpoint with a hidden honeypot field and Vercel Firewall rules; nothing is emailed automatically; people Annie declines are deleted after 90 days.
- **Needs:** Annie's OK on the wording, Paul's OK to send invite emails, and a decision on where the form lives (her website or the app).
