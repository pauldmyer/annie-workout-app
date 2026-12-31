# Product & design spec

## The job

Today Annie juggles three tools:
- She builds a workout (with Claude) and turns it into an emailed image or a whiteboard.
- She programs Seconds Pro by hand for the class TV.
- She sends clients a separate timer link.

This app replaces all three. **Annie builds a workout once. It runs on the class TV, and the same workout runs on each client's phone.** The class is 6–8 people, plus clients who are traveling or training remotely.

Success at launch:
- Annie can copy a circuit, swap two moves and send it in **under 3 minutes**, without coaching. The path is 11 taps (no day is preselected, so picking one is a tap, and the 4x2 tile asks "example or empty"; it was 9 before Dec 2026).
- A client can start a workout unaided: open the Home Screen icon, tap Start.
- The timer runs hands-free with the approved voice, shows the next move during rest, and keeps running if Wi-Fi drops.
- It looks like Annie: calm, polished, sage and forest green, her names, her logo.

## Two separate experiences

### Annie's Studio (trainer only)

The tabs, in order: **Schedule, Workouts, Exercises, Clients, Settings** (a bottom bar on phones, five tabs that fit an iPhone SE at 44 px; a side nav from 960 px). The Studio still opens on Workouts.

**Words (Dec 2026).** The Studio talks *to* the trainer who's signed in: "Your studio", "your moves", "your other devices", "your clients" (it may be Annie, Paul or Luke). Clients still see "Annie" where it means her ("From Annie", "— Annie", "Contact Annie"). In the UI: **Send** (not Publish): "Preview & send", "Send to class" or "Send to Maya" (first name), "Sent", "Send again"; **Take it down** (not Unpublish), "Taken down"; a workout's size is its number of different moves ("27 moves", not "53 work intervals"). API routes and data fields keep their names (`/publish`, `unpublish`, `Publication`). Nothing behind the scenes shows: no version numbers, ids, file or docs paths, service names (Vercel, Upstash, Resend, `TRAINER_EMAILS`), example card notes or "Unconfirmed" tags (those stay in the data and docs; the dev bar lists a draft's pending values, never production).

**Schedule** (what runs on which day; `src/studio/Schedule.tsx`, grouping and flags in `shared/schedule.ts`)
- **Week** (the default on phones): an agenda Sunday → Saturday, today highlighted, past days dimmed but shown, Previous / **Today** / Next. Each day lists its publications as cards: title, total time, audience ("Class" chip or the client's name) and status (Live / Unpublished).
- **Month** (the default from 960 px): a month grid with compact cards (dots and a count on phones). Tapping a day opens it in the week agenda.
- **Filter:** All / Class / one client. The view and the filter are remembered on the device.
- **A workout's actions** (a bottom sheet on phones, a dialog on a computer): **Preview** (exactly what the timer runs), **Run on TV**, **Move to** another day, **Copy to that day** ("Send again" with the day filled in), **Edit as a new workout** (a new draft; the sent snapshot never changes), **Save as template** (Dec 10 2026; see Builder) and **Take it down** (asks first, and says whether anyone has started it yet).
- Cards: the title, then one quiet line ("Class · 39 min"); "Taken down" shows as a warning label. A week with nothing in it shows a friendly empty state.
- **Move:** the same publication (same id, same frozen snapshot) on a new day. The day is stored next to the write-once document, like its status (`aw:v1:pub:<id>:date`), and the indexes are updated; the document is never rewritten. A session already running keeps its snapshot; clients' Today and their offline copy (same id) show the new day on their next load; no email is sent. Idempotent on a key (a replayed request can't undo an Undo); never into the past; live workouts only. Not "publish again + unpublish", which would leave a second id, an unpublished leftover in clients' offline copies and Past workouts, and no clean Undo.
- **Desktop:** drag a card to another day (from today on) to move it, with an **Undo** toast. Keyboard and touch use the sheet's Move.
- **"+ Schedule"** on every day from today on: pick a draft (→ Preview & send), a past workout (→ Send again) or a template (→ the builder); the day is filled in. Never a day in the past.
- **Class days** (Settings → Admin → **Class days**: the days the classes meet; empty until set): a class day from today on without a live class workout shows "Wed: no class workout yet" with a "+ Schedule" shortcut (an outlined day in the month). With two or more classes, each class's chip and time shows on class days, and the day stays flagged ("nothing yet for the 7 am class") until every class has a workout.
- **Classes** (Clients → **Classes**, Dec 9 2026: Annie's 6 am and 7 am classes). **Class workouts** (Dec 10 2026, `AppSettings.classWorkouts`; open decision #19): **Everyone sees every class** (the default) shows every client every class's workouts, each labeled with its class, today's in class order (`classTime`), and hides the people boxes, the invite form's class chips and each client's class line; workouts sent to one person stay theirs alone. **Only their own class** is the setup below; the people ticked are kept either way, so switching back restores them. Each class has a name, an optional time and its people (`AppSettings.classes`: `{ id, name, time, memberIds }`); someone can be in several. Until it's saved once there is one class with everyone in it, as before. A class workout's audience is `{ type: 'class', classIds? }`: the classes it's for, none meaning every class (every older workout). Preview & send shows a chip per class (all ticked to start; "Send to 7 am class", "Send to both classes"). The server shows a client only the class workouts of the classes they're in (`shared/classes.ts` → `seesClassWorkout`); someone in no class sees only what's sent just to them. Labels read "Class" with one class, the class names with two or more ("6 am class & 7 am class"), "All classes" for every one of three or more. Each client row on Clients lists their classes ("In no class" if none). The invite form has a chip per class, so a new person joins their class as they're invited (none ticked means no class). Schedule's filters gain **All classes** plus a chip per class (a class's own workouts and those sent to every class). **Send again** and **Copy to that day** start from the original audience (the same classes, or the same person). A client's Today says which class ("Today's 7 am class"). Removing a class warns, before Save, about upcoming workouts sent only to it (they'd reach nobody).

**Build** (the Studio's start page, the tab once called Workouts; Luke, Dec 8 2026), in this order. What runs when is Schedule's job, so there is no "Next up" here.
- **Start from a template:** four tiles, 2×2 on a phone and one row from 720 px: **4x2**, **3x3**, **Friday Circuit** and **Custom** (the blank template), each with its length (not Custom) and an outline ("3 sets · 4 moves · 2× + core", "13 stations · 3 rounds", "Your own sets and timing"). A tile with an example (4x2, 3x3) opens a sheet: **Start with an example** (one of her cards in that template, named) or **Start empty**. The Friday Circuit and Custom have no example and start at once. Each creates a draft and opens the builder. Layouts and times are in `shared/template-defaults.ts`; `docs/timing-rules.md` §Templates.
- **Your templates** (Dec 10 2026), right after the four tiles: the trainer's own, saved with **Save as template** (the builder, a past workout, or a workout's actions on Schedule). Each tile has its name, its length (as if its sets were filled, like the built-in tiles) and an outline ("4 sets · 16 moves"). Tapping one starts a **new draft**, a copy with new ids, titled with the template's name ("Started from your template “…”"). **⋯** renames it or deletes it (no "are you sure?": "Deleted “…” · Undo"). Until there are any, one line says where they come from. Stored on the server, trainer only (`MyTemplate` in `shared/schema.ts`, `/api/templates`), and in Download a backup. A template is copied, never linked: renaming or deleting it never changes a draft or a sent workout made from it.
- **Copy last class** (when there is one): an editable copy of the latest class workout dated today or earlier, in the builder.
- **Paste from Claude** (Dec 9 2026; at the bottom): paste the code (or the whole link) Claude made, and it opens like the link would. An **Open in app link** (`#/studio/from-claude/<code>`, trainers only; `docs/family-project-plan.md` §7, `shared/claude-link.ts`) opens a workout as a **new draft** in the builder, with "From Claude: check this workout" at the top and the class (or person) and day chosen on Preview & send (remembered on that device), or a new exercise in the **new-move form** on Exercises. Nothing is sent or saved until Send or Save. A move the link names that isn't in the bank is a "Not found: “…”" row (`MoveRef.missing`) with **Pick a move**; Preview & send won't send until it's picked, and the server refuses to publish a move that isn't in the bank.
- **In progress:** drafts (unpublished work, and workouts changed since they were sent), only when there are any, newest first. Each shows how filled-in it is ("3 of 4 sets filled", "5 of 13 stations filled", "Every set filled"), when it was last edited, and whether it was sent before. **⋯** renames it or deletes it (asks first; what was sent stays on the schedule). Drafts sync across devices.
- **Reuse a past workout:** a search box (title, muscle group, exercise or template) over everything sent; the three most recent when empty, up to six matches when typing. **Use again** opens an editable copy in the builder ("Copied from …"). Then **See all past workouts** (`#/studio/past`): everything sent, newest first, each with **every date it was sent for, with its audience**; search; filter by template and by date (This week, Last week, This month, Last month, a custom range). Any one opens a read-only preview with **Send again** (asks only for the audience and day, then sends the same frozen workout as a new publication), **Edit a copy** (a new draft), **Save as template** (Dec 10 2026; see Builder) and **Run on TV**. Her five cards are seeded as past class workouts, dated by their newsletters (two dates marked approximate).

**Builder**
- **Top bar:** the back arrow and the workout's name, which gets the full width and wraps to a second line (Return finishes editing). **Preview & send** sits in the bar on a laptop, and in a sticky bar at the bottom of a phone (with the total), above the safe area.
- **Save as template** (Dec 10 2026; Luke: easy to find, not behind a ⋯): a visible pill in the summary strip, beside the Work/Rest chip (at 390 px it wraps to the strip's second line, with the equipment after it). The same button is on a **past workout** (beside Send again, Edit a copy, Run on TV) and in a workout's **actions on Schedule** (beside Preview and Run on TV). All three open one naming sheet (`src/studio/SaveTemplate.tsx`): a name (the workout's title to start with) and **Save template**, then "**Saved.** Find it on Build → Your templates." with **Open Build**. It saves the structure: the sets and their moves, how they run, every timing, the blocks between sets and rounds, the warm-up and the stretches. Not the day or who it goes to, and nothing about the draft. From a sent workout it's built from the workout as it was sent (`Publication.source`, the copy Edit a copy uses); one without it shows the button disabled with a short reason. Changing the workout afterwards doesn't change the template (`shared/builder-tools.ts` → `templateFrom`, `draftFrom`).
- A summary strip: the live total, the number of different moves ("27 moves"), the default *Work 45s · Rest 15s* (tap to change) and the equipment. Under it, where the draft came from ("Started from the 4x2 example", "Copied from …").
- **Sets fold to one line:** "Set 1 · Circuit 2× · 4 moves · 7:45" with the move pictures. Closed by default except the one being worked on (the first with room for more moves); tap to open; **Expand all** / **Collapse all**. Which sets are open is remembered on the device, per workout; a new set opens.
- An open set has:
  - a header: its name (a forest title on sage-soft), an optional label ("Core finisher · on the floor"), its time, close and **⋯** with **Delete set** (when there's more than one set)
  - one **How it runs** control: "Circuit · N× through" (A B A B), "Straight sets · N× each" (A A B B) or "One pass", with N inline and a sentence such as "Goes through these 4 moves 2 times"
  - a timing chip (work/rest for the set, or **different each round**, e.g. the Friday Circuit's 1:00/0:15 · 1:00/0:15 · 0:30/0:10)
  - a numbered move list with a thumbnail and Annie's focus label, and **Add exercises** with the template's move count ("2 of 4 moves")
  - for circuits with more than one round, **Between rounds** (e.g. Run 1:30 · Break 1:30, or "Normal rest · 15s between rounds", the usual rest in seconds, following the set's or the workout's timing)
  - **Then:** the named between-sets block that follows it (the 4x2/3x3 block, Rest 2:30, custom…)
- The workout opens with a **To start** row for the warm-up ("Warm-up · 3:40 · 8 moves × 0:20 · Break 1:00"; Dec 8 2026) and ends with a **Then, to finish** row for the closing block ("Plank 1:00 · 14 stretches × 0:30"). Each opens a sheet: pick "Your warm-up" or None (Plank & stretch, Stretch or None for the closing), then rename, retime, reorder (↑ ↓), delete or add items, including one of her exercises. The warm-up and stretches come from Settings → Admin → **Warm-up & stretches**, which every new workout copies; the Friday Circuit gets it too unless "Friday Circuits too" is off (on by default; Paul, Dec 11 2026).
- **Undo:** deleting a set, a move or a block item shows "Deleted … · Undo" for 8 seconds (no "are you sure?"), like Schedule's moves.
- **Add a set** stops at 30 sets (the most a workout can hold). No "Duplicate set" (Luke, Dec 10 2026: her formats have a fixed number of sets) and no drag to reorder.
- **Laptop (960 px and up):** two columns: the sets on the left, and on the right **Exactly what the timer runs**, the live timeline, updating with every edit, with its own scroll.
- **Reorder** (a pill beside the timing chip, sets with two or more moves): every row gets ↑ / ↓ (44 px), so the move changes places in front of you; **Done** goes back.
- Tapping a move opens a sheet with its animation (large), its cue and **Swap** (primary), Timing, Move up/down, Remove and **Edit exercise**, plus a **Show animation in the timer** switch for that move in this workout. Move rows show the animated thumbnail.
- **"Or" choices** (Luke, Dec 11 2026): the move sheet's **Add an “or” choice** picks a second move from the bank (tap to select, then **Use “A or B”** to confirm; any move but the first), so the move becomes "Bike or Run". The sheet then offers **Change “or …”** and **Remove the “or”**. The row and sheet show both pictures with "or" between them. In the timer (phone and TV, station board included), the client's workout, the station signs and the preview, both names, both pictures and both cues show; the voice says "Start bike. Or run." (docs/timing-rules.md). Same timing; the server refuses an "or" choice that isn't in the bank. Stored as `MoveRef.or`; snapshots carry `moves[].or` and steps `orExerciseId`.
- Station sets (the Friday Circuit) say **Station** and **Round** in the builder, preview and timer ("Round 2 of 3 · Station 5 of 13"), and call the rest a **Switch**.
- **How the class runs a station circuit** (Luke and Paul, Dec 8 2026): everyone starts at a different station and moves to the next number at each switch (after the last, back to 1), the same order every round, lightning round included. There are never more people than stations (usually 5–10 people). So the clock is shared and only the move differs by person (`src/player/stations.ts`):
  - **Class TV** (`#/tv/<id>`): a **station board**: the clock, "Round 2 of 3" (with "Lightning round"), and every station's number, name and moving picture on one screen (3 rows when sideways). The switch is a full-screen **Next station →**. The lead-in says "Go to your starting station". The run and the break between rounds look as before. The voice says just "Start" (no move name, which would be wrong for everyone but one station), "Rest" and the countdown.
  - **A client's phone:** first **Which station are you starting at?**, then the timer follows them round (start at 5: 5, 6 … 13, 1 … 4), with their own move's name, cue, picture and voice clip, on the same clock as the TV. "Change" on the ready screen picks again.
  - **Print station signs** (the "Sent" screen, Schedule → a workout's actions, or a past workout): `#/studio/signs/<id>`, one page per station with the big number, the name, the picture, Annie's cue and "Next: station 6 →". Every sign has the same centered layout. A laptop or Android phone prints the page; an iPhone or iPad opens its share sheet with the signs as a PDF, where **Print** is.
  - **Mirroring:** the TV copies the phone's orientation, and a web app can't turn it. On a phone held upright, the TV view shows "Turn your phone sideways so the TV fills the screen".
- Every timing is visible and editable: workout, set, round and move work/rest, the between-set and between-round blocks, and the closing. 45 s / 15 s is the default everywhere.

**Picker** (borrowed from Setwise's interaction pattern; the content is Annie's)
- Search covers names, aliases, focus, muscle groups and equipment. Shorthand like "db", "kb" and "rdl" works.
- Muscle-group and equipment chips filter the list.
- **Multi-select numbers moves in tap order**, with a strip at the bottom showing the order. A chip removes a move. One button says **Add N exercises**.
- Swap mode is a single tap and opens on the swapped move's muscle group. Search still looks through everything.
- On a laptop, Add exercises opens with the cursor in the search box; on a phone it opens on the list (tap the box to search), so the keyboard doesn't cover it. Closing any sheet never puts the cursor back in a text box on a phone.
- Adding: between two picked moves in the selected strip, an **or** button joins them into one "or" move ("Bike or Run"); untapping half of a pair keeps the other half picked.
- **Favorites, then Recent, above the full list** (Dec 10 2026), when not searching; the category and equipment chips narrow all three, and a search covers everything in one list. Multi-pick works across them: a move picked in one list shows its number in every list it's in.
  - **Favorites:** the moves with a star, in name order. The star (☆ / ★, 44 px) is on every move in the picker and on Exercises. It's kept on the server with the move (`Exercise.favorite`), so it's the same on every device; trainer only (clients never get the bank, and a snapshot copies named fields only); in backups with the bank. With none yet, one line says how to add one.
  - **Recent:** up to 12 moves from her latest workouts, drafts and sent, newest first: a draft counts from when it was last edited, a sent workout from when it was sent, and within one workout in its order. Only the sets' moves (every workout has the same warm-up and stretches). Not the workout being built, not her favorites (they're just above), not one-offs. Worked out each time from her data (`shared/builder-tools.ts` → `recentMoves`), never stored.
- **Create a new move** (a full-width button under the search; "Create '<query>'" once something is typed; Dec 21 2026) opens an inline form, and the saved move comes back picked, with a line saying so: name, aliases, groups, equipment, cue, easier/harder, a demo video link (YouTube or any https video, including one of Annie), a disabled **Upload a video (coming soon)**, and **Save to my exercise bank** (on by default; off makes it a one-off for this workout).

**Preview & send**
- The left side holds the summary ("50:15 total · 27 moves · equipment"), **Who gets it** (Whole class / One person + picker) and **Which day** (Today / Tomorrow / pick a date). **No day is preselected** (Dec 2026, Luke): until one is picked, the button is disabled with "Pick a day" beside it. Opened from Schedule ("+ Schedule", Copy to that day), that day is filled in. Below those come an optional note and, larger and bolder, the sentence that states everything: *"Whole class will see Back, Biceps & Legs on Tue, Dec 8."* Then **Send to class · Tue, Dec 8** (or **Send to Maya · …**, the person's first name), and "Changes after you send it won't affect anyone mid-workout."
- The right side is **Exactly what the timer runs**: every step with its start time, grouped by set and round, including blocks, side notes, and the final "You are all done."
- Only if a move has no recorded name: one plain line, "2 moves will say just “Start”." (The voice check page, dev only, lists them for whoever records them.)
- A one-person workout appears under "Just for you" and never replaces the class workout.
- When a class workout already exists on the chosen day, a warning appears.

**Exercises:** the bank list, which Annie maintains herself (every field is editable in the app). The bank is exactly **Annie's spreadsheet** ("Annie Exercise Library", 121 exercises) plus moves that are only on her cards, each with its `source` (Kettlebell High Pull, and the 11 from the Friday Circuit of Dec 11 2026, whose cues are a best guess for Annie to check). It's filtered by her **categories** (Squat, Lunge, Hinge, Glutes, Chest, Shoulders, Back, Biceps, Triceps, Combo, Core, Cardio, in her order), in the bank and the picker. Search also covers her primary and secondary muscles. Equipment follows the sheet: "A / B" means either works, "A + B" means both are needed.
- **Annie's form video:** **Add your form video** (Exercises, or Edit exercise from the move sheet) picks from the iPhone's Photo Library, Take Video or Choose File.
  - It uploads straight to storage (Vercel Blob) with progress, Cancel and Retry; the server only issues a trainer-only ticket.
  - MP4 or MOV only, 300 MB at most per file.
  - The screen shows "X of 1 GB used", warns at 80%, and blocks uploads when full, with tips for YouTube links and the iPhone's "Most Compatible" format.
  - Replace or remove at any time. Old files are kept, because published workouts may use them.
- **Show this picture in workouts:** a per-exercise default that new workouts inherit. Tags flag "Cue needed" and "Yours". The detail view shows cue, groups, equipment ("check"), aliases, easier/harder, demo video and **source** (which card or note it came from).
- **Pictures:** each move's picture is a data file (`shared/art/<exercise-id>.json`: 2–4 keyframes, or 1 for a hold) that the app draws and moves smoothly, in one house style (`docs/art-style.md`). The Pictures page shows each one moving with its keyframes, lists moves with no picture yet (they show a muscle-group monogram), and lets Annie mark every picture **That's my version** / **Needs a change** with a "What should change?" note, saved on the server. A redrawn picture comes back as pending. Clients see every picture except the ones marked "Needs a change" (`docs/open-decisions.md` A6).
- **Importing her notes:** `npm run import-bank -- <folder>` reads the exercises Annie wrote up (.md/.json/.txt), merges them with the card moves by name and aliases, and reports duplicates, conflicts and missing fields. Dry run unless `--apply`. A shipped import adds new moves and fills empty fields; it never overwrites her edits.

**Clients:** the roster with Joined / Invited (with expiry) / Invite expired (labels in ok / info / warn colors), plus **Invite someone**. On a phone each person's name and email have their own lines (never squeezed), the status sits beneath, and New link / Re-invite is on the right, down to an iPhone SE. With nobody yet, a friendly empty state. Everyone joins the main class by default. After inviting, the invite's link shows with **Copy link** (and **New link** / **Re-invite** on anyone not yet joined): while email to clients is off, copying it is the only way to send it.

**Editing and removing clients** (Luke, Dec 13 2026): tap a person to open their sheet. Any trainer can change a client's **Name** and **Email** (nothing is sent: a joined client signs in with the new address next time; for one not yet joined, the old invite link stops working and **Re-invite** makes a new one), tap **Classes** chips to put them in or take them out of a class (in both class modes; with "Everyone", it records which class they come to), and **Remove client**. Removing asks "Are you sure you want to remove …?" (**Cancel** / **Yes, remove**); then they're signed out and can't sign in, their invite link stops working, and they come out of every class. Workouts already sent just to them stay in the schedule (as "One person"). It can't be undone: inviting them again makes a new account. A trainer's sheet has only the class chips (rename or remove trainers in Settings → Admin → Trainers). API: `PUT /api/clients/:id` `{ name?, email? }`, `DELETE /api/clients/:id`, trainer only, clients only (404 otherwise).

**Settings** (Studio nav; the same list as clients, then **Admin**, trainers only; every change is checked on the server). **Admin** is a list of its own pages, like Settings (`#/studio/settings/admin/<page>`): Trainers, Email to clients, Pictures, Class days, Clients and upcoming workouts, Warm-up & stretches, Workout defaults, Video storage, Data and status. Each shows what's set on the list.
- **Trainers:** everyone with Studio access. Owners come from `TRAINER_EMAILS` in Vercel: they always have access, are recreated by `ensureTrainers`, and can't be removed in the app. Other trainers are added and removed by email and stored in the database. Adding one sends no email (they sign in with a code); a client given access goes back to being a client when it's removed, anyone else is removed. Nobody removes themselves or the last trainer, and removal ends their sessions. Any trainer can **Rename** any trainer, owners included (Luke, Dec 10 2026): only the name changes and nothing is sent. Trainers are also listed on **Clients**, marked **Trainer**, and can be ticked into a class (Luke, Dec 10 2026); they still see every workout, aren't invited from Clients, and aren't counted when classes aren't set up or flagged as "in no class". The backup's `clients` stays clients only.
- **Email to clients** (the pre-launch safety switch): **Send email to clients**, **off by default in production** (on in development and trial versions, which never send real email). While off: only trainers get sign-in codes (a client asking gets the usual answer and no code), invites are created and copied as links but not emailed, the invite page says no code was sent, clients can't change their email, "Contact Annie" is hidden, and the Studio shows a banner on every page. Each held email is logged (`[email-switch]`, without the address). Turning it on asks for confirmation; Annie decides when, and Paul gives the yes and turns it on. The "Contact Annie" address is set here.
- **Pictures:** what clients see: **All except "Needs a change"** (now) or **Approved only**. A stored setting (it replaced the `ART_CLIENT_VISIBILITY` constant); `docs/open-decisions.md` A6.
- **Workout defaults:** work and rest for new **blank** workouts, and the countdown (length and style) for devices that haven't chosen their own. Templates keep `shared/template-defaults.ts`.
- **Video storage:** "X of 1 GB used".
- **Data and status:** Download a backup; version, data ("Saved online" / "Test data"), email set up or not, the app's address; **Send a test email to me** (only to the trainer who asks, only where Resend is set up).

**The welcome** (trainers, once per account; `src/studio/Welcome.tsx`): on the first Studio visit, before the page: three short cards with a figure, **Build a workout** (from a template or a past one), **Send it to the class or one person**, **Run it on the TV**, then **How to get this on your TV** (AirPlay from an iPhone or iPad to an Apple TV or AirPlay TV, with what to do if the sound stays on the phone; or a laptop on HDMI with Run on TV, full screen and the Space / ← / → keys). **Skip** on every card. Finished or skipped, the server remembers it on the account (`welcomedAt`, `POST /api/me/welcomed`; any device); Settings → App → **Welcome tour** opens it again. It never sends anything to anyone. The demo trainers in development have seen it.

### Client app

A tab bar at the bottom: **Today** and **Settings**.

**Settings** (everyone, clients and trainers; Dec 2026): a short list (**Account, Timer, Display, Offline, App**, and **Admin** for trainers), each with a one-line summary of what's set ("3 sec · Beeps · Sound on"); each opens its own page (`#/settings/<section>`, `#/studio/settings/<section>`) with a back arrow.
- **Account:** display name; email, changed by a code sent to the **new** address (the old one keeps working until it's typed in; owners' addresses are set in Vercel; an address already in use gets no code); **Sign out**; **Sign out of all devices** (ends every session of this person: a per-person session epoch); **Delete my account** (confirmed; removes the person, their sign-in and the workouts addressed only to them; owners can't, nor the last trainer).
- **Timer, saved on this device** (`src/prefs.ts`; the countdown and sound stay changeable during a workout): countdown length and style, sound, "That's halfway", moving pictures (the phone's Reduce Motion also stops them), keep the screen awake.
- **Display:** **Appearance**, Light (the default; Luke, Dec 8 2026) / Dark / Match device settings (follows the phone's light/dark setting, live); and text size, Normal / Large (the default; Luke, Dec 10 2026) / Largest, app-wide (every size is in rem) except the timer, which keeps one size whatever the setting (Luke, Dec 10 2026). Both are saved on this device.
- **Offline:** the workouts saved on this device, the space they use, and **Clear saved workouts** (confirmed; the person stays signed in).
- **App:** Add to Home Screen (this browser's steps), the version and **Check for update** (the usual update banner; never during a timer), Report a problem, **Contact Annie** (a mailto link, hidden while email to clients is off), and for trainers **Welcome tour** (the welcome again).

- **Today:** the brand header and "Hi, Maya". The server sends today's class and the next class day's, recent classes and the person's own workouts; with Settings → Admin → **Clients can see upcoming workouts: This week** (default Off) it also sends **This week**: the caller's own class and personal workouts for the rest of the week, never anyone else's. Then:
  - **Today's class** (or **Next class · Mon Dec 7** if Annie sent it ahead): the day and the title large; the time, equipment and muscle groups on one quieter line; Annie's note as her quote ("… — Annie"); a large **Start**, and **See the moves**
  - **Just for you**: private assignments
  - **This week** (only when that setting is on)
  - **Recent class workouts** for travel days: the last 2 (`config.recentClassWorkouts`)
  - an Add to Home Screen tip with the steps for the browser in use (`src/pwa/install-guide.ts`: iPhone/iPad Safari, iPhone Chrome, other iPhone browsers, Android Chrome, desktop Chrome/Edge, Mac Safari), or the Install button where the browser offers one; hidden once installed. The Home Screen name is **Annie Exercises**
- **Workout detail ("See the moves"):** the sets, each with its type and rounds ("13 stations · 3 rounds" for the Friday Circuit). Each move shows:
  - its picture as a looping animation (the most telling keyframe, still, with reduced motion; a monogram where there's no picture yet, or where Annie asked for a change)
  - its cue and easier/harder
  - **Annie's form video** first, if she uploaded one (inline, `playsinline`, metadata only; "Open video" where the browser can't play it)
  - then **Watch how**: YouTube plays inline (youtube-nocookie, with "Open in YouTube"), any other link opens in a new tab
- **Timer:** the move's animation shows during work and the next move's during a rest (details: `docs/timing-rules.md`). Before the first exercise, the voice says **"Starting in ten seconds."**, then a 10-second timer runs, ending with the same countdown as every interval (by default three low beeps and one high). A sticky **Start · 39 min** button stays at the bottom.
- Clients never see the bank, drafts, the roster or publishing controls. These screens don't exist in the client experience, and the server refuses the data.

### Timer (one component, three layouts)

- **Phone portrait:** the title and "Set 2 of 4 · Round 1 of 2" (or "Round 2 of 3 · Station 5 of 13") at the top, an overall progress bar, then the **WORK/REST** label and the **big clock** with an interval bar.
  - During work: the move name, side note, cue, and "Next: Rest · 0:15 → Bent-Over Row".
  - During rest: a sage background, the next move large, and a line that fits it: **"Up next — grab your weights"** only when it needs weights ("weights optional", "no weights needed", "get your heart rate up" for Cardio, "time to stretch"…; `docs/timing-rules.md` → Move animations).
  - Controls are large thumb buttons: **Back · Pause/Resume · Skip · +30 Rest**. Pause is the largest; all four fit a 320 px iPhone SE at 44 px or more, at every text size. +30 is enabled only during rest. A sound toggle sits top right.
  - **Back** works like a music player's. More than 3 s into an exercise, it restarts it. In its first 3 s, or tapped again within 3 s, it goes to the previous exercise, passing over the rest. During a rest, it goes to the exercise just finished. While paused, it stays paused. Its screen-reader label says which ("Back: restart this exercise" / "Back: previous exercise"). The rules are in `docs/timing-rules.md` → Back.
- **Landscape phone, tablet and laptop:** the clock on the left, the move on the right.
- **TV:** high contrast (a forest field during work, a pale sage field during rest), with the clock up to about 22 rem and move names up to 7 rem. Controls are quiet. On a laptop driving the TV over HDMI: Space pauses, ← goes back, → skips, + adds rest, M mutes. The Ready screen's hint reads "Space = pause/resume · ← back · → skip · + add 30 s rest".
- **Ready screen:** the first move, the countdown (**3 s** default, 5 s or 10 s) and its style (**Count** spoken, or **Beeps**), **Test the sound**, and Start. The same settings open from the header during a workout without stopping the timer. **Done:** "All done!", with **Back to the last exercise** (runs it again) and **Start again**.
- **Halfway:** "That's halfway." in Annie's approved voice once per work interval at its midpoint, with a brief on-screen "Halfway" label (rules in `docs/timing-rules.md`).
- **Colors:** phones, tablets and laptops use the TV's colors: a forest field during work, pale sage during rest.

## Design decisions

1. **The fastest path is the home screen.** The circuit cards sit at the top of Workouts. One tap copies a card into a draft. There is no wizard.
2. **Swap is the main action on a move.** It is the primary button in the move sheet, and it opens the picker on the same muscle group.
3. **Blocks are named and editable.** Cardio, run/carry, recovery, plank and stretches are items in named blocks, not special cases. Presets fill them, and Annie can rename or retime any item. This keeps unconfirmed details changeable with one tap.
4. **The preview is the program.** The timeline is the compile() output itself, not a description of it.
5. **The audience and the day are stated in plain words** right above the Send button, and the button repeats both ("Send to class · Tue, Dec 8"). No day is preselected.
6. **The design is phone-first and native-feeling.** Bottom sheets on phones (a dialog from 720 px), 44 px or larger targets, a 16 px input font (no iOS zoom), a sticky primary action (the builder's at the bottom, in thumb reach), and a bottom tab bar that becomes a side nav from 960 px. Studio pages keep a readable max width, centered.
7. **Brand:** a forest and sage palette from Annie's cards (since Dec 2026 the forest fill is kept for the main button; see 10). Serif display type (Iowan/Palatino, close to her card titles) with a system sans body. The Home Screen icon and favicon are the triangle of Annie's official logo, its exact path (`public/brand/annie-mark.svg`, sage `#9fba9d`), on the logo's dark green `#1e3218`, no words, named **Annie Exercises**. Inside the app, her designer's logo (`brand/official/` → `scripts/make-logos.py` → `public/brand/`): stacked on the sign-in, side by side in the headers and the Studio menu, with cream lettering in dark mode.
8. **Thumbnails show the actual move** where a picture exists (cropped to the move, animating only while on screen, at most 32 at once: a whole Friday Circuit, "or" pairs included). Otherwise they show a calm muscle-group monogram. No anatomy heat maps.
9. **Illustrations** follow one house style, `docs/art-style.md`: original pose data on one 120 × 112 grid, side view (front view for sideways moves), a friendly jointed figure with near limbs in forest and far limbs in sage, one shared set of equipment, and smooth keyframe motion. Annie reviews each one in Studio → Exercises → Pictures.
10. **One main button per screen.** A solid forest fill means "the main button"; information is a light card with a forest accent bar (Pictures), and set headers are a forest title on sage-soft.
11. **Two pill styles.** *Tappable* (`.chip-btn`: outlined; when chosen, a sage fill with a forest ring) and *label* (`.chip`, `.tag`, `.status`, `.class-chip`: quiet, rounded, sentence case), with status colors that mean something: joined/live = ok, invited = info, expired/taken down = warn.
12. **Readable text.** Every text is at least WCAG AA (4.5:1) on every background it sits on, the timer's fields included, in both themes (`e2e/a11y.spec.ts`, axe). Past days are a quiet tint, never faded with opacity.
13. **Dark mode** is a choice on each device, Dark or Match device settings (Settings → Display → Appearance; Light by default): the same tokens re-pointed (`html[data-theme='dark']` in `src/styles.css`): forest backgrounds, light text, sage accents, the main button a light sage fill with dark text, pictures drawn light on a dark tile. The status-bar strip and `theme-color` follow (`src/prefs.ts`). The timer keeps its own colors in both.
14. **Calm brand touches:** Annie's triangle mark on sign-in, the invite and the welcome; friendly empty states with a small figure (no drafts, an empty week, no clients, nothing saved offline). No new colors.

## Data model (production)

These are the zod schemas in `shared/schema.ts` (types inferred in `shared/types.ts`), shared by the client and the server:
- `Exercise`
- `Workout` (draft, with `revision` for compare-and-set)
- `Section` and `MoveRef`
- `Block` and `BlockItem`
- `Workout` may carry a `warmup` block (runs first; Dec 8 2026). A `BlockItem` may carry `exerciseId` (its picture and spoken name) and `halfway` (the closing plank)
- `Section` may carry `roundTiming` (one work/rest per round), a `betweenRounds` block (circuits), `stations` (say Station/Round), `slots` (the template's move count) and an `unconfirmed` flag
- `Publication`: an immutable `snapshot` (and, after Schedule → Move, the day it now runs on plus `movedFrom`, stored beside the document) that includes the compiled `steps`, plus (trainer only, never sent to clients) the `source` workout for "Edit a copy", `repeatOf` for "Publish again", and an optional `dateNote` for approximate dates
- `Client`, `Invite` and `Session` (with the person's session `epoch`)
- `Exercise.favorite` (the star; Dec 10 2026) and `MyTemplate` (Save as template: `{ id, name, workout: { kicker?, focus, work, rest, warmup?, sections, closing, template? }, createdAt, updatedAt }`, stored at `aw:v1:template:<id>` with the set `aw:v1:templates`). Backups carry `templates` (older backups don't have it).
- `AppSettings` (Settings → Admin; stored as one document where every field is optional, so a database or backup from before Settings loads with the defaults: `server/settings.ts`). Backups (`GET /api/export`, still `format: 1`) now also carry `settings` and the trainer list; older backups without them stay readable.

## API (production sketch; Hono on one Vercel function, as in Setwise)

| Route | Role | Notes |
| --- | --- | --- |
| `POST /api/auth/code`, `POST /api/auth/verify` | anyone | Email a 6-digit code (to joined people, and to an address with a live invite, which verify then claims once); verify it and set an HttpOnly session cookie |
| `GET /api/invites/:token`, `POST /api/invites/:token/accept` | anyone | One-use token, tied to an email, expires after 7 days |
| `GET /api/today` | client | Live class publications and the caller's own. Server filters. |
| `GET /api/publications/:id` | client/trainer | 404 unless visible to the caller ("missing" and "not yours" look the same) |
| `GET/PUT /api/workouts[/:id]` | trainer | Draft autosave with a `revision` compare-and-set |
| `POST /api/workouts/:id/publish` | trainer | Body: audience, date, note, `idempotencyKey`. `SET NX idem:{key}` returns the existing publication on retry. |
| `POST /api/publications/:id/unpublish` | trainer | Sets status only. The snapshot is never rewritten. |
| `GET/PUT /api/exercises` | trainer | The bank (with each move's `favorite`) |
| `GET /api/templates`, `PUT/DELETE /api/templates/:id` | trainer | Her own templates, oldest first. PUT creates or renames (and puts a deleted one back, for Undo); the server keeps the first `createdAt` and stamps `updatedAt` |
| `GET/POST /api/clients`, `POST /api/invites` | trainer | Roster and invites. Sending an email is a real send, so Luke must approve. |
| `GET /api/videos/usage` | trainer | Video storage used / quota |
| `POST /api/videos/uploads` | trainer | A one-time upload ticket for Annie's video (type, size and quota checked first) |
| `POST /api/videos/uploads/:id/complete` | trainer | Confirm the stored file, record it, and attach it to the exercise |
| `DELETE /api/exercises/:id/video` | trainer | Take the video off the exercise (the file is kept) |
| `POST /api/publications/:id/move` | trainer | Schedule → Move: body `date`, `today`, `idempotencyKey`. The same publication on a new day (never the past; live only). Clients get the Studio's usual 403 whether it exists or not |
| `POST /api/publications/:id/started` | signed in | The timer was started: remembered once per person (the visibility rule and 404 of reading it). `GET /api/publications` (trainer) carries `runs` |
| `POST /api/publications/:id/republish` | trainer | "Send again" (the API calls it republish): the same frozen snapshot, a new audience and day. Idempotent on `idempotencyKey`. |
| `GET /api/export` | trainer | Full JSON backup |
| `POST /api/problems` | signed in | "Report a problem" note (time, screen, workout ID); 20 a day per person |
| `GET /api/me`, `PUT /api/me` | signed in | Who I am (with `email`, `owner`, for trainers `welcomed`, and the settings every app reads: picture visibility, Contact Annie, the countdown default); change my name |
| `POST /api/me/email`, `POST /api/me/email/verify` | signed in | Change my email: a code to the new address, then the code. Owners refused; paused for clients while email to clients is off |
| `POST /api/auth/logout-everywhere` | signed in | End every session of mine |
| `POST /api/me/welcomed` | trainer | The Studio's welcome was finished or skipped: remembered on the account (`welcomedAt`), not shown again. Sends nothing |
| `POST /api/me/delete` | signed in | Body `{ confirm: true }`. Not owners, not the last trainer |
| `GET/PUT /api/settings` | trainer | Settings → Admin: the stored settings (plus the trainer list and app status on GET); PUT takes any subset, each change logged |
| `POST /api/trainers`, `DELETE /api/trainers/:id` | trainer | Give or take Studio access by email. No email sent. Owners, yourself and the last trainer can't be removed |
| `POST /api/settings/test-email` | trainer | A test email to the trainer who asks, where Resend is set up |
| `GET /api/health` | anyone | Proves the API runs and the store answers; no data |

## Auth (proposal)

**Email one-time codes, not magic links.** On iOS, a Home Screen web app keeps its storage (and cookies) separate from Safari. A magic link opens in Safari and signs the user in there, not in the Home Screen app. A 6-digit code typed into the app signs in the place where it will be used.

The flow:
1. Annie adds a name and email. The server creates a one-use invite token (expires after 7 days) and emails the link.
2. **One code per client.** On an iPhone or iPad (any browser, not yet installed) the invite page shows that browser's "Add to Home Screen" steps first (Safari: the three lines, the three dots or Share, by version; Chrome: the Share icon in the address bar, iOS 16.4+; others: their Share menu), with a small "Continue in this browser instead". Inside the Home Screen app, normal sign-in works for an invited address: a person with a live invite (invited, not yet joined, not expired) gets a code, and verifying it joins them, claiming the invite exactly once, as the link does. The emailed code proves the address, and Annie's invite is tied to that address. On a laptop or Android the link flow stays: confirm the email with a code on the invite page, and that's it (an installed Android app shares Chrome's sign-in). Someone who joins in iPhone Safari anyway signs in once more inside the Home Screen app, which keeps its own storage.
   - Unknown addresses, and invites that are used, replaced or expired, get the same answer as anyone and no code.
3. The session is a rolling ~180-day HttpOnly cookie, stored in Redis.
4. Recovery is the same code flow.

Roles are stored on the user record. Every Studio route checks `role === 'trainer'`. Client routes filter by the caller's ID. `TRAINER_EMAILS` are the **owners** (always trainers); other trainers are stored on their user record (Settings → Admin → Trainers). A session carries its person's session epoch; "Sign out of all devices" (and removing trainer access) moves the epoch on, which ends every older session, including ones from before the epoch existed.

Implementation options:
- **(a, recommended)** A small auth layer modeled on Setwise's session and code patterns: HMAC-hashed codes with a 10-minute TTL, attempt limits and rate limits, using **Resend** for email.
- **(b)** Better Auth with the email-OTP plugin and Redis as secondary storage.

Either works with Upstash. Option (a) keeps us off a framework's account model.

## Stack

- **App:** React 19 + TypeScript + Vite. An installable PWA (`public/manifest.webmanifest`, icons from `npm run icons`, all drawn from `public/brand/annie-mark.svg`) with a small hand-written service worker (`sw/sw.ts`, built by `scripts/vite/pwa.ts`; no Workbox, so nothing can transform the voice files). It installs the app shell and the approved voice; each workout's name clips and pictures are cached when it opens. Studio is a separate bundle that only the trainer downloads.
- **API:** Hono in one Vercel function.
- **Data:** Upstash Redis. Keys come only from a `keys.ts` (prefix `aw:v1:`). Documents are validated with zod when read.
- **Hosting:** Vercel. Use a **separate Vercel project and a separate Upstash database from Setwise**, with no shared environment files. Production-only environment variables, so previews can't touch real data.
- **Email:** Resend, or an equivalent transactional email service.

## Offline, sync, backup

- Once loaded, a session's snapshot and clips live in memory and IndexedDB. Wi-Fi can drop after Start without interrupting anything.
- **Offline (built Dec 2026):** a workout a person has opened once online (its page or its timer) runs start to finish with no connection: the app reopens from the Home Screen, Today shows what was saved, and the timer has every cue, its name clips and its pictures. How:
  - the service worker installs the shell (page, scripts, styles, `voice.js`, `phone-audio.js`, `voice-track-time.js`, "That's halfway.", the clip list, icons) per app version, and serves the voice files exactly as stored, never transformed
  - opening a workout saves its snapshot in IndexedDB and caches its clips (`?v=<clip hash>` addresses) and pictures (content-hashed files) in the "workout" cache (`src/offline.ts`)
  - **privacy:** `/api/*` is never cached by the service worker and is sent `no-store`; saved data belongs to the one person signed in on the device, and signing out, a session ending (401) or someone else signing in wipes it, clips and pictures included
  - **updates:** a new version installs in the background and waits; the app offers "A new version of the app is ready · Reload", never while a timer is running or paused
  - not offline: the Studio (needs a connection; offline, Annie sees the workouts saved on her device with Run on TV), sign-in, publishing, Annie's form videos and YouTube links.
- Drafts autosave (debounced) with revision compare-and-set. A conflict shows "Edited on another device: keep mine / use theirs".
- Backups:
  - `GET /api/export` (one JSON file) for Annie or Luke
  - a nightly Vercel Cron export to a private Vercel Blob store in the same new project
  - Upstash's own backups, if the plan includes them
- Restores merge and never replace.

## Later (not at launch)

- Completion ("Done" plus an optional note) and an opt-in "who finished today" for community
- Video uploads and hosting
- A monthly schedule view
- Google/Apple sign-in
- Push notifications, payments, haptics, native apps and locked-screen audio
