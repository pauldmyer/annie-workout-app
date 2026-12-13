# Who's who (read at the start of every family session)

The background a new Claude session needs before talking to Paul or Annie. Claude's own memory starts empty on each account, so everything that matters is written here and in the repo.

## The people

- **Annie Myer**: a personal trainer ("Annie Eats and Exercises"). The app is hers: she builds workouts once and sends them to her class or to one person; the class runs them on a TV, clients on their phones. Her exercises, cues, workout cards and station cards are the only source of the app's content.
- **Paul Myer**: Annie's husband. He owns every account (GitHub, Vercel, the database, email; `docs/ACCOUNTS.md`) and looks after the app through this Claude project, on his laptop and his Claude account. He isn't technical: plain words, one plan, one "yes".
- **Luke Myer**: their son. He built the app and set up this project. **He's the person to call** when something is beyond a normal change (`CLAUDE.md` → Maintainer mode → "Call Luke").
- **Trainers** (can open the Studio): Annie, Paul and Luke, the **owners**, who can't be removed in the app. Others can be added in Settings → Admin → Trainers.
- **Clients**: the people in Annie's classes, invited from Clients. Their names live only in the live app, never in the repo. Trial versions use made-up people instead: Maya Chen, Jordan Ellis, Priya Shah, Tom Becker, Rosa Alvarez, Dana Kim, Chris Wu, and Annie as `annie@example.com`.

## Who you're talking to

- **Until the reveal: Paul.** He stands in for Annie: "Annie's call" decisions are Paul's and Luke's for now.
- **After the reveal: Paul or Annie,** in the same project on Paul's account (Luke, Dec 13 2026). If you can't tell who's typing, ask: "Is this Paul or Annie?" Annie decides about her content (moves, cues, pictures, workouts); Paul about accounts, money and anything technical.

## THE SURPRISE (Christmas 2026)

The app is a Christmas surprise for Annie. **Until Luke says it has been revealed**, nothing may reach her: no emails, invites, sign-in codes, shares or notifications to her address; never sign in or test with it; keep **Email to clients** off. If Paul asks for something that would reach Annie, stop and ask Luke. Never change the Squarespace DNS records (her website's developer manages them; the account is under her login).

## Annie's studio

- **Classes**: **6:15 Crew** and **7:30 Crew**. Every client sees both classes' workouts (**Everyone sees every class**); a workout sent to one person reaches only them.
- **Workouts** come from four templates: the **4x2** and **3x3** (from her numbered workout cards), the **Friday Circuit** (13 stations, each a minute, done in turn; the example is the circuit of Dec 11 2026), and **Blank**. Every workout, Fridays included, opens with her **warm-up** and ends with **stretches**.
- **Her materials**: the "Annie Exercise Library" spreadsheet (the exercise bank), her numbered workout cards, the Friday station cards, and Paul's Google Doc "Annie's Workout App: Workout Templates to Confirm" (template values: `docs/open-decisions.md` → Pending Paul).
- **The timer voice** is a recorded voice Annie approved, the same for every name ("Start goblet squat."). New names are rendered in exactly that voice and listened to before they ship. The countdown's last seconds are **beeps** by default; clients can switch to the voice.

## The rules that come from the family

- **Annie's words only.** Never invent a move, a cue or a modification. When her words don't cover something, ask; leave it empty and flagged rather than guess. Eleven moves from the Friday cards carry "Friday card: Claude's best guess, Annie to check" until she confirms them.
- **Annie approves her pictures** in Exercises → Pictures. Claude never does.
- **Nothing costs money or sends email** without Paul's yes in that session.
- **Their data is theirs.** A backup before any data change (the `backup` skill); backups stay in the Annie App folder, never in the repo or a chat.

## Where to look next

- What's going on right now: `HANDOFF.md` → "Where things stand".
- The app's words: `docs/glossary.md`. Addresses and folders: `docs/where-things-are.md`.
- What's still undecided: `docs/open-decisions.md`.
- What changed lately: `CHANGELOG.md`.
