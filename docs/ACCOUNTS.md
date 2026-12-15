# Accounts and services

**Owner of everything below: Paul Myer.** Luke is a collaborator, not an owner. Paul creates each account himself. **Everything starts on a free plan**, sized for a free family-and-friends class. The table at the end says what would make anything cost money.

> **THE SURPRISE (top rule, Dec 2026).** The app is a Christmas surprise for Annie. Until Luke says it has been revealed, nothing may contact her or show up for her: no emails, invites, sign-in codes, shares or notifications to her address, and never test with it. The Squarespace account and the domain are under **Annie's login** (annieeatsandexercises@gmail.com), so Squarespace's own notices go to her: change nothing there that would make Squarespace write to her, and never change her existing DNS records.

> **Never share passwords, keys or codes in a chat, an email, or this repository.** Paste a secret only into the place it's used: Vercel's Environment Variables screen. Claude never asks for one. If anyone, including Claude, asks you to paste a key into a chat, say no.

**Where it stands (Dec 7 2026, night):** everything exists, on free plans. GitHub, Vercel (Hobby) and the Upstash database (option (a) below: the repository is **public for the build month** and goes back to private before launch), plus Resend, the app's address and Blob, which Paul did with his own Claude (**N1–N4, done**, below). `https://app.annieeatsandexercises.com/api/health` answers `{"ok":true,"store":"upstash","version":"27d1fb6"}`. Vercel Authentication is **off** while Luke tests on his phone; it goes back on before launch (HANDOFF.md → Launch checklist).

## The services

| Service | Owner | Plan | What it's for | Settings it gives the app |
| --- | --- | --- | --- | --- |
| **GitHub** | Paul's personal account (`pauldmyer/annie-workout-app`) | **Free**. Public for the build month (option (a)), private before launch. Luke is a collaborator. | Holds the code; runs the automatic checks on every change | None |
| **Vercel** | Paul's personal account (team "Annie Exercises", project `annie-workout-app`) | **Hobby** (free): personal, non-commercial use. One person only. | Hosts the app; builds a trial version of every change; runs the live version from `main` | Automatic: `VERCEL_ENV`, `VERCEL_GIT_COMMIT_SHA` |
| **Upstash Redis** | Created **inside Paul's Vercel project** through the Vercel Marketplace. No separate Upstash login. | **Free**: one database only (`annie-production`, Production) | Stores workouts, Annie's exercises, clients and sign-ins | Automatic when connected: the database address and token (`KV_REST_API_URL` + `KV_REST_API_TOKEN`, or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`; the app accepts either pair) |
| **Vercel Blob** | Created **inside Paul's Vercel project** (`annie-videos`, Public, iad1, Production only) | Included with Hobby: **1 GB stored, 10 GB transferred a month** | Annie's own form videos | When connected **with "Add a read-write token env var" ticked**: `BLOB_READ_WRITE_TOKEN` (plus `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY`, which the app doesn't use) |
| **Vercel Blob (backups)** | Created **inside Paul's Vercel project** (`annie-backups`, **Private**, Production and Preview, prefix `BACKUPS`) | Included with Hobby (a backup is a few hundred KB; the last 30 are kept) | The automatic nightly backups (`server/backups.ts`) | None to copy: Vercel signs the app in by itself (OIDC). The app reads whichever `BACKUPS…STORE_ID` or `BACKUPS…READ_WRITE_TOKEN` Vercel adds |
| **Resend** | Paul's account (pdmyer@gmail.com) | **Free** | Sends sign-in codes and invite emails from `mail.annieeatsandexercises.com` (us-east-1, Verified) | `RESEND_API_KEY` (Paul pasted it into Vercel: Production, Sensitive) |
| **Claude** (claude.ai) | Paul's account | A plan that includes Claude Code on the web | How Paul asks for changes after launch (see `MAINTAINING.md`) | None |
| **Domain** | Annie's `annieeatsandexercises.com`, registered on Squarespace **under Annie's login** (annieeatsandexercises@gmail.com) | Her existing plan | `app.annieeatsandexercises.com` for the app, `mail.annieeatsandexercises.com` for Resend's emails | None: our four DNS records only (N1, N2) |

Settings Paul types in himself (Vercel → Project → Settings → Environment Variables, **Production only**):

| Name | What to put | Where it comes from |
| --- | --- | --- |
| `AUTH_SECRET` | A random password, 40 or more characters | Generate it in Apple Passwords or 1Password, then paste it straight into Vercel. Don't save it anywhere else. |
| `APP_URL` | `https://app.annieeatsandexercises.com` (since Dec 7 2026, N1) | Annie's domain |
| `TRAINER_EMAILS` | The **owners**: Annie's address and paul@athian.ag (Dec 7 2026); Paul is adding Luke's (and maybe pdmyer@gmail.com). Owners always have Studio access and can't be removed in the app. Other trainers are added in Studio → Settings → Admin, not here. | Paul |
| `RESEND_API_KEY` | The key from Resend | Resend → API Keys |
| `EMAIL_FROM` | `Annie <workouts@mail.annieeatsandexercises.com>` (set Dec 7 2026, N2) | A verified domain in Resend |

Settings for **Preview** only (trial versions):

| Name | What to put | Why |
| --- | --- | --- |
| `AUTH_SECRET` | A **different** random password, 40 or more characters | Trial versions sign people in too |
| `DEMO_MODE` | `1` | Trial versions use the fictional demo people (Maya, Jordan…, Annie as `annie@example.com`). No email is ever sent from a trial version: after "Email me a code" the sign-in screen shows "Test version: your code is …" (for the fictional `example.com` addresses only; any other address's code is only in Vercel → Logs). Refused in Production: it won't start with `DEMO_MODE` set. |

Every setting is listed, without values, in `.env.example`.

**Not needed by anyone working on the code.** Local development, the automatic checks, and Claude sessions all use a built-in in-memory database, fictional demo people, local video files and emails printed to the screen. They need no keys.

## Two free-plan rules to know

**1. Vercel Hobby is one person.** Luke can't be added as a member of a Hobby account. Luke signs in to Paul's Vercel account through the shared password group. Sign-in codes for two-step verification go to Paul's device, so plan a call for anything Luke does there.

**2. On Hobby, a private repository only deploys commits written by the account owner (Paul).** **Chosen: option (a), done Dec 7 2026** (public until launch).
- **After launch** this suits us: Paul's Claude sessions commit as Paul, so his trial versions and his "ship it" merges deploy normally.
- **During the build**, Luke writes the commits, so Vercel won't deploy them. Pick one option for the build month:
  - **(a) Make the repository public** while building. Free and simple, but anyone can read the code. Secrets are never in the code, and Annie's source files are never committed. Switch it back to private before launch.
  - **(b) Vercel Pro for the build month** (about $20; check Vercel's pricing page), with Luke as a member. Then go back to Hobby before launch.
  - **(c) Paul merges.** Luke opens a pull request; Paul merges it on GitHub, which creates a commit by Paul that deploys. Luke's own trial versions still won't build.

**GitHub Free and private repositories:** rules on `main` ("checks must pass") and auto-merge aren't available on GitHub Free for private repositories. **Since Dec 9 2026, while the repository is public,** a ruleset "Protect main" (Settings → Rules → Rulesets) is active:
- no deleting `main`, no force pushes
- every change comes through a pull request (0 approvals)
- `check` and `e2e` (GitHub Actions) must pass
- **Allow auto-merge** is on (Settings → General). Since Dec 14 2026 Claude doesn't rely on it: on "merge" (Paul: "ship it") it runs `tools/merge-when-green.sh`, which waits and merges only when the checks passed on the newest commit.

Both lapse when the repository goes private, unless Paul moves to GitHub Pro. Without them, the protection is the automatic checks plus Claude's own rules: never push to `main` (blocked in `.claude/settings.json`), and merge only through `tools/merge-when-green.sh` (checks passed on the newest commit) after Paul says "ship it".

GitHub Pro (about $4 a month) adds enforced protection if Paul ever wants it.

## Setup steps (Paul)

Do these in order. Each takes a few minutes.

### 1. GitHub (Free)
1. Sign in at github.com (the free plan is fine).
2. Create a **private** repository named `annie-workout-app`.
3. Settings → Collaborators → **Add people** → Luke's GitHub username → role **Write**.
4. Luke pushes the code once you've given him access (only when Luke says so).

### 2. Vercel (Hobby)
1. Sign up at vercel.com **with your GitHub account**, on the free **Hobby** plan.
2. **Add New → Project** → import `annie-workout-app`. Keep the build settings Vercel suggests.
3. Project → Settings → Git: production branch is `main`. Other branches get trial versions automatically.
4. Project → Settings → Deployment Protection: keep **Vercel Authentication** on for trial versions. Sign in to Vercel on your phone to open them.
5. Add Luke's sign-in to the shared password group (see rule 1).

### 3. Upstash Redis (inside Vercel, free)
1. In the project: **Storage → Create Database → Upstash → Redis**, free plan. Name it `annie-production`. Pick the region closest to Vercel's (usually Washington, D.C., `iad1`).
2. Connect it to the **Production** environment only, so trial versions can't touch real data.

### 4. Vercel Blob (inside Vercel, included with Hobby)
1. In the project: **Storage → Create → Blob**. Name it `annie-videos`.
2. Connect it to **Production** only. Vercel adds `BLOB_READ_WRITE_TOKEN` by itself; don't copy it anywhere.
3. The app counts what's stored and shows Annie "X of 1 GB used". It warns at 80% and stops new uploads at 1 GB.

### 5. Resend (free)
1. Sign up at resend.com.
2. **Domains → Add domain**: the domain Annie's emails will come from. A sending subdomain is easiest, e.g. `mail.anniesdomain.com`.
3. Resend lists DNS records (for us, Dec 2026: a DKIM TXT and two CNAMEs, `send.mail` and `rsend.mail`; see N2). Whoever manages the domain adds them exactly as shown, without touching existing records (Luke can help).
4. Back in Resend, press **Verify** and wait until it says **Verified**. This can take a few minutes, sometimes an hour or two.
5. **API Keys → Create**, permission **Sending access**, for that domain only. Copy the key **straight into** Vercel as `RESEND_API_KEY` (Production only).
6. **No email goes to Annie or her clients until Luke says the app is ready** (the surprise; the app's **Send email to clients** switch stays off until then).

### 6. Claude
1. Sign in at claude.ai on a plan that includes Claude Code.
2. Connect GitHub, and allow access to the `annie-workout-app` repository only.
3. Optional: connect the Vercel connector, so Claude can read the app's logs when something breaks.

## What it costs each month

Currently **$0** for hosting. Paul's Claude plan is separate.

| Service | Today | What would make it cost money | Then |
| --- | --- | --- | --- |
| GitHub | Free | Wanting enforced branch protection on the private repo | GitHub Pro, about $4/month |
| Vercel | Hobby, $0 | Annie starts charging (Hobby is non-commercial); Luke needs his own seat; video over 1 GB stored or 10 GB transferred a month; outgrowing Hobby's usage limits | Pro, about $20/month per member |
| Vercel Blob | Included | More than 1 GB of video, or 10 GB of viewing a month (about 500 views of a 20 MB clip) | Pro's allowance, then per-GB (see Vercel pricing). Or use YouTube links, which cost nothing. |
| Upstash Redis | Free | Outgrowing the free tier's storage or monthly commands (a 6–8 person class won't come close) | Pay-as-you-go through Vercel |
| Resend | Free | More emails than the free tier allows a day or month (sign-in codes and invites are few) | Resend's paid plan |
| Video transcoding (later) | Not used | iPhone videos that some laptops can't play (`docs/roadmap.md` item 4) | Priced per minute of video |

Check the current prices on each pricing page before deciding. Paul approves anything that costs money.

## Who can do what

| | Paul | Luke | Claude (in Paul's sessions) |
| --- | --- | --- | --- |
| Approve and ship a change (merge to `main`) | ✅ | ✅ if Paul asks | Only after Paul says "ship it" |
| Undo a release (Vercel Instant Rollback) | ✅ | ✅ (shared sign-in) | Explains how; Paul clicks |
| See or change secrets, billing, plans | ✅ | Only if Paul asks | ❌ Never |
| Delete or bulk-change saved data, or video files | After a backup | After a backup | Only with Paul's explicit OK, after a backup |

## First deploy (HANDOFF step 7): who clicks what

**Done Dec 7 2026 with option (a)**, steps a1–a9 (a10 and a11 are in the HANDOFF launch checklist). The Upstash free plan allowed only one database, so there's no `annie-preview` (a5): test versions use the memory store. Kept below as the record of what was clicked.

The code: the API as one Vercel function (`server/vercel-function.ts`, bundled with the app by `npm run build:vercel`), `vercel.json`, the Upstash driver and the Resend sender. Luke and Paul did it together; Claude created nothing.

**What the first deploy is for:** a trial version at an `https://…vercel.app` address. That's when we do the iPhone checks (`docs/acceptance-tests.md` → O7): installing to the Home Screen and running a workout in airplane mode both need https, which `npm run dev` on the Wi-Fi can't give. Production (Annie's real data and real emails) comes after, once Resend is verified.

Pick **one** option for the build month (rule 2 above). Both cost nothing for the accounts except Pro in option (b).

### Option (a): public repository on Vercel Hobby (free)

| # | Who | Where | What to click or do | Cost |
|---|---|---|---|---|
| a1 | Luke | Terminal | `npm run check` and `npx playwright test` pass on `main`. `git ls-files private .env` prints nothing (no family files, no secrets in git). | Free |
| a2 | Paul | github.com | **New repository** → name `annie-workout-app` → **Public** → no README → **Create**. Then **Settings → Collaborators → Add people** → Luke → **Write**. | Free |
| a3 | Luke | Terminal | Only after Paul's OK on the call: `git remote add origin https://github.com/<paul>/annie-workout-app.git` then `git push -u origin main`. | Free |
| a4 | Paul | vercel.com | **Sign Up → Continue with GitHub** → plan **Hobby**. **Add New → Project** → **Import** `annie-workout-app`. Leave the settings Vercel shows (it reads `vercel.json`: install `npm ci`, build `npm run build:vercel`, which writes the app and the API in Vercel's own output format). **Deploy**. The site appears; the API answers "Not configured" until a5–a7. | Free |
| a5 | Paul | Vercel → the project → **Storage** | **Create Database → Upstash → Redis** → free plan → name `annie-production` → region Washington, D.C. (iad1) → **Connect** to **Production** only. If the free plan allows a second database: `annie-preview`, connected to **Preview** only. (Without it, trial versions use a memory store that resets; fine for the iPhone check.) | Free |
| a6 | Paul | Vercel → **Settings → Environment Variables** | **Preview**: `AUTH_SECRET` (a new random password, 40+ characters, from Apple Passwords) and `DEMO_MODE` = `1`. **Production**: `AUTH_SECRET` (a different one), `TRAINER_EMAILS` (Annie's address), `APP_URL` (the project's `https://…vercel.app` address for now). | Free |
| a7 | Paul | Vercel → **Settings → Deployment Protection** | For the iPhone check only: switch **Vercel Authentication** off, so the Home Screen app can open the trial version (it has its own storage and can't sign in to Vercel). The trial version only holds fictional demo people. **Switch it back on afterwards.** | Free |
| a8 | Luke | Terminal | `git switch -c first-preview && git push -u origin first-preview`. Vercel builds a trial version; its address is under the project's **Deployments**. Open `<address>/api/health`: it should say `"ok": true`. | Free |
| a9 | Luke (and Paul) | iPhone | The O7 steps (`docs/acceptance-tests.md`). Sign in as `maya@example.com`; the 6-digit code is in Vercel → **Logs** (search "not sent"). Annie's Studio: `annie@example.com`. | Free |
| a10 | Paul | Vercel | Turn **Vercel Authentication** back on (a7). | Free |
| a11 | Paul | github.com | **Before launch** (before any real client's data): **Settings → General → Danger Zone → Change visibility → Private**. From then on only Paul's commits deploy on Hobby (rule 2), which suits life after launch. | Free |

### Option (b): Vercel Pro for the build month (private repository): not used

| # | Who | Where | What to click or do | Cost |
|---|---|---|---|---|
| b1 | Luke | Terminal | As a1. | Free |
| b2 | Paul | github.com | **New repository** → `annie-workout-app` → **Private** → **Create**. **Settings → Collaborators → Add people** → Luke → **Write**. | Free |
| b3 | Luke | Terminal | As a3 (after Paul's OK). | Free |
| b4 | Paul | vercel.com | Sign up with GitHub as in a4, then **Settings → Billing → Upgrade to Pro** (check the price on Vercel's pricing page first: about $20 a month per member; Vercel sometimes offers a trial). **Settings → Members → Invite** Luke. Then **Add New → Project → Import** `annie-workout-app` → **Deploy**. | Pro: about $20/month per member (Paul, and Luke's seat) |
| b5 | Paul | Vercel | As a5, a6 and a7. | Free |
| b6 | Luke | Terminal, iPhone | As a8, a9 (Luke's own commits now deploy, because he's a member). | Free |
| b7 | Paul | Vercel | As a10. **Before launch**: remove Luke's seat and go back to **Hobby** (Settings → Billing), unless you decide to stay on Pro (`docs/roadmap.md` item 5). | Back to $0 |

## Resend, the domain and Blob (N1–N4: done Dec 7 2026, Paul with his Claude)

**Done.** Paul did the clicks; his Claude read the screens with him. Nobody pasted a key into a chat: keys went straight from Resend into Vercel. **No email goes to Annie or a client until Luke says the app is ready** (the surprise, top of this file); in the app this is the **Send email to clients** switch (Studio → Settings → Admin), off by default. The steps below are kept as the record, corrected to what Resend actually asked for.

**What exists now (our four DNS records, all on Squarespace under Annie's login):**

| Type | Host (Squarespace) | Data | For |
| --- | --- | --- | --- |
| CNAME | `app` | `249f94d803a0e806.vercel-dns-017.com` | the app's address (N1) |
| TXT | `resend._domainkey.mail` | Resend's DKIM key (as Resend shows it) | Resend signs as `mail.annieeatsandexercises.com` (N2) |
| CNAME | `send.mail` | `send.forge.rmta.net` | Resend's sending (bounces, SPF) (N2) |
| CNAME | `rsend.mail` | `rsend.forge.rmta.net` | Resend's sending (N2) |

**Deliberately not added:** the root `_dmarc` record Resend suggests, and Resend's receiving MX (the app never receives email).

**DMARC on the root domain (don't touch):** `annieeatsandexercises.com` already has a strict DMARC (`p=reject`, strict alignment), plus a second, conflicting DMARC from an Entri preset. Leave both alone: they belong to Annie's website setup. App email passes anyway, because Resend signs for `mail.annieeatsandexercises.com` exactly (DKIM aligned with the From address).

**Squarespace rules:** never change or delete an existing record. Her website developer (Zach) knows about our four records and the surprise.

**Earlier trouble, fixed:** the domain had been suspended for an unverified email address on the Squarespace account; Paul verified it and it's back online. Squarespace's notices go to Annie's inbox.

**Adding a DNS record on Squarespace** (used in N1 and N2): Squarespace → **Domains** → `annieeatsandexercises.com` → **DNS** → **DNS Settings** → **Custom records** → **Add record**. Copy Type and Data/Value exactly as Vercel or Resend shows them. In **Host**, type **only the part before `.annieeatsandexercises.com`**: Squarespace adds the rest. So `app.annieeatsandexercises.com` is Host `app`, a Resend name like `resend._domainkey.mail.annieeatsandexercises.com` is Host `resend._domainkey.mail`, and `send.mail.annieeatsandexercises.com` (a Resend CNAME) is Host `send.mail`. (The sending domain is `mail.…`, not `send.…`: Resend already puts its own records on a `send` name, so `send.…` would give confusing `send.send` hosts.) **Never change the existing records** (Annie's website and its DMARC).

### N1. The app's address: `app.annieeatsandexercises.com` (done)
1. Vercel → project `annie-workout-app` → **Settings → Domains** → **Add** → `app.annieeatsandexercises.com`, for **Production**.
2. Vercel shows one record (usually a CNAME, Name `app`). Add it on Squarespace as above: Host `app`, Data exactly as Vercel shows.
3. Wait until Vercel says **Valid Configuration** (minutes, sometimes an hour or two). Vercel makes the https certificate itself.
4. Vercel → **Settings → Environment Variables** → `APP_URL` (Production) → **Edit** → `https://app.annieeatsandexercises.com`. It takes effect at the next production deployment (the next merge to `main`). Invite emails then link to the new address.
5. The old `annie-workout-app.vercel.app` keeps working. A Home Screen app keeps the address it was added from, so anyone testing adds it again from the new address (and signs in again).

### N2. Resend: `mail.annieeatsandexercises.com` (done: account pdmyer@gmail.com, us-east-1, Verified)
1. Sign up at resend.com with Paul's email (free plan).
2. **Domains → Add domain** → `mail.annieeatsandexercises.com`, region **North Virginia (us-east-1)**, closest to the app (Vercel `iad1`).
3. Resend lists DNS records. **What it actually asked for (Dec 2026):** a **TXT** `resend._domainkey.mail` (DKIM), a **CNAME** `send.mail` → `send.forge.rmta.net` and a **CNAME** `rsend.mail` → `rsend.forge.rmta.net`. Not the MX + SPF TXT it used to ask for. Add each on Squarespace as above (Host = Resend's name without `.annieeatsandexercises.com`). Skip Resend's root `_dmarc` and its receiving MX.
4. Press **Verify** in Resend and wait for **Verified** (minutes to a few hours).
5. **API Keys → Create API key**: name `annie-workout-app`, permission **Sending access**, domain `mail.annieeatsandexercises.com`. Copy it once, straight into Vercel → **Settings → Environment Variables** → `RESEND_API_KEY`, **Production** only, marked Sensitive.
6. Same screen: `EMAIL_FROM` (Production) = `Annie <workouts@mail.annieeatsandexercises.com>`.
7. The first real email (a sign-in code to Paul's own address) is a real send: only with Luke's OK. Never to Annie's address (the surprise).

### N3. Vercel Blob: Annie's videos (done: `annie-videos`, Public, iad1, Production only)
1. Vercel → the project → **Storage → Create → Blob**, name `annie-videos`, access **Public** (the app uses public, unguessable addresses: `docs/open-decisions.md` → Annie's videos), region Washington, D.C. (`iad1`). **Connect** to **Production** only, and **tick "Add a read-write token env var"**: without it Vercel adds no `BLOB_READ_WRITE_TOKEN`.
2. Check **Settings → Environment Variables** now lists `BLOB_READ_WRITE_TOKEN` for Production. If Vercel only offers a private store, or adds no such token, stop and ask Luke: the upload code expects a public store and that token.

### N4. Then (done)
1. PR #1 merged: Production deployed. `https://app.annieeatsandexercises.com/api/health` → `{"ok":true,"store":"upstash","version":"27d1fb6"}` (Dec 7 2026).
2. Paul signed in to the Studio with his own address and published a test workout (remove it before the reveal).
3. Next: the HANDOFF launch checklist, with Paul standing in for Annie in the rehearsal.

**What is free:** GitHub, Vercel Hobby, Upstash (free plan), Vercel Blob (1 GB with Hobby), Resend (free plan). **What costs money:** only Vercel Pro in option (b), and only while it's on.

## Decided (Dec 7 2026)

1. **Build-phase option:** (a), a public repository on Vercel Hobby, private again before launch.
2. **Trial-version data:** the in-memory store, because Upstash's free plan allows one database and that one is Production's. Video uploads stay off in trial versions.
   - **Its limit:** each running copy of the function has its own memory. A sign-in code, a session, or anything Annie changes lives in the copy that handled it. If Vercel sends the next request to another copy, the code "didn't work", the person looks signed out, or a change seems gone. A quiet test version is usually answered by one copy, which is why the iPhone check worked. `server/production.test.ts` shows both cases.
   - **Smallest fix, if it bites:** a second database, connected to **Preview** only (with `DEMO_MODE=1`); the app already uses it when connected, so nothing in the code changes. The free plan's one database is taken, so check the options and prices first (a paid Upstash plan, or a free Redis database elsewhere). It's Paul's decision.
3. **Paul in the Studio:** yes, his address is in `TRAINER_EMAILS` (he can download backups, report problems, and publish).
4. **The domain:** Annie's `annieeatsandexercises.com` on Squarespace: `app.` for the app, `mail.` for Resend (N1, N2).
5. **Trainers (with the Settings branch):** `TRAINER_EMAILS` is the owner list. Paul adds and removes other trainers in Studio → Settings → Admin; they're stored in the database, and adding one sends no email.
