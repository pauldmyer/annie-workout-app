---
name: backup
description: Get, keep and use a backup of Annie's Workout App's live data (her exercises, workouts, schedule, clients, settings). Use before any change to saved data (deleting or renaming moves in bulk, cleaning up videos, anything that rewrites stored data), when Paul or Annie says "make a backup", or when another skill needs Annie's real exercises, templates or favorites (design-workout, new-exercise, picture notes).
---

# Backup

A backup is one file, `annie-workouts-<date>.json`, of everything in the live app: Annie's exercises (with her favorites and videos' links), picture reviews and notes, drafts, her own templates, every workout sent, the clients list, Settings (classes, class days, warm-up, stretches) and the trainers. **Only a trainer can download it, from the live app.** You never can by yourself, and you never need a password: a person taps one link.

## When

- **Always before a data change**, and get the file *before* you start: "Before I change anything, please download a backup."
- When another skill needs Annie's real data. Her bank in the repo is the starting set; the live app has everything she's added or changed since. A backup is the true picture.
- When Paul asks, and as part of a monthly look-over (the `sweep` skill).

## How Paul (or Annie) makes one

Say it like this:

> In the app's Studio, scroll to the bottom of any page and tap **Download a backup** (or **Settings → Admin → Data and status → Download a backup**). It saves a file called `annie-workouts-<today's date>.json`. Please move it into the **backups** folder inside the **Annie App** folder, then tell me it's there.

On a phone the file goes to Files → Downloads; the laptop is easier. Then:

1. **Read it.** Through the desktop app's link to his laptop (the **Annie App** folder is connected), list `Annie App/backups/` and copy the newest file into this workspace. If the link isn't there, ask him to attach the file in this chat instead.
2. **Check it's real**: JSON with `"app": "annie-workout-app"`, a `format`, `exportedAt` from today, and lists for `exercises`, `workouts`, `publications`, `clients`, `settings`. Say in one line what it holds ("172 exercises, 40 workouts sent, 23 clients"). If it's old or isn't one, ask again.
3. **Confirm before you go on**: "Got it: today's backup is saved in Annie App → backups."

## Keeping them

- Backups live in **Annie App → backups** on Paul's laptop (Luke keeps a spare copy of the folder in Paul's Google Drive). Keep every one; they're small.
- **Never commit a backup to the repo, never paste its contents into a chat, never upload it anywhere.** It has clients' names and emails. Summarize counts only.
- In this workspace, keep it in a scratch folder outside the repo (`/tmp/backup/`), and delete it when the session's work is done.

## Using one

- `npm run link -- <workout.json> --bank <backup.json>`: checks a workout against her real moves, classes and people (`design-workout`).
- `npm run art:notes -- <backup.json>`: Annie's picture reviews and "Needs a change" notes (`exercise-pictures`).
- Her own templates (`templates`), favorite moves (`exercises[].favorite`), recent workouts (`publications`) and class names (`settings.classes`).

## Putting data back

**There's no one-tap restore in the app.** A backup is the record of what was there, and the starting point for rebuilding something that was lost: a deleted exercise can come back through an "Open in app" link (`new-exercise`); a workout through a link to a new draft (`design-workout`). Anything bigger (many things lost, the database wiped, clients missing): **stop and call Luke.** Don't write to the live database yourself.
