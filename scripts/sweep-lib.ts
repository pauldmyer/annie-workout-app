// What `npm run sweep` finds (scripts/sweep.ts), kept apart so it can be tested. The sweep skill
// reads Annie's backup (Studio → Download a backup) next to the repo and lists everything missing or
// waiting, each with the skill that fixes it. Read-only.

import { artStatus, reviewIsStale } from '../shared/art-review';
import { addDays } from '../shared/dates';
import { VIDEO_LIMITS } from '../shared/video-limits';
import type { AppSettings, ArtReview, Client, Exercise, Publication } from '../shared/types';
import { newAppMoves } from './bank-add-lib';

export interface SweepBackup {
  exercises?: Exercise[];
  artReviews?: Record<string, ArtReview>;
  publications?: Publication[];
  clients?: Client[];
  settings?: Partial<AppSettings>;
}

/** What the repo has: the moves it knows, their pictures (and versions), and the timer's name clips. */
export interface RepoState {
  bank: readonly Exercise[];
  artVersion: (id: string) => string | undefined;
  artLabel: (id: string) => string | undefined;
  clips: ReadonlySet<string>;
}

export interface Finding {
  /** Something to fix (a skill can do it), or just worth knowing. */
  level: 'fix' | 'info';
  title: string;
  items: string[];
  /** What to do, in plain words, and with which skill. */
  next: string;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (iso: string) => new Date(iso + 'T12:00:00').getDay();
const mb = (n: number) => `${Math.round(n / 1_000_000)} MB`;

export function sweep(b: SweepBackup, repo: RepoState, opts: { today: string; days?: number }): Finding[] {
  const out: Finding[] = [];
  const mine = (b.exercises ?? []).filter((e) => !e.oneOff);
  const inRepo = new Set(repo.bank.map((e) => e.id));

  // 1. Moves made in the app that the repo can't give a picture or a voice yet.
  const fresh = newAppMoves(b.exercises ?? [], repo.bank);
  if (fresh.length) out.push({ level: 'fix', title: `${fresh.length} new move${fresh.length > 1 ? 's' : ''} made in the app, with no picture or spoken name yet`, items: fresh.map((e) => `${e.name} [${e.id}]${e.cue ? '' : ' · no cue yet (ask how Annie teaches it)'}`), next: 'new-exercise: copy them in (npm run bank:add), then picture and voice, one plan.' });

  // 2. Moves the repo knows that still have no picture, or no spoken name.
  const known = mine.filter((e) => inRepo.has(e.id));
  const noArt = known.filter((e) => !repo.artVersion(e.id));
  if (noArt.length) out.push({ level: 'fix', title: `${noArt.length} move${noArt.length > 1 ? 's' : ''} with no picture`, items: noArt.map((e) => `${e.name} [${e.id}]`), next: 'exercise-pictures.' });
  const noClip = known.filter((e) => !repo.clips.has(e.id));
  if (noClip.length) out.push({ level: 'fix', title: `${noClip.length} move${noClip.length > 1 ? 's' : ''} the timer can't name (it says just "Start")`, items: noClip.map((e) => `${e.name} [${e.id}]`), next: 'exercise-voice (Luke listens before it ships).' });

  // 3. Picture reviews: what Annie asked to change, and what's waiting for her.
  const reviews = [
    ...mine.filter((e) => e.artReview).map((e) => ({ id: e.id, name: e.name, r: e.artReview! })),
    ...Object.entries(b.artReviews ?? {}).map(([id, r]) => ({ id, name: repo.artLabel(id) ?? id, r })),
  ];
  const change = reviews.filter((x) => artStatus(x.r, repo.artVersion(x.id)) === 'changes-requested');
  if (change.length) out.push({ level: 'fix', title: `${change.length} picture${change.length > 1 ? 's' : ''} Annie marked "Needs a change"`, items: change.map((x) => `${x.name} [${x.id}]${x.r.note ? `: "${x.r.note}"` : ' (no note: ask what to change)'}`), next: 'exercise-pictures → "When Annie taps Needs a change".' });
  const reviewed = new Map(reviews.map((x) => [x.id, x]));
  const waiting = known.filter((e) => repo.artVersion(e.id) && artStatus(reviewed.get(e.id)?.r, repo.artVersion(e.id)) === 'pending');
  const redrawn = waiting.filter((e) => { const x = reviewed.get(e.id); return x && reviewIsStale(x.r, repo.artVersion(e.id)); });
  if (waiting.length) out.push({ level: 'info', title: `${waiting.length} picture${waiting.length > 1 ? 's' : ''} waiting for Annie's look${redrawn.length ? ` (${redrawn.length} redrawn since she looked)` : ''}`, items: waiting.slice(0, 12).map((e) => e.name).concat(waiting.length > 12 ? [`… and ${waiting.length - 12} more`] : []), next: 'Nothing to build: Annie reviews them in Exercises → Pictures (after the reveal).' });

  // 4. Cues that are a best guess, or moves with a question for Annie.
  const flagged = mine.filter((e) => e.flag);
  const byFlag = new Map<string, string[]>();
  for (const e of flagged) byFlag.set(e.flag!, [...(byFlag.get(e.flag!) ?? []), e.name]);
  if (flagged.length) out.push({ level: 'info', title: `${flagged.length} move${flagged.length > 1 ? 's' : ''} with a note to check`, items: [...byFlag].map(([flag, names]) => `${flag}: ${names.join(', ')}`), next: 'Questions for Annie (or Paul, before the reveal). A confirmed cue is changed in the app: Exercises → the move → Edit.' });

  // 5. Videos: ones some laptops can't play, and storage.
  const videos = mine.filter((e) => e.video);
  const mov = videos.filter((e) => e.video!.contentType === 'video/quicktime');
  if (mov.length) out.push({ level: 'info', title: `${mov.length} video${mov.length > 1 ? 's' : ''} in the iPhone format (.mov)`, items: mov.map((e) => e.name), next: 'Most play fine; if one shows "Open video" instead of playing, recipe 5 (Annie re-records with Camera → Formats → Most Compatible).' });
  const used = videos.reduce((t, e) => t + e.video!.sizeBytes, 0);
  if (videos.length) {
    const share = used / VIDEO_LIMITS.quotaBytes;
    out.push({ level: share >= VIDEO_LIMITS.warnAtFraction ? 'fix' : 'info', title: `Video storage: at least ${mb(used)} of ${mb(VIDEO_LIMITS.quotaBytes)} (${Math.round(share * 100)}%)`, items: [`${videos.length} video${videos.length > 1 ? 's' : ''}; replaced videos still count, so see Settings → Admin → Video storage for the exact figure.`], next: share >= VIDEO_LIMITS.warnAtFraction ? 'Recipe 7 (YouTube links, a cleanup, or a bigger plan: Paul and Luke decide).' : 'Plenty of room.' });
  }

  // 6. Class days in the next two weeks with no class workout yet.
  const days = b.settings?.classSchedule?.days ?? [];
  if (days.length) {
    const classes = b.settings?.classes ?? [];
    const live = (b.publications ?? []).filter((p) => p.status === 'live' && p.audience.type === 'class');
    const empty: string[] = [];
    for (let i = 0; i < (opts.days ?? 14); i++) {
      const d = addDays(opts.today, i);
      if (!days.includes(weekday(d))) continue;
      const that = live.filter((p) => p.date === d);
      const covers = (cid: string) => that.some((p) => p.audience.type === 'class' && (!p.audience.classIds?.length || p.audience.classIds.includes(cid)));
      const missing = classes.length ? classes.filter((c) => !covers(c.id)).map((c) => c.name) : that.length ? [] : ['the class'];
      if (missing.length) empty.push(`${DAYS[weekday(d)]} ${d}: ${missing.join(', ')}`);
    }
    if (empty.length) out.push({ level: 'info', title: `${empty.length} class day${empty.length > 1 ? 's' : ''} in the next two weeks with no workout yet`, items: empty, next: 'design-workout, if they want one built ("Build Thursday\'s class…").' });
  }

  // 7. Invites that ran out.
  const expired = (b.clients ?? []).filter((c) => c.status === 'expired');
  if (expired.length) out.push({ level: 'info', title: `${expired.length} invite${expired.length > 1 ? 's' : ''} that ran out before the person joined`, items: expired.map((c) => c.name), next: 'Paul taps Re-invite on Clients (it sends an email, so Claude never does it).' });

  return out;
}

export function report(findings: Finding[]): string[] {
  if (!findings.length) return ['Nothing missing or waiting. Everything has its picture and its spoken name.'];
  const lines: string[] = [];
  for (const f of [...findings.filter((x) => x.level === 'fix'), ...findings.filter((x) => x.level === 'info')]) {
    lines.push(`${f.level === 'fix' ? '!' : '·'} ${f.title}`, ...f.items.map((i) => `    ${i}`), `    → ${f.next}`, '');
  }
  return lines;
}
