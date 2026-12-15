# Setting up Paul's "Annie App" project (Luke's checklist)

Do this with Paul, in person or on a call: some steps need his sign-ins and his two-step codes. About an hour. Nothing here needs a password written down: Paul types his own, into the service's own page. Tick each line.

## 1. Paul's Claude
- [ ] Paul's Claude account is on **Pro** or higher (`docs/family-project-plan.md` hole 7).
- [ ] The **Claude desktop app** is installed on his laptop and signed in.
- [ ] A **project** called **Annie App**. Paste the text from `family/project-instructions.md` (below its line) into the project's **Instructions**.
- [ ] Leave the project's memory as it is: what matters is written in the repo, so a new chat starts with everything.

## 2. GitHub (the code)
- [ ] In Paul's Claude settings, connect **GitHub** with **Paul's** GitHub account, and allow the Claude app on the `pauldmyer/annie-workout-app` repository. Claude needs to push branches and open pull requests there.
- [ ] Check: in a chat in the project, "Which repositories can you reach?" lists `pauldmyer/annie-workout-app`.
- Commits and merges then happen as Paul, which is what lets Vercel (Hobby) deploy them (hole 6).

## 3. Vercel (the live app)
- [ ] In Paul's Claude settings, connect the **Vercel** connector, signed in as Paul, with the team **Annie Exercises**.
- [ ] Let Claude's cloud workspace reach the live app (its network blocks unknown sites, so `/api/health` fails without this): in the project's settings → **Cloud environment** → the gear beside the selected environment → **Network access**, keep **Limited** with **Allow package managers** ticked, and add `app.annieeatsandexercises.com` under **Allowed domains** (steps: https://code.claude.com/docs/en/cloud-environments#network-access). Or say yes when Claude asks for it on a card the first time it checks the app. Only that one site: nothing else is needed.
- [ ] **The nightly backups' private store** (once): in Vercel, team **Annie Exercises** → **Storage** → **Create** → **Blob** → name `annie-backups`, access **Private** → connect it to the app's project for **Production** and **Preview**, with the environment variable prefix `BACKUPS` (leave the read-write token box unticked: Vercel signs the app in by itself). Redeploy production (or merge anything). Nobody sees or copies a key.
- [ ] Check: "Is the app healthy, and are there any errors in the last day?" (the `sweep` skill reads `/api/health` and the error log). After the first night, `/api/health` shows `lastBackup`.

## 4. The Annie App folder
- [ ] On Luke's Mac, in the repo: `npm run family:package -- --voice ~/.cache/annie-voice/supertonic-3`. It checks the voice files against the approved list and makes `dist-family/Annie App (with voice).zip` (about 350 MB). (Without `--voice`: a small zip, and copy `supertonic-3` into `voice-model/` by hand.)
- [ ] AirDrop it to Paul's laptop and unzip it into **Documents** (so it's `Documents/Annie App`).
- [ ] In the Claude desktop app: open the project, start a chat, **+ → Add folder → Annie App**.
- [ ] Spare copy: drag the same **Annie App** folder into Paul's **Google Drive**.
- [ ] Check: "List what's in the Annie App folder." Claude sees `README.md`, `Looking after the app.md`, `backups`, `voice-model`.

## 5. Paul's browser
- [ ] Paul's **Chrome**: signed in to the app as a trainer (`https://app.annieeatsandexercises.com`, his own email) and to **vercel.com**.
- [ ] **Claude in Chrome** installed and signed in to Paul's Claude, for the times Claude needs to look at the Studio with him.
- [ ] The Claude desktop app's **built-in browser** signed in to the app as Paul (open `https://app.annieeatsandexercises.com` there once; he types his own email and code). That's how Claude fetches a fresh backup by itself.
- [ ] The first time Claude files a backup, it asks to see Paul's **Downloads** folder (read-only): say yes. It only picks up the newest `annie-workouts-*.json`.
- [ ] The app on Paul's iPhone Home Screen (trials are easiest to check on the phone).

## 6. Prove it works (harmless test runs)
- [ ] **A backup:** "Make a backup." Claude fetches one itself through the built-in browser, files it in `backups/`, and says what it holds (counts only). Paul taps nothing.
- [ ] **The voice:** "Check the voice works." Claude runs `bash tools/setup-voice.sh <the voice-model/supertonic-3 folder>` and says "Same voice". Nothing is recorded or shipped.
- [ ] **A real ship, as Paul:** "Put today's date in the setup-check line at the bottom of docs/where-things-are.md." Claude opens a pull request; once the checks pass, it sends the trial link; Paul says **"ship it"**; Claude merges, and `/api/health` shows the new version. This proves Paul's merges deploy (hole 6).
- [ ] **A how-to:** "How do I move Thursday's workout to Friday?" (the `app-help` skill: steps, no changes).
- [ ] **A check-up:** "Check for anything missing." (the `sweep` skill: a short list, nothing changed).

## 7. The rehearsal
- [ ] Before Christmas, Paul runs the three requests in `family/REHEARSAL.md` with Luke watching.

## After the reveal
- [ ] Tell the project: "Annie knows about the app now." Claude stops treating Annie's address as off limits. Then update `docs/family-context.md` and `CLAUDE.md` (the surprise lines) in a pull request.
- [ ] Annie uses the same project on Paul's account, on his laptop. She decides about her content, Paul about accounts and money.
- [ ] Settings → Admin → **Email to clients** on, when Annie is ready to invite her clients.
