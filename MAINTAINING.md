# Looking after Annie's app

*For Paul. One page.*

**How it works:** the app Annie and her clients use is the **live version**. When you ask Claude for a change, Claude builds a **trial version** first: a private copy with its own link. Nothing changes for Annie until you look at the trial and say **"ship it"**.

## Ask for a change
1. Go to **claude.ai/code** and open **annie-workout-app**.
2. Describe what you want in plain words, the way you'd tell a person. For example: *"Annie wants the rest timer to say 20 seconds by default"* or *"Maya can't see today's workout."*
3. Claude repeats back what it understood. If that isn't right, say so.
4. Claude makes the change and runs its checks. Then it sends you a **trial link**, and a screenshot when that helps.

## Check the trial on your phone
- Open the trial link. If Vercel asks you to sign in, use your Vercel account. Trial links are private to you.
- Trial versions use made-up people (Maya, Jordan…), never Annie's real clients.
- Try what you asked for. If something looks wrong, tell Claude what you saw.

## Ship it
- When you're happy, tell Claude **"ship it"**. Claude merges the change, and the live version updates within a couple of minutes.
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
- Before any change to saved data, Claude asks you for a backup. In the Studio, scroll to the bottom of any page and tap **Download a backup**. Keep the file.
- Claude always asks before anything that costs money or sends email.

## When to call Luke
- The app is down during class and rolling back didn't help.
- Anything about money, plans, passwords or keys, or the domain.
- Claude suggests deleting or changing saved data, and you're not sure.
- Annie's timer voice sounds different or wrong.
- A client says they can see someone else's workout. Roll back first, then call.
