---
name: exercise-voice
description: Record the timer's spoken names ("Start goblet squat.", "Or run.") in Annie's approved voice for Annie's Workout App. Use when an exercise says just "Start" in the timer, when Voice check lists a move with no clip, when a new exercise was added (after the new-exercise skill copies it in), or when a name is said wrong and needs new wording or a new take.
---

# Exercise voice

The timer says "Start <name>." when a move begins, and "Or <name>." for an "or" move. Every clip is a small WAV in `public/timer/names/`, made by one tool, `tools/render-names.py`, in **one voice only**: Annie's approved recording (Supertonic 3, style F2, speed 1.03, the same processing). Voice check (Studio → **Settings** → **Admin** → **Voice check**) plays every clip and lists moves that have none.

If you're with Paul (or Annie), follow "Maintainer mode" in `CLAUDE.md`: plain words, restate first, one plan, wait for "yes", then `ship-a-change`.

## Never

- **Never use any other voice**: no browser voice (`speechSynthesis`), no other model, style, speed or text-to-speech service, not even "for now". A move with no clip says just "Start" until its clip ships.
- **Never touch** `public/timer/voice.js`, `phone-audio.js`, `voice-track-time.js` or anything in `reference/` (`npm run check:voice` fails if they change).
- **Never re-render clips nobody asked about.** No `--all`. Render only the ids in the request.
- **Never ship a clip nobody has heard.** Annie or Luke listens on Voice check first (Paul can listen too, but before the reveal Annie can't, so it's Luke's or Paul's ear). Say so in the plan and the report.
- Don't download the model from the internet (Hugging Face is blocked here anyway). It comes from Paul's **Annie App** folder.

## 1. Set up the voice (once per workspace, about a minute)

```bash
bash tools/setup-voice.sh            # already set up? It checks the model and says "Same voice: …"
```

If it says the model is missing:
1. Bring the folder **Annie App → voice-model → supertonic-3** from Paul's laptop into this workspace with the desktop link's file tools (about 380 MB; stage the whole folder, keeping its `onnx/` and `voice_styles/` inside). If the laptop can't be reached, ask Paul to open the Claude desktop app on it (the laptop awake and online), and wait. Never ask him to email or upload it.
2. `bash tools/setup-voice.sh "<the staged supertonic-3 folder>"`

What it does: copies the model to `~/.cache/annie-voice/supertonic-3`, checks every file against `tools/voice-model.sha256` (the approved model, byte for byte), builds `~/.cache/annie-voice/venv` with the pinned packages (`tools/voice-requirements.txt`), and runs the **self-test**: it renders "Start goblet squat." in memory and compares it with the shipped clip (the same length, every sample within 4 of 32768; a different machine rounds a step or two differently, nothing more). It writes nothing to the repo.

**Go on only after "Same voice: …".** If it prints "NOT the same voice" or the model check fails, stop: render nothing, and tell Luke what it said.

## 2. Find what needs a clip

- Voice check's **Exercises with no clip** list (at the bottom of the page), on the live app or a trial version.
- In the repo: a move needs a clip if it's in `shared/bank-imported.json` and has no `public/timer/names/<id>.wav`. A move Annie made in the app isn't in the repo until the `new-exercise` skill copies it in (`npm run bank:add`); do that first, or the tool can't see it.

## 3. Check the wording

The tool says `Start <spoken>.` and `Or <spoken>.`, where `spoken` is, in order: `tools/voice-overrides.json` → `{"<id>": {"spoken": "…"}}`, the move's own `spoken`, or her name in lowercase.
- Say numbers and symbols as words: "21 Curls" → "twenty-one curls", "+" → "and", "TRX" → "T R X", "DB" → "dumbbell". Leave out brackets that aren't spoken ("Glute Bridge Hip Taps (wt on hip)" → "glute bridge hip taps").
- Change the wording in `tools/voice-overrides.json` (preferred) or the move's `spoken` in `shared/bank-imported.json`. **Never change Annie's name** for a move to fix how it's said.
- In the plan, tell Paul exactly what the timer will say: *"It will say: 'Start skater hops.' and, for an 'or' move, 'Or skater hops.'"*

## 4. Render

```bash
~/.cache/annie-voice/venv/bin/python tools/render-names.py --only <id> or-<id>     # each new move: both clips
```
- A different take of the same words (Annie or Luke didn't like it): add `"seed": <any other number>` for that id in `tools/voice-overrides.json`, and render `--only <id>` again.
- About half a minute for the first clip (loading the model), a second or two after that.
- Then update the pinned hash: `node scripts/check-voice.mjs` prints the new `names/manifest.json` hash as FAIL; put it in `NAMES_MANIFEST` in `scripts/check-voice.mjs`, and run it again until every line says `ok`.
- `git status`: only the new `public/timer/names/<id>.wav` files, `manifest.json`, `scripts/check-voice.mjs` (and `tools/voice-overrides.json` if you changed wording) should have changed. If any other clip changed, undo it (`git checkout -- public/timer/names/<that file>`) and render only what was asked.

## 5. Check, listen, ship

1. `npm run check`.
2. `ship-a-change` (from its step 3): commit `Voice: the timer now says "Start <name>." for <name>`, a line in `CHANGELOG.md`.
3. On the trial link: **Studio → Settings → Admin → Voice check**, tap **“Start …”** (then **“Or …”**), find the line ("Start skater hops."), tap **Play**. Ask: *"Please listen to 'Start skater hops.' and 'Or skater hops.' on Voice check. Do they sound right?"* (The trial version has the move because it's in the repo's bank now.)
4. Only after a yes from Luke (or Annie, after the reveal), and Paul's "ship it": merge.
5. Report in one line: *"The timer now says 'Start skater hops.' (live)."*

If they don't like it: new wording (step 3) or a new take (step 4, a new seed), and listen again. Three tries and still wrong: stop and ask Luke.
