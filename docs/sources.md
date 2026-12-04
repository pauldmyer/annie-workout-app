# Sources inspected (Cowork design phase, Dec 4 2026)

## Used

- **AnnieTimerReference**: `dist/engine.js`, `voice.js`, `phone-audio.js`, `voice-track-time.js` and `app.js`; `tests/*.cjs`; `tools/render-countdown.py`.
  - Copied read-only to `reference/annie-timer/`. The three runtime files are also copied byte-identical to `public/timer/`.
  - SHA-256 of the runtime files:
    - `voice.js` 7ec5a882…
    - `phone-audio.js` ac029ce7…
    - `voice-track-time.js` bbc1d6d8…
  - `app.js` was used only as a reference for behaviour and audio wiring (ported in `src/timer/useTimer.ts`). Its layout was not used.
- **Paul's forwards in Gmail**:
  - 6 forwards about Annie's newsletter, which come down to 4 distinct newsletters (the two duplicate pairs were merged), plus Paul's Dec 3 forward of the Nov 30 newsletter.
  - The workout cards are hosted images. They were read in the browser at full resolution and **not** downloaded into this repo:
    - #01 Back, Biceps & Legs
    - #02 Chest, Shoulders & Legs
    - Lower Back, Triceps & Glutes (Nov 2026)
    - Upper Back, Shoulders & Legs (Nov 2026)
    - Upper Back, Biceps & Quads 3×3
  - Also used: brand colours (#bad1c1 and #b3ccae in the emails, forest headers on the cards), class times (6:15 and 7:30 am, weekdays), and the "Good Form" demo links. The demo links are Flodesk tracking redirects, so they weren't followed.
- **Paul's questionnaire** (Google Doc): Format A/B, the between-set sequence, plank and 14 stretches, client needs, and the example set (Narrow Squat, Hammer Curl, Overhead Tricep Extensions, Squat - Curl).
- **Build plan** (Google Doc): open questions 1–10, all still unanswered.
- **Seconds Pro**: the App Store listing (intervals, sets/rounds, compound timers, per-interval colours, voice and music ducking). The YouTube walkthrough couldn't be loaded because of a rate limit, so it hasn't been reviewed.
- **Setwise** (read-only source; `.env*` and `.vercel` not opened). The live site showed its sign-in page, so nothing was viewed while signed in.
  - Borrowed as patterns only:
    - multi-select picker numbered in tap order, with inline create
    - ranked alias search
    - bottom sheet ↔ dialog, with the keyboard inset handled
    - fixed frame with one scroll region
    - `currentColor` art on one grid
    - idempotent mutation IDs, a single keys module, parse-on-read
  - No code, assets, bank or data were copied.

## Not opened

- `/Users/lukemyer/Documents/AnnieMyerWorkoutApp` (the old project)
- Any unrelated mail
