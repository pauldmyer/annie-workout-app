---
name: exercise-pictures
description: Draw, fix or redraw the moving exercise pictures in Annie's Workout App, in the one house style. Use when someone asks to "add pictures for the new exercises", says an exercise has no picture or shows a letter instead, or passes on Annie's "Needs a change" note about a picture. Covers researching the form, writing shared/art/<exercise-id>.json, the automated checks, the review sheets, and leaving every picture pending for Annie.
---

# Exercise pictures

Every exercise picture is a small data file, `shared/art/<exercise-id>.json`: 1–4 keyframes of joint positions that the app draws and moves smoothly. One house style for all of them, defined in **`docs/art-style.md`**. This skill draws new ones and redraws ones Annie asked to change.

If you're in a maintainer session with Paul, also follow "Maintainer mode" in `CLAUDE.md`: plain words, restate the request first, a new branch, a pull request, a preview link, and ship only when Paul says "ship it" (the `ship-a-change` skill). A brand-new move also needs its spoken name: the `new-exercise` skill runs this one and `exercise-voice` together, with one plan.

## Never

- **Never copy, trace or embed** any outside image, illustration, icon, video frame or anything from Setwise. Pictures are original pose data drawn by our renderer.
- **Never invent** a move, variant, cue or piece of equipment. Annie's bank entry is the source. If unsure what she teaches, ask (Paul, or Luke).
- **Never mark a picture approved**, and never write `artReview` into the bank or any stored data. Only Annie approves, in Studio → Exercises → Pictures. New and redrawn pictures are pending automatically.
- **Never change the style** for one picture: no new colors, line weights, proportions or grid. If a move can't be shown in the style, stop and ask Luke.
- Don't touch `public/timer/`, `reference/` or the voice files.

## Drawing new pictures

### 1. Find what needs a picture
```bash
npm run art:missing                      # by category, with Annie's cue, equipment and sides
```
Annie may have added exercises in the app that aren't in the repo's bank, so the tools can't see them yet. Get a backup (the `backup` skill) and copy them in first: `npm run bank:add -- <backup.json>` lists them, then `npm run bank:add -- <backup.json> "<name>" --apply` (the `new-exercise` skill, step 3). The picture file uses the app's id for the move. **Never invent their details:** if the cue is empty, you don't know how she teaches it, so ask.

### 2. Read, for each exercise
- `docs/art-style.md`: all of it, the first time in a session. Re-read §4 (views), §6 (equipment), §7 (sides) and §13 (the worked example) for each picture.
- Annie's entry (`shared/bank-imported.json`, or the backup): name, **cue**, category, primary and secondary muscles, **equipment** ("A / B" = either, "A + B" = both), sides ("alternating", "switch-each-round", "switch-midway"), easier/harder (don't draw those).
- The closest existing picture in `shared/art/` (same category or posture). Start from its spec, so similar moves look alike.

### 3. Research the body positions
Check the start, middle and end positions against **reputable references only**: ACE Exercise Library, NASM, ACSM, ExRx. Use web search if you have it. Look for joint angles, the stance, torso lean, depth, and where the weight is held. Don't look at, copy or trace their illustrations' shapes; you're only confirming the positions.
- **If a reference disagrees with Annie's cue, follow Annie** and write the difference in `reviewNotes`.
- Draw the **main version**, not easier/harder.
- Record what you checked in `references` (e.g. "ACE Exercise Library: Goblet Squat").

### 4. Write a spec in angles, and build it
Write a spec file in a scratch folder (never in the repo). It's a picture file whose keyframes can be in angles; the builder turns them into joint positions with exact bone lengths:
```json
{
  "exerciseId": "goblet-squat", "label": "Goblet Squat",
  "note": "One dumbbell held upright at the chest; hips sit straight down to about parallel, chest tall.",
  "sides": "both", "still": 1, "contacts": ["ft", "to", "ft2", "to2"],
  "gear": [{ "item": "dumbbell", "at": "ha", "angle": 90, "show": "side", "offset": [0, 3] }],
  "keys": [
    { "label": "Stand",  "root": { "joint": "ft", "at": [58, 104.5] }, "torso": -90, "thigh": 88, "shin": 92,  "upperArm": 80, "forearm": -70 },
    { "label": "Bottom", "root": { "joint": "ft", "at": [58, 104.5] }, "torso": -56, "thigh": 8,  "shin": 115, "upperArm": 75, "forearm": -65 }
  ],
  "reviewNotes": "…", "references": ["ACE Exercise Library: Goblet Squat"]
}
```
```bash
npm run art:build -- /path/to/scratch/*.json      # writes shared/art/<id>.json for each, and runs every check
npm run art:pose -- goblet-squat                    # an existing picture's angles, to copy or tweak
```
- Angles in degrees: 0 = right, 90 = down, 180 = left, −90 = up, each pointing **away from the body** (torso hip → shoulder, thigh hip → knee, shin knee → ankle, upperArm shoulder → elbow, forearm elbow → hand, foot ankle → toe, neck shoulder → head).
- `root`: a joint that's planted (`ft` at `[x, 104.5]` for a standing foot; `sh`/`hip` at y 102.5 lying down; `ha`).
- `reach`: `{ "ha": { "at": [x, y] } }` puts a hand or foot on a point (a dumbbell on the floor, the back foot of a lunge) and bends the elbow or knee the anatomical way.
- Leave the far limbs out when both sides do the same thing. Give them (`thigh2`, `shin2`, `upperArm2`, `forearm2`, or a `reach`) when they differ.
- Pick `view` (§4), `sides` (§7), `still` (the most telling keyframe), `contacts` (§8), `tempo` and `loop` (§5).
- Fix every check the builder prints, and build again.

### 5. Check
```bash
npm test          # every art file: schema, bones ±3%, contacts, joint ranges, grid, gear, Annie's equipment, the motion
```

### 6. Look at it, at the sizes the app uses
```bash
npm run art:review -- <id> <id> … --sizes app       # or --category <Category> --sizes app
```
Long sheets also come in parts (`<name>-part1.png`, three exercises each): Read **every part**, not just the whole sheet, which is too small to judge. Then **look at every picture**:
1. Does it match **Annie's cue**: depth, stance, grip, where the weight is? Is it the main version?
2. Is the motion natural: no sliding feet, popping elbows, or limbs swinging the wrong way? (The "Motion" panel overlays the in-between frames.)
3. Is the equipment right: the right kind, in the right hand, the grip shown correctly (side-on dumbbell = palms in; end-on = palms forward/back/up/down)?
4. Does it read at **40 px** and on the **dark timer** field?
5. Does it look like its neighbors in the same category?

Fix what's wrong (back to step 4) until you'd be happy for Annie to see it. Use `--size 300` to inspect details. If the style itself seems to be failing (many moves can't be shown clearly), stop and ask Luke.

### 7. Note what the picture can't show
If a pose can't fully show the variant (a grip, a rotation, a tempo like 21s, a pulse), handle it the documented way: the dumbbell's side-on/end-on view, or, sparingly, a `caption` (24 characters at most). Then say so in `reviewNotes` so Annie can judge. List these in your summary.

### 8. Finish
- `npm run check` and `npx playwright test` pass.
- The picture is **pending** for Annie. Don't touch reviews.
- Add a line to `CHANGELOG.md` ("Clients now see a moving picture for …").
- In a maintainer session: a branch, a pull request, the preview link, and tell Paul: "Annie can review the new pictures in Studio → Exercises → Pictures, and tap 'That's my version' or 'Needs a change'." Ship only after "ship it".

### Lessons from drawing Annie's bank (read before drawing)
- **Prefer the side view.** Use the front view only when the movement is out to the side (lateral lunge, sumo stance, jumping jacks, lateral raise). Face-on, legs crossing or bending toward the viewer read poorly, unless the crossing is the point: Annie asked for Curtsy Lunge face-on "so you can see the leg cross behind" (the crossing leg is listed in `behind`, its thigh drawn a little short).
- **Keep hands and dumbbells off the face.** Front-rack and overhead positions: put the hands at the front of the shoulders, or reach forward-up, so the head stays visible.
- **Straight arms overhead hide the head** from the side. Reach them forward-up (about −45°) unless the move is truly overhead (a press).
- **Out of reach:** if `art:build` says a hand or foot is out of reach, move the target a unit or two, or lower the hips. Bones never stretch.
- **A seated or face-on pose turns into a dark blob** (every limb the same color, overlapping): first try the side view. Russian Twist failed face-on twice (Annie: "terrible") and reads naturally from the side, like Boat Pose, with a caption for the side-to-side part. If it must stay face-on, give the limbs that only support `"light"`, keep the torso tall rather than side-bent, and give the moving hands a clear path with a pass-through middle keyframe.
- **Captions** sit centered above the figure (a corner if the figure gets in the way) and vanish under 60 px. Use one only when the pose truly can't show the variant.
- **A joint dips through the floor "in motion":** a bent arm whose hand passes from behind the shoulder to in front of it flips its elbow; go through a straight-arm keyframe instead. In a plank the hips are only a thigh-length up, so a knee driving under the body needs the hips raised a little in that keyframe.
- **A hand or foot sliding along the floor:** list it in `straight` so it travels in a line instead of swinging round the hip or shoulder.
- **A straight-ish limb with a 1–2° bend the wrong way** keeps that wrong side through the motion. Give "straight" arms a slight natural bend (forearm a few degrees forward).
- **A dumbbell keeps the same side toward the thumb in every keyframe.** A dumbbell flipped end for end looks identical in each still, but in motion it spins half a turn inside the fist (Annie: "not rotating naturally", four times). Keep its angle to the forearm the same (e.g. forearm angle − 90 in every keyframe); `npm test` now fails a flip over 150°.
- **"One hand always on the ground"** (shoulder taps, and any move where limbs take turns): put a keyframe with both down between the two lifts and use `"loop": "cycle"`. Going straight from one lifted to the other lifts both halfway in between.
- **Alternating moves show both turns** (dead bug, gorilla row): four keyframes in a `cycle`, rest → one side → rest → the other side.
- **Head-on** (looking at the figure from in front of its head, Plank Jacks): front view, torso pointing away (`"torso": -90`, `scale.torso` 0.4), straight arms down to the floor, legs short (`scale` ~0.4–0.5, per keyframe so they stay straight) and `light` so they don't merge with the arms.
- **Straight legs in a front-view plank or side plank:** work the hip height out from the line feet → shoulder → elbow on the floor (the front view's hip and shoulder corners sit 5.5 and 8 below the center line), and give each straight leg a 1–2° bend the side that doesn't cave in while it breathes.
- **"A or B" moves** (Bike or Run): draw each choice as its own move. The builder pairs them ("or"), and the timer shows both pictures side by side.
- **Equipment that leaves the hands** (a slammed med ball): `points` on the gear, one per keyframe; it lies on the floor in the keyframes that give a spot.
- In zsh, pass spec files with a glob (`…/*.json`), not a variable holding several paths.

## When Annie taps "Needs a change"

1. **Get her note.** Ask Paul to paste what Annie wrote under "What should change?" (Studio → Exercises → Pictures), or to download a backup (Studio → bottom of any page → *Download a backup*) and share the file:
   ```bash
   npm run art:notes -- /path/to/backup.json        # lists "Needs a change" pictures with Annie's notes (read-only)
   ```
   Never ask for passwords or keys, and never read production data any other way.
2. **Restate it** to Paul in plain words ("Annie wants the knees to go further forward in the Goblet Squat. Is that right?").
3. **Redraw** following steps 3–7: `npm run art:pose -- <id>` shows the current angles. Change only what Annie asked for, and keep everything else in the style.
4. **If the fix is in the renderer, not the picture** (Annie's note exposed an engine bug), fix the engine, then make sure the picture's own data changed too (a real correction to the pose, angle or gear), or its version stays the same and it stays hidden as "Needs a change". Check with `npm run art:notes -- <backup>`: it must list the picture under "Redrawn since Annie looked".
5. **Back to pending, automatically.** Her review is saved with the picture's version (a fingerprint of the drawing). Any change to the pose, gear or timing gives a new version, so the picture shows as "Redrawn since your last review" and clients see it again (it's no longer "Needs a change"). Changing only `note` or `reviewNotes` keeps the version, so that is **not** a redraw. Confirm with `npm run art:notes -- <backup>` if you have one, or check that `artVersion` changed on the review sheet ("v …").
6. Never mark it approved. Annie looks again in the app.

## Timer items (Run, Farmer Carry, Plank)

Timer block items can have a picture too (`docs/art-style.md` §7a): `shared/art/block-<name>.json` with `"blockItems": ["Run"]`. The timer matches the item's name. Forearm Plank Hold carries `"blockItems": ["Plank"]`. Don't draw the generic "Cardio" item (the timer shows a beating heart). The 8 different cool-down stretches are drawn (`block-childs-pose` … `block-standing-quad-stretch`, Dec 8 2026), from Luke's answers about how Annie does them; if Annie asks for a change, redraw as usual.

## Reference

| Command | What it does |
| --- | --- |
| `npm run art:missing` | Exercises without a picture, with cue and equipment |
| `npm run art:build -- <spec.json>` | Spec (angles) → `shared/art/<id>.json`, then the checks |
| `npm run art:pose -- <id>` | An existing picture's angles and bone lengths |
| `npm run art:review -- <ids> --sizes app` | Review sheet (HTML + PNG) in `art-review/` |
| `npm run art:notes -- <backup.json>` | Annie's picture reviews and notes from a backup |
| `npm test` | Every check on every picture |
