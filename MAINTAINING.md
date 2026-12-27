# Looking after Annie's app

*For Paul and Annie.*

**How it works:** the app Annie and her clients use is the **live version**. When you ask Claude for a change, Claude builds a **trial version** first: a private copy with its own link. Nothing changes for Annie until you look at the trial and say **"ship it"**.

## Ask for a change
1. On your laptop, open the **Claude** app → the **Annie App** project → start a new chat. (Keep the Claude desktop app open while you work: it's how Claude reaches the Annie App folder.)
2. Describe what you want in plain words, the way you'd tell a person. For example: *"Annie wants the rest timer to say 20 seconds by default"* or *"Maya can't see today's workout."*
3. Claude repeats back what it understood and shows a short plan. If that isn't right, say so. Nothing happens until you say **yes**.
4. Claude makes the change and runs its checks. Then it sends you a **trial link**, and a screenshot when that helps.

## Just asking
- **"How do I …?"** (send a workout, move one, invite someone, put a client in a class…): Claude answers with the steps and the screen's own words. Nothing changes.
- **Backups happen by themselves.** The app saves a copy of everything every night and keeps the last 30 (**Settings → Admin → Data and status → Automatic backups**). When Claude needs a fresh copy, it gets one itself through your laptop's browser and files it in **Annie App → backups**. You only hear about it before something is deleted.

## Things you'll ask for most
Say it in your own words. Here's what Claude will do, and what you check.

1. **"The app is doing X. Fix it."**
   Claude reads the app's logs, makes the problem happen on its own copy, fixes the smallest thing that's wrong, and sends you a trial link. Nothing goes live until you say "ship it". If someone saved a **Report a problem**, paste its text: it tells Claude the time, the screen and the device. If people can't use the app right now, Claude first tells you how to roll back (see "Undo a change").
2. **"Annie added exercises without pictures."** Tell Claude: *"add pictures for the new exercises."*
   Claude checks how each move is done (Annie's own cue comes first), draws it in the same style as the others, checks it at every size the app uses, and sends you a trial link. On the trial link, open **Exercises → Pictures** to see them moving. Nothing changes for clients until you say "ship it".
   Afterwards, Annie looks at each new picture in **Exercises → Pictures** and taps **That's my version** or **Needs a change** (with a note saying what's wrong). Claude never approves a picture itself.
   **If Annie asks for a change:** tell Claude *"Annie wants a change to the ___ picture"* and paste her note (or attach a backup: Studio → bottom of any page → *Download a backup*). Claude redraws it, and it goes back to Annie as waiting for her review.
3. **"Change a template default."** (for example: "the break between sets should be 1:45")
   Some defaults are a tap in the app, and Claude just tells you where (Settings → Admin: **Workout defaults**, **Warm-up**, **Stretches**). For the rest, Claude changes that one value in the single settings file for templates, tells you the new total time to confirm ("a new 4x2 will be 52:30"), and sends a trial link. Open a new workout from that template and check the total time. Workouts already sent, drafts and Annie's own templates don't change.
4. **"Import more exercises."** (attach the file or zip Annie sent)
   Claude first does a practice run and shows you a short report: new moves, ones that matched existing moves, anything that disagrees, and anything missing. Nothing changes until you say "go ahead". After you ship, Annie's new moves appear in her exercise list. Anything she already edited in the app is kept.

5. **"Annie's video won't play."**
   Usually it's the iPhone's video format, which some laptops can't play (clients then see "Open video"). Ask Annie to set her iPhone to **Settings → Camera → Formats → Most Compatible**, record again, and use **Replace video** in Exercises. A YouTube link (unlisted works) always plays. If it still won't play, tell Claude which exercise and which device.
6. **"Turn a move's animation off."**
   Annie can do this herself. For one workout, open it, tap the move, and switch off **Show animation in the timer**. For new workouts from now on, go to Exercises, open the move, and switch off **Show this picture in workouts**. Workouts already sent keep what they had.
7. **"Video storage is full."**
   The free plan holds 1 GB of Annie's videos. Options, cheapest first:
   - use YouTube links (unlisted) instead of uploads: they take no space
   - ask Claude to **clean up videos that nothing uses any more** (it makes a backup first and asks you before deleting)
   - upgrade Vercel (costs money; talk to Luke)
8. **"An exercise says just 'Start' instead of its name."**
   That exercise has no recorded name yet, usually because Annie added it in the app. Tell Claude: *"record voice for new exercises."* Claude will ask for a backup (to see her new moves) and use the voice files in your **Annie App** folder (keep the Claude desktop app open on your laptop). It records the name in the same voice and gives you a page to listen. Annie or Luke says yes, then you ship it.

9. **"Build Thursday's class"** (or **"add an exercise"**) once the family project is set up.
   For a workout, Claude asks a few things one at a time (which template, focus, equipment, who and when), looks at Annie's own moves, favorites and recent workouts (from a backup), and suggests the moves set by set. Ask for swaps, then say "build it". Claude makes a link (and a short code). Open the link on the laptop, or on a phone paste the code in **Build → Paste from Claude**. The workout opens as a draft with the class and day already chosen; check it and tap **Send**. A move marked **Not found** isn't one of Annie's: tap it and pick one. A new exercise opens in the new-move form; check it and tap **Save**. Nothing goes out until you tap. After you save a new exercise, Claude asks for a backup and then gives it its picture and its spoken name in one change (one "ship it").
10. **"Check for anything missing."**
   Claude looks at the live app and a backup, then gives you a short list: what needs doing (a new move with no picture or name, a picture Annie wants changed…) and what's just worth knowing (pictures waiting for Annie, class days with no workout yet, an invite that ran out). Nothing changes until you pick one and say yes.
11. **"The timer has no sound."** (Dec 21 2026)
   Usually the phone: the volume, Silent Mode, AirPods still connected, or the sound button at the top of the timer. If the phone put the sound to sleep, the timer shows **Tap to turn the sound back on**. On the TV through AirPlay: open the workout in **Schedule**, tap **Run on TV**, open Control Center → **Screen Mirroring** → pick the TV, then tap **Start**. If the sound stays on the phone, open Control Center, press and hold the music tile, tap the AirPlay icon and pick the TV. If it's still quiet, tap **Report a problem** straight away (it records what the sound did) and paste it to Claude.
12. **"The phone locked while the workout was paused."** (Dec 23 2026)
   Nothing is lost, and there's no need to change the phone's Auto-Lock. While a workout is paused the screen stays on for up to 15 minutes. If the phone locks or closes the app after that, open the same workout again the same way (**Run on TV**, **Do this workout** or **Start**) within 3 hours: it's paused where you left off, so tap **Resume**. Teaching the same workout to the next class? Tap **Start from the beginning instead**. Closing the timer with the **X** starts it over next time.
13. **"How does a client put the app on their phone?"**
   Send them the picture guide: https://docs.google.com/document/d/1zeGdO2ZXtjvdPcF_kih9x6UlRISFGGz1Ns7CJUVptPk/view (iPhone and Android, step by step). Every invite email links it, and so does the page a client sees when they open their invite on a phone. If a phone no longer matches the pictures, tell Luke: the guide is in his Google Drive.

## Check the trial on your phone
- Open the trial link. If Vercel asks you to sign in, use your Vercel account. Trial links are private to you.
- Trial versions use made-up people (Maya, Jordan…), never Annie's real clients.
- Try what you asked for. If something looks wrong, tell Claude what you saw.
- Every change works and looks the same on a phone and a computer. Claude checks both and sends screenshots of each; if you can, open the trial link on a computer too.

## Ship it
- When you're happy, tell Claude **"ship it"**. Claude merges the change, and the live version updates within a couple of minutes.
- People who have the app open (or on their Home Screen) see **"A new version of the app is ready · Reload"** the next time they're not in the middle of a workout. Nobody's workout is ever interrupted by an update.
- Claude can't ship until its automatic checks pass. If they fail, Claude fixes them first.

## Undo a change
- **Fastest (about a minute):** on vercel.com, open the project → **Deployments**. Find the last version that worked and choose **Instant Rollback**. Then tell Claude *"I rolled back"*, so the next change starts from the right place.
- **Tidy:** tell Claude *"undo the change about ___"*. It makes a new trial version that reverses it, and you ship that as usual.
- Undoing a change never deletes workouts or clients.

## If the app is down
1. Open the app's address followed by **/api/health**. "ok": true means the app is running.
2. Open **vercel.com → the project → Logs**, and screenshot anything red.
3. Start a Claude session: *"The app is down. Here is what I see:"* and paste the screenshot. If Annie used **Report a problem** in the Studio, paste her report too.
4. If it's class time and nothing works, roll back (above) first, then investigate.

## Keep it safe
- **Never paste a password, key or code into Claude** or anywhere else. Claude never needs one.
- Before any change to saved data, Claude saves a fresh copy first (through your laptop's browser) and tells you it did. A box pops up asking to save a file: tap **Save**. Claude tells you just before. If the browser isn't signed in, it asks you to tap **Settings → Data and status → Download a backup**, once.
- Claude always asks before anything that costs money or sends email.

## Schedule (in the Studio)
The first tab shows what runs on which day (a week on the phone, a month on a computer). Tap a workout to **move** it to another day (nothing about the workout changes, nobody gets an email, and anyone in the middle of it carries on), **copy** it to another day, **edit it as a new workout**, **take it down**, preview it or run it on the TV. On a computer you can also drag it to another day; **Undo** puts it back. Tap **+ Schedule** on any day from today to put a workout there.

## The app's words (since Dec 2026)
In the app, "publish" is now **send**: **Preview & send**, **Send to class** (or **Send to Maya**), **Sent**, **Send again**; "unpublish" is **Take it down**. If Annie or a client says "send", it's the same thing. (Claude may still say "publish" when talking about the code: that's fine.)

## Settings (in the Studio)
Most everyday changes need no code: open the Studio → **Settings**. Settings is a short list: **Account, Timer, Display, Offline, App** and **Admin**; tap one to open it, and the arrow at the top goes back. Admin is a list of its own (below).
- **Display:** Appearance (Automatic follows the phone's light or dark mode; or always Light, or always Dark) and the text size. Both are saved on that phone or laptop only.
- **App → Welcome tour:** the short welcome trainers see once, the first time they open the Studio (it never sends anything).
- **Add or remove a trainer** (someone who can open the Studio): Settings → Admin → **Trainers**. Type their email and tap **Add a trainer**. No email is sent: they open the app, type their address and get a code. **Remove** takes their access away and signs them out. The owners (Annie, you, and anyone else listed in Vercel as `TRAINER_EMAILS`) can't be removed here, and that's on purpose: to change the owners, ask Luke.
- **Send email to clients:** the safety switch. **Annie decides when it goes on (they're her clients), then Paul gives the yes and turns it on, because it sends email.** While it's off, only trainers get sign-in codes and invites aren't emailed (Clients shows a link to copy instead), and every Studio page says so.
- **Pictures clients see:** "All except Needs a change" or "Approved only" (before clients join: Approved only).
- **Class schedule:** the days the class meets (and the time, just for show). Schedule then flags a class day with no class workout yet.
- **Clients can see upcoming workouts:** Off (as before), or This week (their own workouts for the rest of the week).
- **Workout defaults:** work and rest for new blank workouts, and the countdown for phones that haven't picked their own.
- **Welcome video:** the Christmas video that introduced the app to Annie, to watch again. Only trainers can open it.
- **Data and status:** Download a backup, what's running, and **Send a test email to me**.

## When to call Luke
- The app is down during class and rolling back didn't help.
- Anything about money, plans, passwords or keys, or the domain.
- Claude suggests deleting or changing saved data, and you're not sure.
- Annie's timer voice sounds different or wrong.
- A client says they can see someone else's workout. Roll back first, then call.
