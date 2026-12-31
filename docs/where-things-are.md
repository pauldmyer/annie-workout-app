# Where things are

Addresses, accounts and folders. **Never passwords, keys or codes**: they aren't written anywhere, and Claude never asks for one. Details of each account: `docs/ACCOUNTS.md`.

## The app

| What | Where |
| --- | --- |
| **The live app** | `https://app.annieeatsandexercises.com` |
| Is it running? | `https://app.annieeatsandexercises.com/api/health`: `"ok": true` and `version` (the code it runs) |
| **Trial versions** | One per change, linked in the pull request (Vercel's comment). Made-up people; private to Paul's Vercel account. |
| The Studio (trainers) | the live app → sign in with a trainer's email → **Studio** |
| **The home screen picture guide** (linked in invites) | `https://docs.google.com/document/d/1zeGdO2ZXtjvdPcF_kih9x6UlRISFGGz1Ns7CJUVptPk/view`: a Google Doc in **Luke's** Drive, shared as "Anyone with the link can view". The app's copy of the address is in `shared/links.ts`. |
| Annie's website | `annieeatsandexercises.com` (Squarespace, under Annie's login: never change it or its DNS) |

## Accounts (all Paul's)

| Account | What's there |
| --- | --- |
| **GitHub** `pauldmyer/annie-workout-app` | The code and everything Claude works from. Every change is a pull request; the checks run there. |
| **Vercel** team "Annie Exercises", project `annie-workout-app` | Runs the live app and builds trial versions. **Deployments** (for **Instant Rollback**) and **Logs** (for errors). |
| **Upstash** (inside the Vercel project) | The database: exercises, workouts, clients, sign-ins. Only reached through the app. |
| **Vercel Blob** `annie-videos` (inside the Vercel project) | Annie's form videos (1 GB free). |
| **Resend** | Sends sign-in codes and invites from `workouts@mail.annieeatsandexercises.com`. |
| **Claude** | Paul's account: this project. Annie uses it here too. |

## Paul's laptop: the **Annie App** folder

Set up by Luke (with a spare copy in Paul's Google Drive). The code isn't here: each session takes it fresh from GitHub.

| Folder or file | What it's for |
| --- | --- |
| `README.md` | One page for Paul: how to ask, what "ship it" means, when to call Luke |
| `backups/` | Copies Claude saves itself (the `backup` skill). Never in the repo or a chat. The app's own nightly copies (the last 30) are in its private **annie-backups** store, listed in Settings → Data and status. |
| `voice-model/supertonic-3/` | The timer voice's model files (about 380 MB). The `exercise-voice` skill copies them into its workspace (`tools/setup-voice.sh`) to record new names in exactly Annie's voice. Never change these files. |

## In the repo (for Claude)

| What | Where |
| --- | --- |
| How to work with Paul and Annie | `CLAUDE.md` → Maintainer mode |
| Skills (one per kind of request) | `.claude/skills/<name>/SKILL.md` |
| Who's who, the classes | `docs/family-context.md` |
| The app's words | `docs/glossary.md` |
| Paul's own one-page guide | `MAINTAINING.md` |
| What's going on now | `HANDOFF.md` → "Where things stand" |
| What changed | `CHANGELOG.md` |
| Not decided yet | `docs/open-decisions.md` |
| The family project's plan and log | `docs/family-project-plan.md` |

_Setup check (Luke's checklist, `family/SETUP.md` §6, the first change shipped from Paul's project): Dec 30 2026._
