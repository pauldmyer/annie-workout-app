# The rehearsal (Paul, with Luke watching)

Three real requests in Paul's **Annie App** project, before Christmas (`docs/family-project-plan.md` → Decisions). Paul types; Luke only watches and notes anything that confused either of them. Nothing reaches Annie: before the reveal, Paul answers every "Annie's call" question.

For each one, what Paul says, what should happen, and what to watch for.

## 1. "Add an exercise"
**Paul:** *"Add an exercise: Wall Sit. Back flat against the wall, thighs parallel, hold."* (or a move Annie really uses that isn't in the app yet)

**Should happen** (the `new-exercise` skill):
- Claude repeats it back, then asks only what's missing, one question at a time (category, equipment, which muscles).
- It gives a link. Paul opens it on the laptop: **Exercises** opens with **New move from Claude** filled in. Paul checks it and taps **Save**.
- Claude asks for a backup, then shows one plan: a moving picture (waits for Annie's review) and the timer saying "Start wall sit." Paul says yes.
- A trial link: **Exercises → Pictures** shows the picture moving; **Settings → Admin → Voice check** plays the name. **Luke listens.** Paul says "ship it". One line: it's live.

**Watch for:** Claude inventing a cue or an "easier" version Paul didn't give; any question that's jargon.

## 2. "Build Thursday's class"
**Paul:** *"Build Thursday's class for both crews: legs and glutes, dumbbells."*

**Should happen** (the `design-workout` skill):
- Claude asks which template (4x2, 3x3, Friday Circuit, Blank or one of Annie's own), then anything else missing.
- It suggests moves set by set from Annie's own exercises, with the total time. Paul asks for one swap; Claude shows the changed set.
- "Build it" gives a link and a code. On the laptop the link opens the builder with the workout filled in and **Preview & send** set to both crews on Thursday. Paul looks, then either sends it or leaves it as a draft (and deletes it after the rehearsal if it was only a test).

**Watch for:** a move that isn't Annie's; the total not matching what the builder shows; anything sent without Paul tapping **Send**.

## 3. "Something looks wrong"
Luke picks something real but harmless (a typo in a screen's wording, say). **Paul:** *"On the Clients page it says '…'. That should say '…'."*, and on his phone, Studio → bottom of the page → **Report a problem**, then pastes its text into the chat.

**Should happen** (the `fix-it` skill):
- Claude restates it, checks whether people are affected right now (they aren't), reads the report, and shows a short plan.
- A trial link, with phone and laptop pictures and exactly where to look. Paul checks it on his phone, says "ship it". One line: fixed and live.

**Watch for:** code or logs pasted at Paul; a change bigger than asked; Claude merging before "ship it".

## Afterwards
Write down anything that confused Paul. Each one is a fix to a skill, `CLAUDE.md` → Maintainer mode or `MAINTAINING.md`, in a pull request from Luke's session.
