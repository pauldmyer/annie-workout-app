---
name: backup
description: Get, keep and use a backup of Annie's Workout App's live data (her exercises, workouts, schedule, clients, settings). Use before any change to saved data (deleting or renaming moves in bulk, cleaning up videos, anything that rewrites stored data), when Paul or Annie says "make a backup", or when another skill needs Annie's real exercises, templates or favorites (design-workout, new-exercise, picture notes).
---

# Backup

A backup is one file, `annie-workouts-<date>.json`, of everything in the live app: Annie's exercises (with her favorites and videos' links), picture reviews and notes, drafts, her own templates, every workout sent, the clients list, Settings (classes, class days, warm-up, stretches) and the trainers. **Only a trainer can download it, from the live app.** You never can by yourself, and you never need a password: a person taps one link.

## When

**Don't download a new one by default** (Luke, Dec 31 2026: every download makes a **Save** box pop up, and it came up on every change). The app already backs itself up every night.

- **Changes to pictures, voice, wording, screens, printing or timings:** no backup needed. Don't ask for one.
- **When a skill needs Annie's real data** (her bank in the repo is only the starting set): first use the newest file in **Annie App → backups**. Get a new one only if what you need was added or changed after that file's `exportedAt`: they say so, or it isn't in the file. Then get one, once, and reuse it for the rest of the day.
- **Always a fresh one before a data change** (changing or deleting what's saved in the live app), and get the file *before* you start.
- When Paul asks, and as part of a monthly look-over (the `sweep` skill).

## The app backs itself up every night

Since Dec 2026 the live app saves this same file every night to private storage and keeps the last 30 (`server/backups.ts`; **Settings → Admin → Data and status → Automatic backups** lists them, and any of them downloads). So Annie's data is always safe to within a day, and **Paul never has to remember to make one**. `/api/health` shows the day of the last one (`lastBackup`); the `sweep` skill flags a missed night.

## Getting one yourself (Paul shouldn't have to)

When you need a new one (**When**, above), get the file yourself. Don't ask Paul to tap anything unless both ways below fail, and don't make him think about backups: say "I'll grab a copy of Annie's latest first."

1. **Through the browser that's signed in to the app as a trainer** (the Claude desktop app's built-in browser, or Claude in Chrome; Paul signs in there once, with his own email and code. Never sign in for him).
   - **First say why, in one line:** "I need Annie's new move, so a box will pop up asking to save a file: tap **Save**." The desktop app asks before its browser saves any file. That's its safety check: don't look for a way around it, and don't read the data from the page instead. The file is the one way.
   - Then open `https://app.annieeatsandexercises.com/api/export`. The browser saves `annie-workouts-<today>.json` to Paul's **Downloads**. Before a data change, this fresh copy is the one to use.
   - **The browser tool may answer that the page "was denied or failed".** That's expected: the export is a download, not a page, so nothing loads. Don't retry. Go to step 2 and look for the file; only if no new file is there after his Save is the download really missing.
2. **File it.** Through the desktop app's link to his laptop, look in **Downloads** for the newest `annie-workouts-*.json` from the last few minutes (the first time, ask for read-only access to his Downloads folder with one sentence of why: "so I can file the backup the app just saved"). Copy only that file into **Annie App → backups**, then into this workspace (`/tmp/backup/`). Never open or move anything else in Downloads.
   - **Never write over a backup.** If **backups** already has a file with that name (an earlier one from the same day), add the time to the new one's name (UTC, from its `exportedAt`): `annie-workouts-2026-12-15-2329.json`. Every backup is kept.
3. **No signed-in browser?** For reading her data (a workout, her favorites, picture notes), last night's automatic backup is fine: in the same browser, **Settings → Admin → Data and status → See all saved backups**, newest first, saves to Downloads the same way. If no browser is available at all, ask Paul in one sentence: "Could you open the app on your laptop, tap **Settings**, then **Data and status**, then **Download a backup**? I'll take it from there." Then file it as in step 2.

Then:

1. **Check it's real**: JSON with `"app": "annie-workout-app"`, a `format`, an `exportedAt`, and lists for `exercises`, `workouts`, `publications`, `clients`, `settings`. Say in one line what it holds ("172 exercises, 40 workouts sent, 23 clients"). If it isn't one, get it again. An older file is fine unless it's missing what you need; before a data change it must be from just now.
2. **Before a data change, say so plainly**: "I saved a copy of everything first (and the app keeps a copy from every night)."

## Keeping them

- Backups Claude fetches live in **Annie App → backups** on Paul's laptop (Luke keeps a spare copy of the folder in Paul's Google Drive). Keep every one; they're small. The app's own nightly copies stay in its private storage (the last 30).
- **Never commit a backup to the repo, never paste its contents into a chat, never upload it anywhere.** It has clients' names and emails. Summarize counts only.
- In this workspace, keep it in a scratch folder outside the repo (`/tmp/backup/`), and delete it when the session's work is done.

## Using one

- `npm run link -- <workout.json> --bank <backup.json>`: checks a workout against her real moves, classes and people (`design-workout`).
- `npm run art:notes -- <backup.json>`: Annie's picture reviews and "Needs a change" notes (`exercise-pictures`).
- Her own templates (`templates`), favorite moves (`exercises[].favorite`), recent workouts (`publications`) and class names (`settings.classes`).

## Putting data back

**There's no one-tap restore in the app.** A backup is the record of what was there, and the starting point for rebuilding something that was lost: a deleted exercise can come back through an "Open in app" link (`new-exercise`); a workout through a link to a new draft (`design-workout`). Anything bigger (many things lost, the database wiped, clients missing): **stop and call Luke.** Don't write to the live database yourself.
