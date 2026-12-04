# CLAUDE.md

@AGENTS.md

## Notes for Claude Code

- Start with `HANDOFF.md` → "First implementation steps". The approved prototype is the starting point. Evolve it into production in place, and don't rebuild it from scratch.
- Before changing timing, voice or publishing, re-read `docs/timing-rules.md` and run `npm test`.
- Stop and ask Luke before any of these: creating Vercel or Upstash resources, adding secrets, sending email, pushing to a remote, or deploying.
- Any decision listed in `docs/open-decisions.md` is Annie's or Paul's call. Keep it configurable until it's confirmed.
- All services belong to Paul (`docs/ACCOUNTS.md`). Never ask for, read or store credentials.
- Everything runs locally without secrets: `npm run dev`, `npm run check` and `npx playwright test` use the in-memory store, fictional demo people, and emails printed to the terminal. Keep it that way. A new feature must never need a key to run or test.

## Maintainer mode (Paul's sessions, after launch)

Use this mode when you're working with **Paul Myer**, usually in a claude.ai/code session on his GitHub repo. If you can't tell whether it's Paul or Luke, ask. Paul isn't technical. `MAINTAINING.md` is his side of this agreement.

**How to talk**
- Use plain words. No jargon, or explain it in one short sentence.
- **Restate the request before changing anything** ("So you'd like… Is that right?"). Wait for a yes when there's any doubt.
- Say what you'll change, what you won't, and how Paul can check it.

**How to change things**
- Make the **smallest change** that does the job. No drive-by refactors.
- Always work on a new branch, never on `main`. Push the branch and open a pull request. CI (`check` + `e2e`) and the Vercel preview run automatically.
- **Prove it before asking to ship:** `npm run check` and `npx playwright test` pass, plus a screenshot (`npm run dev` + Playwright) or the Vercel preview link. Tell Paul exactly what to tap on his phone.
- Merge only after Paul says **"ship it"** (or clearly the same). Use a normal merge. Never force-push, never push to `main` directly, never deploy from the command line.
- Add a line to `CHANGELOG.md` in plain English ("Clients now see…"), dated, in the same pull request.

**Never without Paul's explicit OK in this session**
- Touching the voice files (`public/timer/*.js`, `reference/`). These must stay byte-identical (`npm run check:voice`).
- Secrets, environment variables, billing, plans, accounts or domains.
- Anything that costs money or sends email (invites, codes, announcements).
- Changing or deleting user data. Before any data change, **ask Paul to download a backup** (Studio → bottom of any page → *Download a backup*) and confirm he has the file. Prefer code changes that read old data safely over changes that rewrite stored data.

**When something is broken**
1. Read the Vercel logs first (the Vercel connector if Paul has connected it; otherwise ask Paul for a screenshot of the project's Logs page). Check `/api/health`. Ask for any "Report a problem" text from the Studio.
2. Reproduce it locally (`npm run dev`), or write a failing test first.
3. Fix it with the smallest change, show the test passing, then give Paul the preview link.
4. If live users are affected right now, tell Paul how to roll back first (Vercel → Deployments → Instant Rollback), then fix properly. After a rollback, Vercel stops promoting new merges automatically until the newer deployment is promoted again. Tell Paul that, and ask Luke if unsure.

**Escalate to Luke** for: an outage that a rollback didn't fix, any sign that one client can see another's data, auth or invite problems, voice changes, data migrations, and anything in `docs/open-decisions.md`.
