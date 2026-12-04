# Accounts and services

**Owner of everything below: Paul Myer.** Luke is a collaborator, not an owner. Paul creates each account himself, pays for it, and invites Luke where noted.

> **Never share passwords, keys or codes in a chat, an email, or this repository.** Paste a secret only into the place it's used: Vercel's Environment Variables screen. Claude never asks for one. If anyone, including Claude, asks you to paste a key into a chat, say no.

Nothing on this page exists yet. Paul does these steps at HANDOFF step 7, with Luke on a call.

## The services

| Service | Owner | Plan | What it's for | Settings it gives the app |
| --- | --- | --- | --- | --- |
| **GitHub** | Paul's personal account | **GitHub Pro.** Branch protection on a private repository needs a paid plan. | Holds the code. Runs the automatic checks on every change. | None |
| **Vercel** | A Vercel team owned by Paul | **Pro** (commercial use) | Hosts the app. Builds a trial version (preview) of every change. Runs the live version from `main`. | Automatic: `VERCEL_ENV`, `VERCEL_GIT_COMMIT_SHA` |
| **Upstash Redis** | Created by Paul **inside his Vercel project**, through the Vercel Marketplace. Billed through Vercel. | Pay as you go | Stores workouts, Annie's exercises, clients and sign-ins | Automatic when connected: the database address and token. The exact names depend on the integration (`KV_REST_API_URL` and `KV_REST_API_TOKEN`, or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`). The app will accept either pair. |
| **Resend** | Paul's account | Free tier to start. Move to a paid plan only if the sending limit is reached. | Sends sign-in codes and invite emails | `RESEND_API_KEY` (Paul pastes it into Vercel) |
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

**Not needed by anyone working on the code.** Local development, the automatic checks, and Claude sessions all use a built-in in-memory database, fictional demo people, and emails printed to the screen. They need no keys.

## Setup steps (Paul)

Do these in order. Each takes a few minutes.

### 1. GitHub
1. Sign in at github.com and upgrade to **Pro** (Settings → Billing and plans).
2. Luke sends you the code. Create a **private** repository named `annie-workout-app`, and Luke pushes the code to it once you've given him access.
3. Settings → Collaborators → **Add people** → Luke's GitHub username → role **Write**.
4. Settings → Rules → Rulesets → **New branch ruleset**:
   - Name: `Protect main`. Enforcement: **Active**. Target: the default branch (`main`).
   - Turn on: **Restrict deletions**, **Block force pushes**, **Require a pull request before merging** (required approvals: 0), **Require status checks to pass**. Add the checks `check` and `e2e`, and tick "Require branches to be up to date".
   - Save.

### 2. Vercel
1. Sign up at vercel.com with your GitHub account and create a team on the **Pro** plan.
2. Settings → Billing → **Spend Management**: set a monthly limit and turn on the email alerts.
3. **Add New → Project** → import `annie-workout-app`. Leave the build settings as Vercel suggests.
4. Project → Settings → Git: production branch is `main`. Every other branch gets a preview automatically.
5. Project → Settings → Deployment Protection: keep **Vercel Authentication** on for previews. You'll need to be signed in to Vercel on your phone to open a preview link.
6. Team → Members → invite Luke. Check the price of an extra member first. If it costs a seat, decide with Luke.

### 3. Upstash (inside Vercel)
1. In the project: **Storage → Create Database → Upstash → Redis**. Name it `annie-production`. Pick the region closest to Vercel's (usually Washington, D.C., `iad1`).
2. Connect it to the project for the **Production** environment only. This keeps trial versions away from real data.
3. Set a budget alert in the Upstash dashboard if one is offered.
4. Turn on backups if your plan includes them.

### 4. Resend
1. Sign up at resend.com.
2. Domains → **Add domain** → the domain Annie emails will come from. Resend shows DNS records. Whoever manages the domain adds them (Luke can help).
3. API Keys → **Create** → permission **Sending access**, domain: that domain. Copy the key **straight into** Vercel as `RESEND_API_KEY` (Production only). Don't paste it anywhere else.
4. **No email goes to Annie or her clients until Luke says the app is ready.**

### 5. Claude
1. Sign in at claude.ai on a plan that includes Claude Code.
2. Connect GitHub, and allow access to the `annie-workout-app` repository only.
3. Optional: connect the Vercel connector, so Claude can read the app's logs when something breaks.

## Who can do what

| | Paul | Luke | Claude (in Paul's sessions) |
| --- | --- | --- | --- |
| Approve and ship a change (merge to `main`) | ✅ | ✅ if Paul asks | Only after Paul says "ship it" |
| Undo a release (Vercel Instant Rollback) | ✅ | ✅ | Explains how; Paul clicks |
| See or change secrets, billing, plans | ✅ | Only if Paul asks | ❌ Never |
| Delete or bulk-change saved data | After a backup | After a backup | Only with Paul's explicit OK, after a backup |

## Still to decide (Luke)

1. **Trial-version data.** Previews can't use real data. Choose one:
   - **(a, recommended)** a second, small Upstash database `annie-preview`, connected to **Preview** only, filled with the same fictional demo people
   - **(b)** previews use the in-memory store (simpler, but data resets often)
2. **Paul in the Studio?** To download backups and report problems himself, Paul needs his email in `TRAINER_EMAILS`. That also lets him publish. Yes or no?
3. **The domain.** Who owns Annie's domain, and which address should the app and its emails use?
