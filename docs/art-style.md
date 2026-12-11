# Exercise pictures: the style guide

Every exercise picture in Annie's app follows this page. It's the single source of truth for how a picture looks and moves. The numbers live in code (`shared/art-style.ts`), and the automated checks (`shared/art-check.ts`, run by `npm test`) enforce them. A picture that breaks this guide doesn't ship.

**What a picture is:** a small data file, `shared/art/<exercise-id>.json`, holding 1–4 **keyframes** (joint positions on a grid). The app draws the figure from those points and moves it smoothly between them. Nothing is a drawing or an image file. Every picture is original pose data drawn by our own renderer.

**Hard rules**
- Never copy, trace or embed an outside image, illustration, icon set or video frame. Never use anything from Setwise.
- Form comes from **Annie first**: her name, cue, category, muscles and equipment in the bank. Reputable references (ACE Exercise Library, NASM, ACSM, ExRx) are only for getting body positions right. If a reference disagrees with Annie's cue, follow Annie and say so in `reviewNotes`.
- Draw the **main version** of the move, not the easier or harder option.
- One house style for everything. If a move can't be shown in this style, say so in `reviewNotes` and ask Luke. Don't invent a new style.

## 1. Grid and coordinates

- The grid is **120 wide × 112 tall**. x grows to the right, y grows **down**.
- The **floor line** is drawn just below y = 108 (its top edge, `FLOOR_Y`). A joint touches the floor when its outline reaches y 108.
- Keep the figure roughly centered (hips around x 45–65). Everything, including equipment, must stay inside the grid.
- Joint names, side view:

| Joint | Name | Joint | Name |
| --- | --- | --- | --- |
| head center | `hd` (optional) | hip | `hip` |
| shoulder | `sh` | knee | `kn` / `kn2` |
| elbow | `el` / `el2` | ankle | `ft` / `ft2` |
| hand | `ha` / `ha2` | toe tip | `to` / `to2` (optional) |

- No suffix means the **near** (forest) limb. Suffix `2` means the **far** (sage) limb.
- **The color rule everywhere: dark = the working side.** From the side, the working side is drawn nearest the viewer, so near = dark and far = sage. Face-on, see §4.
- In the **front view**, `sh` and `hip` are the centers of the shoulders and pelvis. The renderer adds the shoulder width (±8) and hip width (±5.5) itself, as a slim tapered torso.

## 2. Proportions

Every figure is the same size. Bones must match these lengths within **±3%** in every keyframe. The motion in between keeps them exact (see §5).

| Bone | Length | Bone | Length |
| --- | --- | --- | --- |
| torso (hip → shoulder) | 25 | thigh (hip → knee) | 22 |
| neck (shoulder → head center) | 10 | shin (knee → ankle) | 22 |
| upper arm | 14 | foot (ankle → toe) | 7 |
| forearm | 13 | head radius | 6.5 |

- **Standing reference figure:** ankle y 104.5, knee ≈ 82.5, hip ≈ 60.5, shoulder ≈ 35.5, head center ≈ 25.5. Arms straight overhead reach about y 9.
- **On the floor:** a joint's center sits at `108 − its radius`. Ankle 104.5, toe 105.25, hand 105, knee 104, hip/shoulder 102.5, head 101.5.
- **Foreshortening** (a limb pointing at the viewer) is avoided. If a move truly needs it, set `foreshorten` (e.g. `{ "torso": 0.6 }`), explain why in `reviewNotes`, and the checks use the shorter length.

## 3. Colors and line weights

| Part | Color (CSS variable) | Light background | Timer, work (dark field) |
| --- | --- | --- | --- |
| Near-side limbs, torso, head | `--art-near` | forest `#1f2b1d` | `#f4f7f1` |
| Far-side limbs | `--art-far` | sage `#a3bd96` | sage |
| Equipment | `--art-iron` | `#3b4a37` | `#d5e3d0` |
| Floor line | `--art-floor` | `#c9d8c2` | white at 22% |
| Bench, wall | `--art-prop` | `#d5e3d0` | white at 16% |
| Mat | `--art-mat` | `#e2ecde` | white at 10% |
| Halo and joint dots | `--art-halo` | the background | the background |

- **Line weights:** torso 11, thigh 8, shin 7, upper arm 6.5, forearm 5.5, foot 5.5, hand circle r 3, head r 6.5, floor 2.4. All ends and joins are round. Limbs taper from thick (upper bone) to thin (lower bone).
- **Halo:** near-side limbs and all equipment get a 1.6-unit outline in the background color, so they read in front of the body. Far-side limbs have no halo.
- **Joint dots:** small light dots (r 1.15) on the near shoulder, elbow, hip and knee. They give the friendly, jointed-figure look and make each bend easy to read. **Below 60 px** (`SMALL_PX`: list thumbnails) the dots are left out, because they'd be sub-pixel specks.
- The figure has no face, hair or clothes. It's friendly and gender-neutral.
- **Layers, back to front:** floor and props → far-side equipment → far leg → far arm → torso and head → near leg → near arm → joint dots → near-side equipment → caption. (Face-on, the sage limbs come after the torso, beside it.)

## 3a. Readability at the sizes the app uses

Every picture is checked at these sizes (`APP_SIZES` in `shared/art-style.ts`, shown by `npm run art:review -- … --sizes app`):

| Where | Size (CSS px) | Background | Crop |
| --- | --- | --- | --- |
| Bank and picker lists | 40 | light `#f1f6ee` | the still pose, cropped to itself |
| Builder rows / See the moves | 44 / 72 | light | the whole motion (fixed, so a moving thumbnail never jumps) |
| Move sheet, Exercises | 150 | light | full grid |
| Timer, phone, rest | ≈146 × 136 | pale sage `#d9e6d3` | full grid |
| Timer, phone, work | ≈146 × 136 | forest (figure drawn light) | full grid |
| TV | 320 and up | forest | full grid |

What we found (Dec 2026):
- At 40 px the silhouette, the bends and the dumbbells read; the joint dots didn't, so they're left out below 60 px.
- A still thumbnail cropped to the whole motion showed a small figure; cropping a still to its own pose fills the tile. Moving thumbnails keep the whole-motion crop so they never change size.
- On the dark timer field and the TV, the light figure with its forest halo is crisp; the sage far limbs stay visible.
- Line weights are unchanged: thinner limbs vanished at 40 px in testing, and thicker ones merge the near and far limbs.

Look at the 40 px and the dark-timer versions of every new picture before anyone else sees it.

## 4. Views

- **Side view (the default).** The figure faces right (`facing: 1`). Use `-1` only when the move travels left, which should be rare.
- **Front view**, for moves a side view can't show: movement out to the side, or a side-lying body. For example: lateral raise, lateral lunge, jumping jacks, fire hydrant (seen from behind, drawn the same way), side plank, skaters, wood chops, plank jacks, windshield wipers.
- In the front view, `facing: 1` puts the forest limbs on the viewer's left. If the far limbs are left out, they mirror the near ones across the body's midline.
- **Front-view colors follow "dark = the working side":**
  - both sides do the same thing (`sides: "both"`: jumping jacks, lateral raise, plank jacks): **both sides forest**, each with its halo and joint dots
  - one side does the work (`sides: "one"` or `"alternating"`: side plank, fire hydrant, lateral lunge, single-arm moves): the working side forest, the other sage
- **Face-on drawing:** a slim tapered torso (outline 4). Both sides' limbs hang *beside* it, never behind: the working side forest, the other side sage with its own halo (or both forest, above). A limb that really passes behind the body or head (rare: a curtsy's leg, hands behind the head) is listed in `behind`: it loses its joint dots, and an arm behind the head gives the head a halo so the two don't merge.
- **Prefer the side view** when in doubt: face-on, limbs that bend toward or away from the viewer have to be drawn shorter (`scale` on that keyframe) and read less clearly. `scale` is also how a side view shows a knee lifting out toward the viewer (Fire Hydrant); keep it rare and say so in `reviewNotes`. Curtsy Lunge, for example, is drawn from the side with a caption.
- **Lying moves:** the head goes on the **left** when lying on the back (`facing: 1`, the body's front is up), and on the **right** when lying face down (`facing: 1`, the front is down).

## 5. Keyframes, motion and tempo

- **2–4 keyframes** per exercise: start, end, and a middle one only when the path matters (a lunge's lifted step, a row's pull). A hold uses **1 keyframe**; the app adds a slow breath (the torso rocks 1.6° about the hips over 4 s, while the hands and feet stay put).
- Each keyframe has a short `label` ("Stand", "Bottom", "Step back").
- **`loop`:** `pingpong` (0 → 1 → … → last → … → 0, the default) or `cycle` (0 → 1 → … → last → 0, for running, alternating sides or circles).
- **`pass: true`** marks a keyframe the figure passes through without pausing (the lifted foot in a lunge). The motion eases in and out between the other keyframes.
- **`tempo`:** seconds per rep. The default is **2.4 s**. Slow, controlled moves can use 3–4 s; quick cardio 1.2–1.6 s.
- **`still`:** the keyframe shown when the app shouldn't animate (reduced motion, non-moving lists). Pick the **most telling** position: the bottom of a squat, the top of a press or bridge, the pull of a row.
- **How the motion works** (`shared/art-pose.ts`): between keyframes the app turns **angles**, not points. The torso turns about whichever end stays put (the hips in a squat, the shoulders in a bridge). A hand or foot in the same place in both keyframes stays exactly there. Every other hand or foot swings around its shoulder or hip, and the elbow or knee is solved (two-bone IK), so bones never stretch. Nothing passes through the floor.
- Consecutive keyframes may not turn a bone more than 150°. Add a middle keyframe instead.

- **`light`** (`["leg", "leg2"]`): limbs that only hold the body still while others work are drawn light (sage) and behind the body, so the working limbs read: dark = the working side. No picture uses it now (a face-on Russian Twist tried it and still didn't read, so it's drawn from the side); keep it to moves where a clutter of same-colored limbs hides the movement.
- **`straight`** (`["ft"]`, `["ha", "ha2"]`): those hands or feet move in a straight line between keyframes (a foot sliding along the floor) instead of swinging round the hip or shoulder.

## 6. Equipment

Equipment is drawn once (`shared/art-shapes.ts`) and attached to a joint in every frame, so it can never drift from the hand.

| Item | `gear` entry | How it looks |
| --- | --- | --- |
| Dumbbell, side-on | `{ "item": "dumbbell", "at": "ha", "show": "side", "angle": 0 }` | Bar 11 long with two rounded plates (4 × 8.2). **Neutral grip (palms facing in) seen from the side.** `angle` 90 = upright (a goblet hold). |
| Dumbbell, end-on | `{ "item": "dumbbell", "at": "ha", "show": "end" }` | A round plate (r 4.3) with a light hub. **Palms forward, back, up or down:** the bar points at the viewer. |
| Kettlebell | `{ "item": "kettlebell", "at": "ha", "angle": 0 }` | A handle arc and a round bell (r 5.4) below the hand. `angle` 0 = hanging straight down; turn it with the arms in a swing. |
| On the hips | `"at": "hip"` | Rests on the front of the hip crease (a glute bridge). |
| Across the shoulders | `"at": "sh"` | Rests on the upper back (a good morning). |
| Med ball | `{ "item": "medball", "at": "ha" }` | A ball (r 6.2) with one seam line, held between the hands (the hand doesn't close over it). |
| TRX strap | `{ "item": "trx", "at": "ha", "anchor": [x, y] }` | A thin strap from the hand to its anchor point (a small dot), with a handle in the hand. One per hand. |
| Battle rope | `{ "item": "rope", "at": "ha", "anchor": [x, y] }` | A thick wavy rope from the hand to its anchor on the floor or wall. |
| Leg-extension attachment | `{ "item": "legext", "at": "ft", "anchor": [x, y] }` | A bench attachment (Quad Raises on Bench): a lever from the pivot (`anchor`, by the knee at the bench end) to a roller pad with a weight plate on the front of the shins. |
| Jump rope | `{ "item": "jumprope", "at": "ha", "behind": true, "points": [[x, y], …] }` | A thin rope from one hand through the far point of its loop (one per keyframe: over the head, under the feet) to the other hand. Face-on. |

- `angle` can be one number or one per keyframe, always written between −180 and 180. **Between keyframes equipment turns with whatever holds it:** its angle is interpolated relative to the holding forearm (or the torso, for gear resting on the body), the short way round, so a dumbbell stays fixed in the hand, as long as each keyframe holds it the same way round: keep the angle to the forearm the same in every keyframe (a dumbbell flipped end for end looks identical as a still but spins half a turn in the fist in motion; the checks fail a turn over 150° in the hand). `offset` nudges by at most 3 units. `along` (hand-held only, at most 6) slides the item along the forearm: one dumbbell held by one end in both hands hangs along the forearms (`"along": 5.5`). A far-side item (`ha2`) is drawn behind the body from the side, beside it face-on.
- `anchor` (`trx` and `rope` only, required for them) is a fixed point inside the grid; the strap or rope is redrawn to it every frame. Jump Rope and Bike aren't drawn: "Battle Rope / Jump Rope" and "Bike / Bodyweight" show the other choice.
- **Leaving the hands** (`points`, med ball only; Luke, Dec 11 2026: "the ball never leaves the hand"): one entry per keyframe, a spot where the ball lies on its own (slammed onto the floor: y = 101.8 touches it) or `null` = in the hands. Between keyframes it travels from the hands to the spot and back. Med Ball Slams is the example.
- **"A or B" moves** (`alternate`, Luke, Dec 11 2026): Bike or Run, Battle Rope or Jump Rope. Draw choice A as the move's picture and set `"alternate"` to choice B's `block-` picture (`block-run`, `block-jump-rope`). Lists and move sheets play A, then B, in turn (about 3 s each); the timer shows them side by side with "or", like Run or Farmer Carry.
- **Props** (fixed in the scene): `mat` (`x1`–`x2`, a soft strip on the floor), `bench` (`x1`–`x2`, pad top at y 85, optional `incline`), `wall` (`x`), `bike` (`x` = the crank's center; a stationary bike with seat, handlebar and flywheel, `BIKE` in `shared/art-style.ts`; the rider sits on the seat with each foot on the crank circle).
- **Equipment must match Annie's list.** Every item she lists must be shown. "A / B" (either works) needs at least one. Bodyweight needs nothing.
- **Grip is shown by how the dumbbell reads:** side-on = neutral grip, end-on = palms forward/back/up/down. This is how Curl vs Hammer Curl and Bent-Over Row vs Reverse-Grip Bent-Over Row differ. When that isn't enough, add a tiny `caption` (at most 24 characters, e.g. "palms up"). It's drawn centered above the figure if the figure never enters that spot during the loop (Luke, Dec 2026), else in the first clear one of four corner spots (top-left, top-right, mid-left, mid-right). It's left out below 60 px and in the cropped list thumbnails (40 and 72 px), which sit beside the move's name; a caption with no clear spot fails the checks. Use it sparingly.

## 7. Sides

| The move | `sides` | Show |
| --- | --- | --- |
| Both limbs work together (squat, row, press) | `both` | Both limbs. The far limb is a copy of the near one, 4.5 units behind it (side view), or a mirror (front view): leave `el2`/`ha2`/`kn2`/`ft2` out. |
| One side at a time, switching sides (single-arm row, split squat) | `one` | The **working side nearest the viewer**, in forest. |
| Alternating every rep (reverse lunge, renegade row, bicycle crunch) | `alternating` | **One side** only: the near (forest) limb does the move. Say "alternating" in `reviewNotes`. |

## 7a. Block items (timer pictures that aren't exercises)

- A picture can belong to a timer **block item** (between sets, closing) rather than an exercise. Its file is `shared/art/block-<name>.json` (`exerciseId: "block-run"`) and it lists the items it shows for: `"blockItems": ["Run"]`. The timer matches the item's name, case-insensitively.
- An exercise picture can serve a block item too. Forearm Plank Hold has `"blockItems": ["Plank"]`, so the closing Plank shows it.
- No figure for the generic **Cardio** item (the move changes each time): the timer shows a beating heart instead (`src/ui/HeartBeat.tsx`, Dec 8 2026). An item named "A or B" (**Run or Farmer Carry**) shows both pictures side by side with "or" between them.
- **The cool-down stretches** (Dec 8 2026): `block-childs-pose`, `block-cat-cow`, `block-straight-leg-up`, `block-leg-crossover`, `block-figure-4`, `block-runner-lunge`, `block-pull-back`, `block-standing-quad-stretch`. Annie's cues aren't written down, so they follow what Luke confirmed (lying hamstring stretch with the leg up; lying twist, knee across; lying figure 4 pulling the thigh in; runner lunge with the back knee down, then Pull Back shifting the hips back over the back knee with the front leg straight) and the common versions of the rest. Each is a hold (Cat Cow moves). Leg Crossover is the hardest to show from the side: a caption carries the twist.
- **Windshield Wipers** (Dec 8 2026, A8): front view as if from her feet, like Plank Jacks' head-on view: the torso lies away from us (`scale.torso` 0.6), arms out on the mat, the legs together swinging to each side (±45°), so it reads as a wiper. Straight up, the legs hide her head, as they would.
- **The warm-up moves** (Dec 8 2026): warm-up items carry their exercise's id, so they show that exercise's picture (no `blockItems` needed). Three were new to the bank and are drawn from Paul's descriptions, pending Annie: `walk-outs` (stand, hands down, walk out, high plank, and back), `front-lunge-twist` (side view; a caption carries the turn toward the front leg) and `cross-body-toe-touch` (kick up, opposite hand to the toes, both sides).
- Annie reviews block-item pictures on the same Pictures page ("Timer items"). Those reviews are stored on their own (`/api/art-reviews`) and included in the backup.

## 8. Contacts

- `contacts` lists the joints touching a surface in every keyframe, e.g. `["ft", "to", "ft2", "to2"]` for flat feet. A keyframe can override it (`"contacts": ["ft2", "to2"]` while one foot is lifted, `[]` in the air).
- `"hip@bench"` means resting on the bench pad, `"sh@wall"` against the wall, and a bare joint means the floor.
- Standing and floor moves must name their contacts. The checks fail any keyframe where nothing touches, unless it says `"contacts": []`.

## 9. Don't

- Don't trace, copy or "reference closely" any outside drawing, photo, video or icon. Don't use anything from Setwise.
- Don't add a move, cue, variant or piece of equipment Annie didn't write. If unsure what Annie teaches, ask.
- Don't draw the easier or harder version.
- Don't add faces, hair, clothes, shadows, gradients, text labels (except a rare `caption`) or new colors.
- Don't change bone lengths, line weights or the grid for one picture.
- Don't draw knees or elbows bending backwards, knees caving in (front view), or anything through the floor.
- Don't let equipment float: always attach it to a hand, the hips or the shoulders.
- Don't use more than 4 keyframes, or crossfade images.
- Don't mark a picture approved. Only Annie does that, in the app.

## 10. What the checks enforce

`npm test` runs `shared/art.test.ts` on every file in `shared/art/`. The review sheet prints the same results for each picture.
- the schema (fields, keyframe count, `still` index), the file name equals the exercise id, and that id is in Annie's bank
- every bone within ±3% of §2 in every keyframe, and through the whole motion
- the listed contacts touch the floor, bench or wall; every keyframe touches something unless it's marked in the air
- no knee or elbow bending backwards or folding tighter than 22°; no knee caving in on a front view
- every joint and piece of equipment inside the grid; nothing through the floor, in keyframes or in motion
- equipment attached to a hand, the hips or the shoulders, with any nudge ≤ 3; one angle per keyframe
- Annie's listed equipment shown
- no bone turning more than 150° between keyframes

The checks can't judge whether a picture **looks right**. That's what the review sheet is for.

## 11. Drafting with angles

Write poses the way a trainer describes them, and let the builder place the joints with exact bone lengths:

```bash
npm run art:build -- my-spec.json          # a whole picture spec (keyframes in angles) → shared/art/<id>.json + checks
npm run art:pose -- --build my-spec.json   # just keyframes from angles (to paste)
npm run art:pose -- goblet-squat           # an existing picture's angles and bone lengths, for edits
```

Angles are degrees on the grid: 0 = right, 90 = down, 180 = left, −90 = up. Each points away from the body: torso hip → shoulder, thigh hip → knee, shin knee → ankle, upperArm shoulder → elbow, forearm elbow → hand. Start from a planted joint (`"root": { "joint": "ft", "at": [58, 104.5] }`), or use `reach` to put a hand or foot on a point (a dumbbell on the floor, a foot behind) and let the builder bend the elbow or knee the anatomical way. The comment at the top of `scripts/art/pose.ts` documents the spec format.

## 12. Reviewing

```bash
npm run art:review -- goblet-squat bent-over-row   # these exercises
npm run art:review -- --category Squat             # one of Annie's categories
npm run art:review -- --all                        # one sheet per category
npm run art:review -- goblet-squat --size 300      # bigger, to inspect details
npm run art:review -- --category Squat --sizes app # plus every size the app uses (always, for a batch)
```

Sheets go to `art-review/` (git-ignored) as `.html` (animated) and `.png`. Each row shows the name, Annie's cue, the equipment, the view, every keyframe (the still outlined), a "motion" panel with the in-between frames overlaid, a live preview, the notes, and the check results.

Look at every picture yourself before anyone else does. Check:
1. Does it match **Annie's cue**? (depth, stance, grip, where the weight is)
2. Is it the **main version**?
3. Does the motion look natural, with no sliding feet or popping elbows?
4. Is the equipment readable, in the right hand, and the right kind?
5. Does it read at **40 px** and on the **dark timer** (`--sizes app`)?

**Annie's review** (Studio → Exercises → Pictures): "That's my version" (approved) or "Needs a change", plus a note. Her review is saved with the picture's **version**, a fingerprint of the drawing (`shared/art-registry.ts`). When a picture is redrawn, its version changes and it comes back to her as pending, with her old note shown. Rewording `note` or `reviewNotes` doesn't change the version.

**Who sees a picture:** `ART_CLIENT_VISIBILITY` in `shared/art-review.ts`. While we build it's `all-except-changes-requested`: clients and the class TV see every picture except the ones Annie marked "Needs a change". **At launch it switches to `approved-only`** (HANDOFF.md → Launch checklist; `docs/open-decisions.md` → A6).

## 13. A worked example: Goblet Squat

Annie: *"DB at the chest, sit straight down, chest tall."* Category Squat. Quads (+ glutes). Dumbbells.

1. **View and sides:** a squat is up and down, so a side view. Both legs work together, so `sides: "both"`, and the far leg is left out (drawn 4.5 behind).
2. **Keyframes:** "Stand" and "Bottom"; the path is a straight sit, so no middle keyframe. `still: 1` (the bottom tells the story).
3. **Angles** (checked against ACE's goblet squat; Annie's cue wins on "chest tall"):
   ```json
   { "label": "Stand",  "root": { "joint": "ft", "at": [58, 104.5] }, "shin": 92,  "thigh": 88, "torso": -90, "upperArm": 80, "forearm": -70 }
   { "label": "Bottom", "root": { "joint": "ft", "at": [58, 104.5] }, "shin": 115, "thigh": 8,  "torso": -56, "upperArm": 75, "forearm": -65 }
   ```
   The shins lean 25° forward, the thighs reach about parallel, and the torso is 34° from upright (chest tall). The elbows drop inside the knees.
4. **Equipment:** one dumbbell held upright at the chest: `{ "item": "dumbbell", "at": "ha", "angle": 90, "show": "side", "offset": [0, 3] }`. The offset lets the hands cup the top plate.
5. **Contacts:** `["ft", "to", "ft2", "to2"]`: heels and toes down in both keyframes.
6. **Notes:** `reviewNotes`: "Annie's cue doesn't give a depth; drawn to thighs about parallel with the heels down." `references`: the sources checked.
7. `npm test`, then `npm run art:review -- goblet-squat`. Look at it: the knees track forward, the heels stay down, the dumbbell stays at the chest, and it reads at thumbnail size. Fix anything off, then it waits for Annie as pending.
