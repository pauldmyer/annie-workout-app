# Open decisions

Each item below is unconfirmed. Until it is settled, the prototype makes the choice configurable and labels it in the UI. Owner: **A** = Annie, **P** = Paul, **L** = Luke.

| # | Question | What the sources say | Prototype default | Owner |
| --- | --- | --- | --- | --- |
| 1 | What runs between sets? | Every card prints **"2:30 rest between sets."** Paul describes rest 15 · cardio 30 · rest 15 · run/carry 1:30 · recovery 1:45. | Copied cards keep 2:30. Format A/B use Paul's sequence, marked **Unconfirmed**. One tap switches preset (optionally for every set). | A/P |
| 2 | How does the last move lead into cardio (build plan Q1)? Is it the normal 15 s rest, or an extra 15 s? | Not specified | The block starts with its own Rest 0:15, which replaces the move's normal rest | A/P |
| 3 | What happens right after the core set (build plan Q2)? | "All workouts end with a timed 1 minute plank, then … 14 directed stretches at 30 s each." Cards show neither. | Rest 0:15 → Plank 1:00 → Stretch 1–14 for Format A/B. Copied cards have no closing block (one tap to add it). | A/P |
| 4 | The **names and order of the 14 stretches**. Is there any rest between them? | Missing from every source | "Stretch 1…14", no rests, shown as "Name needed" | A |
| 5 | Side switches: a spoken "Switch sides" halfway? (build plan Q7) | The cards say "switch at 22s" and "switch each round". Paul: "She usually calls out switch sides." | On-screen note only, no sound | A |
| 6 | What do "about 40 / 44 minutes" include? (build plan Q4) | Format A with transitions = 43:45. Format B = 44:45. A card as printed = 38:30. | Totals always come from compile() | P |
| 7 | Countdown style | Seconds Pro beeps for the last 3 s. The approved voice counts 10 (or 5). | **Updated Dec 4 2026 (Luke):** each client picks 10 / 5 / 3 s and Count or Beeps, also mid-workout. Default stays the approved spoken 10 s count until Annie picks a default. "Time." is no longer spoken. | A (default) |
| 8 | Annie's **logo file** | The newsletter uses a horizontal logo (triangle mark + "Annie · eats and exercises") | Text wordmark | L to supply the file |
| 9 | Numbering for circuits without a number in their file name | Only #01 and #02 are numbered | Shown by title and date | A |
| 10 | Equipment per move | Inferred from each card's equipment line | Marked "(check)" in the bank | A |
| 11 | Cues for Narrow Squat, Hammer Curl, Overhead Tricep Extensions, Squat - Curl | These four appear only in Paul's example set | Empty, with a "Cue needed" tag | A |
| 12 | Easier/harder modifications | Only "knees to scale" appears on the cards | Filled for Push-Up and Triceps Push-Up only | A |
| 13 | Which workouts clients see (build plan Q6) | "Past workouts would be nice for travel days" | Today's class (or the next one), Just for you, and the 5 most recent class workouts | P |
| 14 | Behaviour after an interruption (build plan Q8) | Option A suggested | Pause and offer Resume | P |
| 15 | Annie's TV setup (build plan Q9) | Unknown: AirPlay, HDMI from a laptop, or the TV's own browser | The TV view works for any of the three. Must be tested on her actual TV. | P/L |
| 16 | Illustration style and variants | Six concepts drawn | Annie marks each "That's my version" or "Needs a change" before the rest are drawn | A |
| 17 | Default publish day | The monthly schedule lists weekday classes at 6:15 and 7:30 am | Next weekday, with Today one tap away | A |

## Decided for launch (from Luke's brief)

- **Sign-in:** each client gets an individual, expiring, one-use email invitation, then signs in with a verified email. Recovery is by email. No recovery keys. Google/Apple sign-in waits.
- **"Push" means "appears in the app."** No push notifications.
- **Haptics:** none at launch. We won't fake them or go native for them.
- **Video uploads:** wait. Optional HTTPS demo links are supported now.
- **Completion tracking with a note, and "who finished today":** wait (see product-spec §Later).
