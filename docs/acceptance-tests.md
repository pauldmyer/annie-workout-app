# Acceptance tests

Status key:
- **P**: passes in the prototype (automated Playwright run, Dec 4 2026)
- **U**: unit-tested
- **D**: real-device QA, still to do
- **B**: production build, still to do

## Annie's Studio

| ID | Test | Status |
| --- | --- | --- |
| S1 | From Build, **4x2 → Start with an example** (card #01), swap two moves, preview, pick the day, send to the whole class. **11 taps** (9 before Dec 2026 with tomorrow preselected; 10 with no day preselected; 11 since the Dec 8 tiles ask "example or empty" in a sheet). **Under 3 minutes for Annie, unaided** (time her once). | P (taps) · D (Annie) |
| S12 | Each template starts blank (and from its example where one exists) with the right sets, blocks and closing. | P |
| S13 | Past workouts (Build → See all past workouts): search by title, muscle group or exercise; filter by template; Send again asks only for audience and day; Edit a copy opens a new draft. | P · U (API) |
| S14 | **No day is preselected** when sending: the button is disabled with "Pick a day" until one is picked, then repeats it ("Send to class · Sat, Dec 5"); the sentence above it is larger and bolder. From Schedule, its day stays filled in. | P |
| S15 | Annie adds a demo link in the app; clients see "Watch how" on the workout and the timer. Pictures: moves without one are listed; each picture can be reviewed. | P |
| S16 | `npm run import-bank` merges Annie's notes by name and alias, reports duplicates, conflicts and missing fields, and writes nothing without `--apply`. | U (fake folder) |
| S17 | The bank is exactly Annie's spreadsheet (121) + Kettlebell High Pull; card exercises keep their ids; the five card workouts run exactly as long as before. | U (fixture .xlsx; real names where the private file exists) |
| S18 | Annie uploads a form video from her phone: trainer-only ticket, MP4/MOV ≤ 300 MB, quota (1 GB) with a warning at 80% and a block when full; progress, cancel and retry; replace and remove keep old files. | U · P (local driver) · D (iPhone Photo Library, HEVC) |
| S19 | Past workouts: every date with its audience; date filter. (The Week and Month calendars moved to Schedule: SC2.) | U (month/year boundaries) · P |
| S20 | A move's animation can be switched off for one workout (and defaults from the bank); the sent snapshot keeps it. | U · P |
| S21 | **Open in app links** (`docs/family-project-plan.md` §7). A workout link opens a new draft (the template's warm-up and stretches, the link's sets), with its class and day chosen on Preview & send; nothing is sent until Send. A move not in the bank shows "Not found", is picked by the trainer, and can't be sent before (the server refuses too). Opening it again goes back to the same draft. An exercise code pasted on Build → Paste from Claude opens the new-move form filled in; nothing is saved until Save. A client gets "not available"; a cut-off, changed, newer or tampered link says so and changes nothing; old (version 1) links still open; a link opened signed out opens after signing in. | U (`shared/claude-link.test.ts`, `scripts/link.test.ts`, API) · P (`e2e/from-claude.spec.ts`, phone and laptop) · D (a real iPhone: link in the browser, code in the Home Screen app) |
| S2 | Every section has **Add exercises**. Pick 3 moves; they are added in tap order. A chip removes one before adding. | P |
| S3 | Create a move inline from the picker. "Save to my exercise bank" on: it appears in Exercises. Off: it appears only in this workout. | P (manual) |
| S4 | One workout mixes Circuit, Straight sets and One pass. The total updates live. | P |
| S5 | Workout, section and move timing overrides apply in that order. Presets and ±5 s work. | P (manual) · U |
| S6 | The between-sets preset changes one set or all sets. The closing block can be added, removed and edited. | P |
| S7 | The preview timeline matches the timer step for step: same names, durations and order. | U (compile is the only source) |
| S8 | The audience (Whole class / one named person) and the day are stated in a sentence before Send; the button says "Send to class" or "Send to <first name>". | P |
| S9 | Double-tapping Send creates one publication (idempotency key). | U (API, concurrent retry test) |
| S10 | Editing a sent workout makes a new version. Taking it down hides it from Today. **A session already running is unaffected.** | P (snapshot captured on mount) · B |
| S11 | Drafts sync between Annie's phone and laptop, and a conflict is surfaced. | U (API compare-and-set) · P (autosave survives reload) · D (two devices) |
| S22 | **Favorite and recent moves** (Dec 10 2026). A star on every move in the picker and on Exercises; it's kept on the server with the move (the same after a reload or on another device), never in what clients get, and in the backup. The picker opens with **Favorites** (name order), then **Recent** (up to 12 from her drafts and sent workouts, newest first; not the workout being built, not her favorites, only the sets' moves), then every move. The chips narrow all three; a search covers everything in one list. Multi-pick and tap order work across the lists. | U (`shared/builder-tools.test.ts`, `server/api.test.ts`) · P (`e2e/builder-tools.spec.ts`, phone and laptop; `e2e/a11y.spec.ts`) |
| S23 | **Save as template**, from three places sharing one naming sheet: the builder's summary strip, a past workout, and a workout's actions on Schedule. Named (the title to start with), then "Saved. Find it on Build → Your templates." with **Open Build**; a sent workout without its source shows the button disabled with a reason. Build shows it under **Your templates** after the four tiles, with its length and outline; tapping it starts a new draft with the same sets, moves, times, warm-up and stretches (new ids, the template's name, never a day or audience). ⋯ renames or deletes (with Undo). Trainer only on the server (clients get 403/404 and change nothing); in Download a backup and `/api/export`. Editing a draft made from it, renaming or deleting it, never changes the template's other drafts or anything sent. | U (`shared/builder-tools.test.ts`, `server/api.test.ts`, `server/isolation.test.ts`) · P (`e2e/builder-tools.spec.ts`, phone and laptop) |

## Usability and design (Dec 2026 polish)

| ID | Test | Status |
| --- | --- | --- |
| UX1 | The Studio talks to the signed-in trainer ("Your studio", "your moves"); clients still see "From Annie" / "— Annie". No behind-the-scenes text shows: no voice block (only "N moves will say just “Start”." when one has no recorded name), no version numbers, ids, file or docs paths, service names, example card notes or "Unconfirmed" tags (dev bar only). | P (`e2e/lead-in.spec.ts`, `e2e/templates.spec.ts`, `e2e/studio.spec.ts`) |
| UX2 | Build order: template tiles (4x2, 3x3, Friday Circuit, Custom; example or empty in a sheet where there's an example) · Copy last class · In progress (drafts only when there are any, with fill and last edited; ⋯ renames or deletes, deleting asks first) · Reuse a past workout (search, 3 latest, Use again opens a copy in the builder, See all). No "Next up". | P (`e2e/templates.spec.ts`) |
| UX3 | Builder: sets are one-line summaries with pictures, one open by default, tap to open, Expand all / Collapse all, remembered on the device, a new set opens; How it runs, timing, Between rounds and Then live inside the open set. | P (`e2e/builder.spec.ts`) |
| UX4 | Deleting a set (its ⋯ menu), a move or a block item shows "Deleted … · Undo" for 8 seconds; Undo puts it back where it was. | P (fake clock) |
| UX5 | The builder's title wraps to two lines; "Preview & send" is a sticky bar at the bottom of a phone (above the safe area) and in the header on a laptop. From 960 px: two columns, the sets and the live timeline (its own scroll), which follows every edit. | P |
| UX6 | Clients on an iPhone SE: name and email on their own lines (never squeezed or cut), the status beneath, the button on the right at 44 px. | P (`e2e/clients.spec.ts`) |
| UX7 | Settings is a short list (Account, Timer, Display, Offline, App, Admin for trainers), each its own page with a back arrow; Admin is a list of its own pages. Every setting and test id kept. | P (`e2e/settings.spec.ts`) |
| UX8 | Words: Preview & send, Send to class / Send to <first name>, Sent, Send again, Take it down, Taken down, "27 moves"; Exercises rows don't repeat a muscle ("Biceps · Dumbbells"). API routes and data fields unchanged. | P |
| UX9 | The welcome: once per account (server, any device), three cards with figures then the TV page, Skip anywhere, re-opened from Settings → App → Welcome tour, sends nothing. | U (`server/settings.test.ts`) · P (`e2e/welcome.spec.ts`) |
| UX10 | One solid (forest) button per Studio screen; Pictures is a light card; set headers sage-soft; tappable pills vs quiet labels, status colors ok / info / warn; Annie's mark on sign-in; empty states with a figure. | P (`e2e/brand.spec.ts`) |
| UX11 | **Contrast:** axe's color-contrast check passes on sign-in, Workouts, the builder and its move sheet, Preview & send, Schedule (week, month, actions), Past workouts, Exercises, Pictures, Clients, Settings and Admin, the welcome, a client's Today and See the moves, and the timer (ready, work, rest), in light and dark. | P (`e2e/a11y.spec.ts`) · D (Annie reads it in daylight) |
| UX12 | **Dark mode:** follows the phone (emulated), live when it switches; Settings → Display → Appearance Automatic / Light / Dark, kept on the device; status-bar strip and theme-color follow; pictures drawn light on a dark tile; the timer keeps its colors. | P (`e2e/dark.spec.ts`) · D (a real iPhone at night, Home Screen app) |

## Phone and laptop

| ID | Test | Status |
| --- | --- | --- |
| PL1 | **Phone and laptop stay in step** (Luke, Dec 9 2026). Every main screen (Studio: Schedule, Build, Exercises, Clients, Settings, Admin, Past workouts; client: Today, a workout, Settings, the timer's start screen) has no sideways scrolling, shows Annie's logo, and in light mode the forest bar, on an iPhone and a 1440 px laptop, light and dark. Every Studio tab is reachable on both. | P (`e2e/parity.spec.ts`, both projects) |

## Clients and role isolation

| ID | Test | Status |
| --- | --- | --- |
| R1 | A client sees today's class (or the next one), their own "Just for you", and recent class workouts, and nothing else. | P |
| R2 | Client B can't see client A's private workout on Today, by direct `#/workout/:id`, or by `#/play/:id`. The response is the same "not found" as for a missing ID. | U (API: identical 404 body) · P |
| R3 | A client opening any Studio URL gets "not available". In production, every `/api/workouts`, `/api/exercises`, `/api/clients`, `/api/invites`, publish and unpublish route returns 403/404 to a client cookie. | U (every route, and nothing changes) · P |
| R4 | The client bundle receives no drafts, roster or other people's assignments (check the network payloads). | U (payload scan) |
| R5 | An invite is one-use, tied to its email, and expires after 7 days. Reusing it, using it from another email, or using it after expiry fails. Recovery is by email code. | U · P (invite → code → Today) |
| R5b | **One code per iPhone client.** On iPhone/iPad (Safari, Chrome or another browser, each with its own steps) the invite page shows "Add to Home Screen" steps before asking for the email ("Continue in this browser instead" keeps the old flow). In the Home Screen app, normal sign-in with the invited address sends a code and joins, claiming the invite once. Expired, used or replaced invites and unknown addresses get the same answer and no code. Laptops and Android keep the link flow. | U (`server/isolation.test.ts` → R5) · P (iPhone WebKit: Safari steps, and Chrome iOS steps → Home Screen app → one code → Today) · D (a real iPhone: one code from invite to Today) |
| R6 | Taking it down removes the workout from Today on the next load. A client already mid-workout finishes it. | U (API) · D (mid-workout) |
| R7 | **Classes** (Clients → Classes; Dec 9 2026, a 6 am and a 7 am class). **Class workouts: Everyone sees every class** (the default since Dec 10 2026): every client, including someone in no class, sees every live class workout on Today and by URL, labeled with its class and listed in class order; a workout sent to one person stays theirs alone (the same 404 for anyone else); no people boxes, invite class chips or client class lines in the Studio. **Only their own class** (the switch): Annie names classes, gives each a time and ticks who's in it (someone can be in several). A class workout goes to one class or several. A client sees only the class workouts of classes they're in, on Today and by direct URL (`/publications/:id` and `/started` give the same 404 as a missing ID); someone in no class sees only their own. Until classes are saved once, there's one class with everyone in it (as before), and older workouts (no `classIds`) count for every class. Sending to a class that no longer exists is refused. | U (`server/isolation.test.ts` → R7, `shared/classes.test.ts`) · P (`e2e/classes.spec.ts`) |

## Settings

| ID | Test | Status |
| --- | --- | --- |
| ST1 | Clients reach Settings from the tab bar (Today · Settings); trainers from the Studio nav, with Admin after everyone's sections (a list of pages). Clients never see Admin, and every Admin route answers 403 to a client cookie and changes nothing. | P (iPhone WebKit, desktop) · U (`server/isolation.test.ts` R3) |
| ST2 | Account: change the display name; change email with a code to the **new** address (the old one works until then; an address in use gets no code; owners refused); Sign out; Sign out of all devices ends every session of that person only; Delete my account (confirmed) removes the person and their own data, never an owner or the last trainer. | U (`server/settings.test.ts`) · P |
| ST3 | Timer and display, saved on this device: countdown, style, sound, halfway, moving pictures, keep awake, appearance (Automatic/Light/Dark), text size (Normal/Large/Largest, app-wide; Large unless the device chose another). The timer uses them; the countdown stays changeable during a workout; the timer (start screen, workout, class TV) keeps one size at every text size. | P |
| ST4 | Offline: the saved workouts and the space they use; Clear saved workouts (confirmed) keeps the person signed in. | P |
| ST5 | App: Add to Home Screen steps for the browser; version and Check for update (never during a timer); Report a problem (clients too, 20 a day); Contact Annie only while email to clients is on. | P · U |
| ST6 | Trainers: owners (`TRAINER_EMAILS`) listed and never removable; add by email sends no email and they sign in with a code; removal ends their sessions (a former client goes back to being a client); nobody removes themselves or the last trainer. | U · P |
| ST7 | **Email to clients off** (production default): only trainers get sign-in codes (clients get the usual answer and no code), invites are created and copied as links and never emailed, the invite page says no code was sent, client email changes are paused, a banner shows in the Studio, each held email is logged without the address. Turning it on asks first. | U · P |
| ST8 | Pictures: the stored setting (All except "Needs a change" / Approved only) reaches every app; only trainers change it; with Approved only, pending pictures disappear for clients. | U · P (`e2e/moves.spec.ts`) |
| ST9 | Workout defaults apply to new blank workouts only (templates unchanged); the countdown default applies to devices that haven't chosen. | P · U (templates still pinned in `shared/templates.test.ts`) |
| ST10 | Data: settings are one stored document with defaults, so a database or backup from before Settings loads; the backup carries the settings and trainer list. Send a test email goes only to the trainer who asks, only where Resend is set up. | U |

## Schedule

| ID | Test | Status |
| --- | --- | --- |
| SC1 | The Studio tabs are Schedule, Workouts, Exercises, Clients, Settings; all five fit an iPhone SE (320 px) at 44 px; the Studio still opens on Workouts. | P |
| SC2 | Week (phones) and Month (960 px+) views: Sunday → Saturday, today highlighted, past days dimmed, Previous / Today / Next; tapping a month day opens it in the week; filter All / Class / one client; view and filter remembered. | U (`shared/schedule.test.ts`) · P |
| SC3 | Move to another day (the sheet, and drag with Undo on a desktop): the same id and snapshot on the new day, the stored document untouched, a running session unchanged, clients' Today and saved offline copy follow, no email; idempotent; never the past; live only; clients refused the same way for any id. | U (`server/schedule.test.ts`) · P |
| SC4 | Copy to another day = Send again with the day filled in (idempotent, trainer-only); Edit as a new workout opens a new draft; Take it down asks first and says whether anyone has started it. | U · P |
| SC5 | "+ Schedule" from today on: a draft, a past workout or a template, with the day filled in in the send flow; no day in the past. | P |
| SC6 | Class schedule (Settings → Admin): nothing assumed until set; a class day without a live class workout is flagged with a "+ Schedule" shortcut. | U · P |
| SC7 | Clients can see upcoming workouts: Off (default) sends nothing new and only the next class day ahead; This week adds only the caller's own workouts for the rest of the week. | U · P |
| SC8 | Build has no "Next up" (that's Schedule's); past workouts are a list (the recent three on the home, all of them one tap further); the "Sent" screen links to the day in Schedule. | P |

## Timer and voice (unit)

| ID | Test | Status |
| --- | --- | --- |
| T1 | The countdown speaks once per second from 10, 5 or 3 to 1, or beeps once per second with a higher tone at the end. The length and style can be changed mid-workout without stopping the timer. A rest follows the end of work, with no "Time.". | U · P (3 s beeps mid-workout: 3 pips + 1 end tone) · D (listen on iPhone) |
| T2 | Pause keeps the remaining time. Resume sets a new deadline. Late ticks catch up. | U |
| T3 | Skip works while paused. +30 s works only during rest. | U |
| T4 | The original reference tests (18) still pass: voice sequencing, no overlap, whole-word countdown entry, clip format. | U (`npm run test:reference`) |
| T5 | Card #01 as printed compiles to 38:30; the 3×3 card to its formula. **Templates: 4x2 = 50:15 (3015 s), 3x3 = 51:15 (3075 s), Friday Circuit = 46:30 (2790 s) before stretches and 53:30 (3210 s) with them.** 4x2/3x3 produce 3 between-set blocks of 3:45 and the 14 named stretches. | U (`shared/templates.test.ts`) |
| T6 | "That's halfway" plays once per work interval at exactly half its length; never in rests or block items (configurable); skipped under 10 s or within 1.5 s of the countdown; never replayed after pause/resume or skip; queued behind other cues; shown on screen even with sound off. | U · P (fake clock) · D (listen on iPhone) |
| T7 | The Friday Circuit runs 13 stations × 3 rounds in the same order, with Run and Break between rounds and the lightning round at 0:30/0:10; the timer says "Round 2 of 3 · Station 5 of 13". | U · P |
| T8 | Every work interval opens with its exercise's own recorded name: the first, after a rest, after a between-set block, every station in every round, after Skip. A missing clip falls back to the recorded "Start." (never silence, never a browser voice). Renamed exercises keep their clip. | U (every template, example and card) · P · D (listen) |
| T10 | **Back** (`docs/timing-rules.md` → Back): more than 3 s in restarts the exercise from its full length, from now. In its first 3 s, or within 3 s of the previous Back, it goes to the previous exercise, passing over rests, switches and breaks. During a rest it goes to the exercise just finished, and a +30 is dropped. The lead-in, and the first exercise's first 3 s, go to the lead-in. After the end it runs the last exercise again. Paused stays paused. Cues: the arrival's "Start [name]." (paused: on Resume); its countdown and halfway once for that run; nothing of the step left plays late. The progress bar and the "Set · Round" line follow at once. Offline it works, the snapshot is unchanged and "started" is sent once. TV ← = Back. Four controls fit a 320 px iPhone SE at the largest text. | U (`src/timer/back.test.ts`: every case, blocks, circuits, stations, closing) · P (`e2e/timer-back.spec.ts`, iPhone WebKit and desktop; `e2e/pwa.spec.ts`: no update banner) · D (listen on iPhone; the TV's ← key) |
| T9 | Start / Start again: "Starting in ten seconds.", a 10 s timer ending with the device's countdown (3 s Beeps: three low, one high), then the first exercise's name; Skip starts it now; not in workout times; not on Resume. | U · P · D |

## Installable app and offline

| ID | Test | Status |
| --- | --- | --- |
| O1 | Installable as **Annie Exercises** (manifest name and short name, `apple-mobile-web-app-title`, standalone, theme `#1f2b1d`), icons 192/512/maskable and the Apple touch icon; the Install button where the browser offers one, otherwise "Add to Home Screen" steps for the browser in use (iPhone Safari, iPhone Chrome, other iPhone browsers, Android Chrome, desktop Chrome/Edge, Mac Safari), hidden once installed. | U (`src/pwa/install-guide.test.ts`) · P (production build; `e2e/install.spec.ts` with Safari and Chrome iOS user agents) · D (install on iPhone Safari and Chrome, iPad, Mac/PC Chrome) |
| O2 | A workout opened once online runs start to finish with no connection: the app reopens, every cue plays (lead-in, each "Start <name>.", halfway, done), its pictures show. Only its clips and pictures are cached, not all 124. | P (`e2e/pwa.spec.ts`, airplane mode in the browser) · D |
| O3 | The voice files come from the cache byte for byte (SHA-256 of `voice.js`, `phone-audio.js`, `voice-track-time.js`, the halfway clip and the workout's clips equals the files). | P |
| O4 | Signing out wipes the person's saved Today, workouts, clips and pictures; someone else signing in (even without a sign-out) never sees them, online or offline. `/api` answers are `no-store` and never cached by the service worker. | P · U |
| O5 | A new version never reloads a running or paused timer; after the workout, "A new version of the app is ready · Reload" appears, and the reload is the person's tap. | P |
| O6 | Clients never download Studio code; the main bundle is under 500 kB. | P · build |
| O7 | On a real iPhone, as a Home Screen app: steps in "Real-device QA" → Offline rows below. | D |

## Real-device QA plan (before Annie uses it with a client)

Run one full 4x2, one full 3x3 and one full Friday Circuit on each row of the matrix below. On each run, listen for:
- the opening "Start …" is never clipped (it plays only after audio is confirmed running)
- countdown numbers are always whole words, never cut mid-word, including after +30 s and after Skip
- the next cue straight after an interval ends (no "Time."), with no overlap
- "That's halfway." at each work midpoint, never clipped by the countdown
- the 3 s countdown (default), and beeps when chosen
- "You are all done." at the end
- after **Back**: the exercise's own "Start …" straight away, with nothing left over from where you were (no late "Rest.", count or halfway)
- the next move is readable during the 15 s rest from about 2 m (phone) or across the room (TV)

| Device / setup | Specific checks |
| --- | --- |
| iPhone, Safari tab | Silent switch on and off. Volume. Screen stays awake while running, and while paused (15 min). Lock → returns paused with Resume. Paused, then the app closed (swipe it away) → reopening the workout shows it paused at the same place. |
| iPhone, **Home Screen app** | Same as above, plus: signs in inside the installed app (separate storage), and the session persists for weeks. |
| iPhone + **podcast playing** (Apple Podcasts / Overcast) | The voice plays over the podcast. The podcast keeps playing (audio session "playback" routing from phone-audio.js). Nothing ducks for too long. |
| iPhone + **AirPods / Bluetooth** | Countdown alignment with the on-screen clock given Bluetooth latency of about 150–250 ms. Record the observed offset. |
| iPhone, **Wi-Fi off after Start** | The whole workout finishes. Reopening Today offline shows the last loaded data. |
| iPhone **Home Screen app, airplane mode from the start** (O7) | Online: open the app, open a workout (wait for "Saved on this device"). Close the app fully (swipe it away). Airplane mode on. Open from the Home Screen: Today shows "You're offline" and the workout; Start it and let it run to the end (voice and pictures). Then sign out, sign back in: nothing of the previous person's shows offline. |
| iPhone **app update** | With the app open on the Home Screen, ship a change. Start a workout: no reload, no banner while it runs. Finish: "A new version of the app is ready · Reload". Tap it: the new version. |
| iPhone **after 2+ weeks unused** | Open the Home Screen app offline: iOS may have cleared its storage (see the iOS limits in the PWA notes). Expected: "Can't reach the app" or Today with no saved workouts, never another person's data. |
| iPad, portrait and landscape | Layout switch and controls. |
| Laptop (Chrome and Safari) → **Annie's actual TV over HDMI** | Readable from the back of the room. Keyboard controls (← back, → skip, Space, +, M). Screen saver doesn't kick in. |
| iPhone/iPad → **AirPlay mirroring to Annie's TV** | Letterboxing is acceptable. Audio comes out of the TV or the phone, as Annie prefers. Lag between phone and TV. |
| Incoming call / Siri mid-interval | It pauses, and Resume continues correctly. |
| Low Power Mode | Timer accuracy over 45 minutes (drift under 1 s, because the timer is deadline-based). |

Record results in `docs/qa-log.md` with the date, device, iOS version and outcome.
