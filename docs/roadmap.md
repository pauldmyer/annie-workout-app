# Roadmap (written down, not built)

Agreed next steps after the current build. Nothing here is built yet. Each item says when to start it.

## 1. A better exercise picture style

**Status (Dec 5 2026): built.** The style guide (`docs/art-style.md`), the renderer and checks, review sheets (`npm run art:review -- --all --sizes app`), and pictures for 121 of Annie's 122 exercises plus the Run and Farmer Carry timer items, all pending Annie's review. Windshield Wipers has none, by decision: no top-down view for one move; it shows its name and Annie's cue, and Annie may add a video (`docs/open-decisions.md` A8).

- **When:** after Annie's spreadsheet import (done) has been reviewed by Annie, so we draw only her real exercises.
- **What:** improve the start → end figures:
  - more keyframes where a move needs them (a lunge's step, a row's pull), not just start and end
  - clearer joints and equipment (dumbbell, kettlebell, bench, mat)
  - one written style guide, `docs/art-style.md`: grid, proportions, colors, line weights, camera angle and how equipment is drawn
- **Who sees them:** while we build, every picture except "Needs a change"; **at launch the setting switches to approved-only**, so no picture reaches clients until Annie marks it "That's my version" (HANDOFF.md → Launch checklist).
- **Then (done Dec 5–6 2026):** every exercise was drawn in the final style, and Luke's "Needs a change" notes were redrawn. Next: Annie's own review. The 14 stretches have names now but no cues; ask Annie how she teaches each before drawing them.

## 2. A Claude skill for pictures: `.claude/skills/exercise-pictures/SKILL.md`

**Status (Dec 5 2026): built** and used for every batch; MAINTAINING.md recipe 2 points to it.

- **When:** after item 1, once the style is final.
- **What it does, for each new exercise, in exactly the house style:**
  1. look up proper form from reputable sources online (and Annie's own cue)
  2. write the pose data file `shared/art/<exercise-id>.json`
  3. render a review sheet (the Pictures page, plus a screenshot)
  4. never ship a picture until Annie marks it **That's my version**
- Paul uses it from a Claude session: "Annie added new exercises without pictures, add pictures."

## 3. A public demo and an interest form on Annie's website

- **When:** when Annie wants new clients from her website.
- **What:** a read-only demo of one workout on the timer, and a form (name, email, note) that lands in Studio → Clients as "Interested", for Annie to review and invite. Details: `docs/open-decisions.md` → Proposals.

## 4. Server video transcoding

- **When:** only if Annie's iPhone videos (HEVC) won't play for clients on some laptops, even after the "Most Compatible" camera setting.
- **What:** convert each upload to H.264 MP4 on a service such as Mux (or a Vercel function with a transcoding API). It costs money per minute of video, so Paul approves first.

## 5. Upgrading Vercel to Pro

- **When:** only if
  - Annie starts charging (Hobby is for personal, non-commercial use), or
  - Luke needs his own seat (Hobby has one person), or
  - video storage outgrows 1 GB, or transfer outgrows 10 GB a month.
- **What:** about $20 a month per member (check Vercel's pricing page). Changing `VIDEO_LIMITS.quotaBytes` in `shared/video-limits.ts` raises the app's storage limit.

## 6. A Claude skill: "record voice for new exercises"

**Status (Dec 2026):** not a skill yet. `CLAUDE.md` → Maintainer mode → recipe 8 covers the same steps, and they were used for "clymers" (Dec 5) and the 14 stretches (Dec 6).

- **When:** once Annie starts adding exercises in the app (each new one says just "Start." until recorded).
- **What it does:**
  1. find bank exercises with no clip (the Voice check page lists them: Settings → Admin → Voice check)
  2. render "Start <name>." with `tools/render-names.py`: the same voice and settings as every other clip (Supertonic 3, F2, speed 1.03, the reference processing)
  3. show the Voice check page for listening
  4. take Annie's or Luke's approval before shipping, then update the pinned manifest hash in `scripts/check-voice.mjs`
- Paul uses it from a Claude session: "An exercise says just 'Start' instead of its name."
