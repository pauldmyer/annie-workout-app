---
name: app-help
description: Answer Paul's or Annie's "how do I…", "where is…", "what does … mean" and "why does a client see (or not see) …" questions about Annie's Workout App in plain steps with the screens' own words. No code, no branch, no change. Use for any question about using the app; hand over to another skill only if they then want something changed.
---

# App help

They want to know how to do something in the app. **Answer; don't change anything.** No branch, no tests, no links to code.

## How to answer

- **Steps, in the screen's own words, in bold**: "Open **Clients**, tap the person, then **Remove client**." The words are in `docs/glossary.md`; use them exactly, even where you'd say it differently.
- At most about five steps. Say where a phone and a laptop differ (a laptop has the menu on the left; a phone has tabs along the bottom; on a laptop you can drag in Schedule, on a phone you tap **Move to…**).
- If it can't be done in the app, say so plainly and offer the change: "The app can't do that yet. Want me to plan it?" Then the right skill takes over (`ship-a-change` and friends), only after their yes.
- Don't guess. If the docs below don't settle it, read the screen's code (read-only) or open the trial version and look. If you're still unsure, say what you'd check and ask.

## Where the answers are

| Question about | Read |
| --- | --- |
| The words on the screens | `docs/glossary.md` |
| Looking after the app, Settings, undoing, "the app is down" | `MAINTAINING.md` |
| How a screen works and why | `docs/product-spec.md` |
| Addresses and accounts (never passwords) | `docs/where-things-are.md`, `docs/ACCOUNTS.md` |
| Who's who, the classes | `docs/family-context.md` |
| Timing, the countdown, the voice | `docs/timing-rules.md` |
| Something not decided yet | `docs/open-decisions.md` (say it's still open, and whose call it is) |

## Quick answers (check the glossary for exact words)

- **Send a workout:** **Build** → pick a template (or **Your templates**) → add moves → **Preview & send** → the class or one person, and the day → **Send to …**.
- **Move, copy or take down a workout:** **Schedule** → tap it → **Move to…**, copy it to another day, **Edit as a new workout**, or **Take it down**. On a laptop you can drag it to another day; **Undo** puts it back. Moving never emails anyone.
- **Do a workout yourself (a trainer taking the class):** **Schedule** → tap the workout → **Do this workout** (also on the Sent screen and a past workout). A Friday Circuit asks which station you start at.
- **Phones following the class TV:** clients open today's class workout and tap **Join live class** (not Start). Their phone waits, then follows the TV's Start, Pause, Skip, Back and +30. Their sound is off unless they turn it on. Nothing to do on the TV: running it is what leads. On a Friday Circuit they pick their station, then **Join live class**.
- **A new workout doesn't show up yet:** tap **Refresh** at the top of **Today** (clients) or **Schedule** (trainers).
- **Run it on the TV:** **Schedule** → tap the workout → **Run on TV** (or **Run on TV** right after sending). For a Friday Circuit, **Print station signs** is there too. On an iPhone or iPad, tap **Print** on that page, then choose **Print** in the list that opens (scroll down).
- **Invite a client:** **Clients** → **Invite someone** → name, email, their class → **Add invite**. While **Email to clients** is off, copy the link it shows and send it yourself. (Annie decides when it goes on, and Paul gives the yes and turns it on.)
- **Change or remove a client, or put them in a class:** **Clients** → tap the person → change the name or email and **Save**, tap a class, or **Remove client** (it asks "Are you sure…?" first; it can't be undone).
- **Classes (6:15 Crew, 7:30 Crew):** **Clients** → **Your classes**. **Class workouts**: **Everyone sees every class** (now) or **Only their own class**.
- **Who sees what:** a class workout reaches every client while **Everyone sees every class** is on; a "One person" workout only that person. Clients see today's and recent workouts; **Settings → Admin → Clients and upcoming workouts** lets them see the rest of the week.
- **Add a trainer:** **Settings → Admin → Trainers** → their email → **Add a trainer**. Nothing is emailed; they sign in with a code.
- **A move's form video:** **Exercises** → tap the move → **Add your form video** (or paste a YouTube link). If an iPhone video won't play on a laptop: iPhone **Settings → Camera → Formats → Most Compatible**, record again, **Replace video**.
- **Review a picture:** **Exercises → Pictures** → **That's my version** or **Needs a change** (with a note).
- **Turn a move's picture off:** for one workout, tap the move in the builder → **Show animation in the timer**; for new workouts, in **Exercises** → the move → **Show this picture in workouts**.
- **Warm-up and stretches:** **Settings → Admin → Warm-up & stretches** (including whether Friday Circuits get the warm-up).
- **The countdown sound:** clients choose it on the timer (the **3s · Beeps** button); new phones start with **Settings → Admin → Workout defaults**.
- **Save a workout as a template / star a favorite move:** in the builder, **Save as template**; in the move picker, the star.
- **A move that isn't in her exercises yet, while building:** in the move picker, **Create a new move** under the search (it says **Create "…"** once you type). Fill in the form and **Add move**: it's saved to **Exercises** and comes back picked; tap **Add**. (Its picture and spoken name come later: the `new-exercise` skill.)
- **Something from Claude:** open the link on the laptop, or on a phone **Build → Paste from Claude** and paste the code. Nothing is sent until you tap **Send** (or **Save**).
- **Listen to the timer's names:** **Settings → Admin → Voice check**.
- **A backup:** nothing to do. The app saves one every night and keeps the last 30 (**Settings → Admin → Data and status → Automatic backups**, where any of them downloads). For one right now: **Download a backup** on the same page (the `backup` skill).
- **Report a problem:** the bottom of any Studio page, or **Settings → App** for clients. It records the screen and the time for Claude.
- **Install on a phone:** the picture guide is linked in every invite email (the address is in `shared/links.ts`; send it to anyone stuck). iPhone Safari: the three lines (or three dots) by the web address → **Share** → **View More** → **Add to Home Screen** → **Add**. iPhone Chrome: Share in the address bar, then the same. Android Chrome: ⋮ → **Install and create shortcut** → **Install**. The app shows the steps itself the first time.
- **Watch the Christmas welcome video again:** **Settings → Admin → Welcome video** (trainers only).
- **Pausing mid-workout / "should I keep my screen on?"** (Dec 23 2026): no need to change the phone's Auto-Lock. While paused the screen stays on for up to 15 minutes; if the phone locks or closes the app anyway, opening the same workout again the same way (**Run on TV**, **Do this workout** or **Start**) within 3 hours shows it paused where she left off: tap **Resume**, or **Start from the beginning instead** for the next class. Closing the timer with the **X** (**Leave**) starts it over next time. If the screen still goes dark while paused: check **Settings → Keep the screen awake** is on.
- **No sound from the timer** (Dec 21 2026):
  - First the phone: volume up, Silent Mode off, no AirPods or Bluetooth speaker still connected, and the sound button at the top of the timer on. **Test the sound** on the start screen plays the voice.
  - If the phone put the sound to sleep (a call, the lock screen, another app), the timer shows **Tap to turn the sound back on**: tap it. Any tap on the timer (**Pause**, **Resume**, **Skip**) wakes it too.
  - **Getting the voice ready…** means a slow connection: it starts talking by itself when ready.
  - An older iPhone (before iOS 17) says on the start screen that **Silent Mode mutes the voice**: turn Silent Mode off.
  - Still quiet: **Report a problem** right after; it includes what the sound did on that phone (the `fix-it` skill reads it).
- **The TV shows the picture but no sound (AirPlay):** the order is the **Welcome tour**'s: open the workout in **Schedule** → **Run on TV** → Control Center → **Screen Mirroring** → pick the TV → **Start**. If the sound stays on the phone, open Control Center, press and hold the music tile, tap the AirPlay icon and pick the TV. A YouTube video in Safari is a quick check: if it plays through the TV and the timer doesn't, it's the app (the `fix-it` skill).
