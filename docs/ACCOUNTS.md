# Accounts and services

**Owner of everything below: Paul Myer.** Luke is a collaborator, not an owner. Paul creates each account himself. **Everything starts on a free plan**, sized for a free family-and-friends class. The table at the end says what would make anything cost money.

> **Never share passwords, keys or codes in a chat, an email, or this repository.** Paste a secret only into the place it's used: Vercel's Environment Variables screen. Claude never asks for one. If anyone, including Claude, asks you to paste a key into a chat, say no.

Nothing on this page exists yet. Paul does these steps at HANDOFF step 7, with Luke on a call.

## The services

| Service | Owner | Plan | What it's for | Settings it gives the app |
| --- | --- | --- | --- | --- |
| **GitHub** | Paul's personal account | **Free**, private repository. Luke is a collaborator. | Holds the code; runs the automatic checks on every change | None |
| **Vercel** | Paul's personal account | **Hobby** (free): personal, non-commercial use. One person only. | Hosts the app; builds a trial version of every change; runs the live version from `main` | Automatic: `VERCEL_ENV`, `VERCEL_GIT_COMMIT_SHA` |
| **Upstash Redis** | Created **inside Paul's Vercel project** through the Vercel Marketplace. No separate Upstash login. | **Free** | Stores workouts, Annie's exercises, clients and sign-ins | Automatic when connected: the database address and token (`KV_REST_API_URL` + `KV_REST_API_TOKEN`, or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`; the app accepts either pair) |
| **Vercel Blob** | Created **inside Paul's Vercel project** | Included with Hobby: **1 GB stored, 10 GB transferred a month** | Annie's own form videos | Automatic when connected: `BLOB_READ_WRITE_TOKEN` |
| **Resend** | Paul's account | **Free** | Sends sign-in codes and invite emails | `RESEND_API_KEY` (Paul pastes it into Vercel) |
| **Claude** (claude.ai) | Paul's account | A plan that includes Claude Code on the web | How Paul asks for changes after launch (see `MAINTAINING.md`) | None |
| **Domain** (optional) | Whoever owns Annie's domain today. To be confirmed. | — | A friendly address for the app, and a sending address for Resend | — |

Settings Paul types in himself (Vercel → Project → Settings → Environment Variables, **Production only**):

| Name | What to put | Where it comes from |
| --- | --- | --- |
| `AUTH_SECRET` | A random password, 40 or more characters | Generate it in Apple Passwords or 1Password, then paste it straight into Vercel. Don't save it anywhere else. |
| `APP_URL` | The app's address, e.g. `https://workouts.example.com` | The Vercel domain, or Annie's domain |
| `TRAINER_EMAILS` | Annie's email address. Add Paul's too if he should be able to open the Studio. | Annie |
| `RESEND_API_KEY` | The key from Resend | Resend → API Keys |
| `EMAIL_FROM` | e.g. `Annie <workouts@example.com>` | A verified domain in Resend |

Settings for **Preview** only (trial versions):

| Name | What to put | Why |
| --- | --- | --- |
| `AUTH_SECRET` | A **different** random password, 40 or more characters | Trial versions sign people in too |
| `DEMO_MODE` | `1` | Trial versions use the fictional demo people (Maya, Jordan…, Annie as `annie@example.com`). No email is ever sent from a trial version: the sign-in code appears in Vercel → Logs. Refused in Production. |

Every setting is listed, without values, in `.env.example`.

**Not needed by anyone working on the code.** Local development, the automatic checks, and Claude sessions all use a built-in in-memory database, fictional demo people, local video files and emails printed to the screen. They need no keys.

## Two free-plan rules to know

**1. Vercel Hobby is one person.** Luke can't be added as a member of a Hobby account. Luke signs in to Paul's Vercel account through the shared password group. Sign-in codes for two-step verification go to Paul's device, so plan a call for anything Luke does there.

**2. On Hobby, a private repository only deploys commits written by the account owner (Paul).**
- **After launch** this suits us: Paul's Claude sessions commit as Paul, so his trial versions and his "ship it" merges deploy normally.
- **During the build**, Luke writes the commits, so Vercel won't deploy them. Pick one option for the build month:
  - **(a) Make the repository public** while building. Free and simple, but anyone can read the code. Secrets are never in the code, and Annie's source files are never committed. Switch it back to private before launch.
  - **(b) Vercel Pro for the build month** (about $20; check Vercel's pricing page), with Luke as a member. Then go back to Hobby before launch.
  - **(c) Paul merges.** Luke opens a pull request; Paul merges it on GitHub, which creates a commit by Paul that deploys. Luke's own trial versions still won't build.

**GitHub Free and private repositories:** branch protection ("main needs passing checks") isn't available on GitHub Free for private repositories. Until Paul decides otherwise, the protection is:
- the automatic checks on every pull request, and
- Claude's own rules: never push to `main` (blocked in `.claude/settings.json`) and merge only after Paul says "ship it".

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
3. Resend lists DNS records: a TXT record for **SPF**, records for **DKIM**, and an **MX** record for the sending subdomain. Whoever manages the domain adds them exactly as shown (Luke can help).
4. Back in Resend, press **Verify** and wait until it says **Verified**. This can take a few minutes, sometimes an hour or two.
5. **API Keys → Create**, permission **Sending access**, for that domain only. Copy the key **straight into** Vercel as `RESEND_API_KEY` (Production only).
6. **No email goes to Annie or her clients until Luke says the app is ready.**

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

The code is ready: the API as one Vercel function (`server/vercel-function.ts`, bundled with the app by `npm run build:vercel`), `vercel.json`, the Upstash driver and the Resend sender. Nothing below has been done yet. Luke and Paul do it together on a call; Claude creates nothing and pushes nothing.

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

### Option (b): Vercel Pro for the build month (private repository)

| # | Who | Where | What to click or do | Cost |
|---|---|---|---|---|
| b1 | Luke | Terminal | As a1. | Free |
| b2 | Paul | github.com | **New repository** → `annie-workout-app` → **Private** → **Create**. **Settings → Collaborators → Add people** → Luke → **Write**. | Free |
| b3 | Luke | Terminal | As a3 (after Paul's OK). | Free |
| b4 | Paul | vercel.com | Sign up with GitHub as in a4, then **Settings → Billing → Upgrade to Pro** (check the price on Vercel's pricing page first: about $20 a month per member; Vercel sometimes offers a trial). **Settings → Members → Invite** Luke. Then **Add New → Project → Import** `annie-workout-app` → **Deploy**. | Pro: about $20/month per member (Paul, and Luke's seat) |
| b5 | Paul | Vercel | As a5, a6 and a7. | Free |
| b6 | Luke | Terminal, iPhone | As a8, a9 (Luke's own commits now deploy, because he's a member). | Free |
| b7 | Paul | Vercel | As a10. **Before launch**: remove Luke's seat and go back to **Hobby** (Settings → Billing), unless you decide to stay on Pro (`docs/roadmap.md` item 5). | Back to $0 |

### Then, for launch (both options)

1. **Resend** (Setup steps, section 5): verify the sending domain, then Paul adds `RESEND_API_KEY` and `EMAIL_FROM` for **Production**. Until both exist, Production refuses to start and says which one is missing (`/api/health`). No email goes out before Luke says the app is ready.
2. **Vercel Blob** (section 4), connected to Production, for Annie's videos.
3. Merge to `main` (Paul, or Luke on Paul's OK): Production deploys. Open `/api/health` on the live address: `"ok": true, "store": "upstash"`.
4. The HANDOFF launch checklist (pictures approved-only), then Annie's rehearsal.

**What is free:** GitHub, Vercel Hobby, Upstash (free plan), Vercel Blob (1 GB with Hobby), Resend (free plan). **What costs money:** only Vercel Pro in option (b), and only while it's on.

## Still to decide (Luke)

1. **Which build-phase option** for the Hobby deploy rule: (a), (b) or (c) above. Steps for (a) and (b): First deploy.
2. **Trial-version data.** Trial versions can't use real data. Either a second small free Upstash database `annie-preview` connected to **Preview** only, with the fictional demo people (recommended; `DEMO_MODE=1`), or the in-memory store (what a trial version uses when no database is connected; it resets). Video uploads stay switched off in trial versions unless a separate Blob store is added.
3. **Paul in the Studio?** To download backups and report problems himself, Paul needs his email in `TRAINER_EMAILS`. That also lets him publish. Yes or no?
4. **The domain.** Who owns Annie's domain, and which address should the app and its emails use?
