# Annie's Workout App

Annie builds a workout once. Her class runs it on the studio TV, and each client can run the same workout on an iPhone, iPad or laptop.

**Status:** design prototype (Cowork phase). All data is mock data kept in the browser's `localStorage`. There is no server, no accounts and no email. Nothing is sent anywhere. Read `HANDOFF.md` before starting the production build.

## Run it

Requires Node 22.12 or later (Node 24 is fine).

```bash
cd /Users/lukemyer/Documents/AnnieMyerWorkoutApp-V2
npm install
npm run dev
```

Then open <http://localhost:5173>.

To try it on an iPhone on the same Wi-Fi, use the "Network" address that `npm run dev` prints (for example `http://192.168.1.20:5173`). Audio needs a tap to start, which is iOS behaviour. Over plain `http`, iOS won't grant the screen wake lock. Production runs over HTTPS.

## Other commands

```bash
npm test               # Vitest (engine + compiler) and the original AnnieTimerReference tests
npm run typecheck
npm run build          # type-check + production bundle in dist/
```

## Using the prototype

A yellow bar at the top has **View as**. Switch between Annie (trainer) and a fictional client (Maya, Jordan, Priya, Tom, Rosa). **Reset** restores the starting data.

| Try this | Where |
| --- | --- |
| Copy a circuit, swap two moves, publish | Studio → Workouts → **#01 Back, Biceps & Legs** → tap a move → **Swap** → **Preview & publish** |
| Mixed section types | In the editor, each set has **Circuit (A B A B) / Straight sets (A A B B) / One pass (A B)** |
| Between-set and closing blocks | The **Then** rows under each set and at the end |
| Publish to one person | Preview & publish → **One person** |
| Client Today | View as Maya: the class workout plus **Just for you** |
| Solo timer | Today → **Start** |
| TV view | Studio → Published → **Run on TV** (`#/tv/<id>`). Space pauses, → skips, + adds 30 s |
| Role isolation | View as Jordan, then open `#/studio`, or a link to Maya's private workout |
| Illustration concepts | Studio → Exercises → **Movement illustration concepts** |

## Layout

```
src/
  domain/       types, Annie's bank (from her cards), circuits + Format A/B, compile() = the one source of timer steps
  timer/        engine.ts (TS port of the reference engine), voice.ts (adapter), useTimer.ts (React wiring)
  store.ts      PROTOTYPE data layer (localStorage) shaped like the production API, with role checks
  studio/       Annie's Studio: workouts home, editor, picker, preview & publish, bank, clients, art concepts
  client/       Today and workout detail
  player/       One timer for phone, tablet/laptop and TV
  ui/           icons, bottom sheet, movement illustrations
public/timer/   Approved voice + audio routing, byte-identical to AnnieTimerReference/dist
reference/annie-timer/   Read-only copy of the reference engine, voice, tests and render script
docs/           product spec, timing rules, open decisions, acceptance tests, sources
```
