import { createHash } from 'node:crypto';
import { BANK } from '../shared/bank';
import { addDays, localDate } from '../shared/dates';
import { snapshotOf } from '../shared/compile';
import { CIRCUITS } from '../shared/templates';
import type { TemplateId } from '../shared/template-defaults';
import type { Audience, Exercise } from '../shared/types';
import { newId } from './auth';
import { keys } from './db/keys';
import type { Repo } from './db/repo';
import { publishWorkout } from './publish';
import type { User } from './records';

/**
 * Cues the bank once shipped and has since shortened (Luke, Dec 15 2026: the long ones crowded the
 * printed station signs; the moving picture shows the form). A stored cue that is still exactly the
 * old text gets the new one; a cue anyone has edited in the app is left alone.
 */
export const REPLACED_CUES: Record<string, string> = {
  'walk-outs': 'Lean over and touch your toes, walk your hands out to a plank, then walk back to your toes. Repeat.',
  'front-lunge-twist': 'Step forward into a lunge and twist your chest toward the front leg; step back and switch.',
  'trx-tricep-extension': 'Face away from the anchor, arms overhead on the handles, lean in; bend at the elbows, then press back to straight arms.',
  'quad-raises-on-bench': 'Sit tall at the end of the bench with your shins behind the pad of the leg-extension attachment (weight on it), hands holding the bench; straighten both knees to lift the pad, squeeze the quads, lower slowly.',
  'chest-press-on-bench': 'Lie on the bench, feet on the floor; press the DBs up over the chest, then lower slowly until the elbows are just below the bench.',
  'med-ball-slams': 'Lift the ball overhead on your toes, slam it down hard in front of you, squat to pick it up and go again.',
  bike: 'The stationary bike: sit tall, hands on the handlebar; steady and hard the whole time.',
  'curtsy-to-3-tri-kickbacks': 'Curtsy lunge back, hold low with a slight hinge, do 3 triceps kickbacks, then stand; alternate legs.',
  'balance-squats': 'Stand on one leg, the other foot just off the floor in front; sit back into a shallow squat, arms forward, and stand tall. Switch halfway.',
  'battle-rope': 'Half squat, chest up, knees soft; quick alternating waves from the shoulders.',
  'jump-rope': 'Light, quick hops on the balls of the feet, turning the rope from the wrists.',
};

/**
 * Production-safe: brings the stored bank up to date with the shipped one (Annie's card moves
 * plus anything imported from her notes). Runs once per version of the shipped bank.
 * Adds missing exercises, and fills fields that are EMPTY in the stored copy. It never
 * overwrites a value Annie has set in the app, and never deletes anything.
 */
export async function ensureBank(repo: Repo, bank: Exercise[] = BANK) {
  const version = createHash('sha256').update(JSON.stringify(bank)).digest('base64url').slice(0, 16);
  if (!(await repo.redis.set(keys.seeded(`bank:${version}`), new Date().toISOString(), { nx: true }))) return;
  const stored = new Map((await repo.listExercises()).map((e) => [e.id, e]));
  for (const e of bank) {
    const have = stored.get(e.id);
    if (!have) { await repo.putExercise(e); continue; }
    const fill: Partial<Exercise> = {};
    for (const f of ['cue', 'easier', 'harder', 'demoUrl'] as const) if (!have[f] && e[f]) fill[f] = e[f];
    if (have.cue && have.cue === REPLACED_CUES[e.id] && e.cue && e.cue !== have.cue) fill.cue = e.cue;
    if (!have.groups.length && e.groups.length) fill.groups = e.groups;
    if (!have.equipment.length && e.equipment.length) fill.equipment = e.equipment;
    const aliases = e.aliases.filter((a) => !have.aliases.includes(a));
    if (aliases.length) fill.aliases = [...have.aliases, ...aliases];
    if (Object.keys(fill).length) await repo.putExercise({ ...have, ...fill });
  }
}

/** Production-safe: makes sure each configured trainer email can sign in as a trainer. */
export async function ensureTrainers(repo: Repo, emails: string[], now: Date) {
  for (const email of emails) {
    const u = await repo.getUserByEmail(email);
    if (u?.role === 'trainer') continue;
    await repo.putUser({
      ...(u ?? { id: newId('u'), email, name: 'Annie', inMainClass: false, createdAt: now.toISOString() }),
      role: 'trainer',
      joinedAt: u?.joinedAt ?? now.toISOString(),
    });
  }
}

/**
 * Annie's five card workouts as past class workouts, dated by the newsletters they were sent in.
 * Production-safe and run once: they're her real workouts, published as printed (2:30 between
 * sets). Two dates are approximate and say so.
 */
export const PAST_CARDS: { key: string; date: string; dateNote?: string; template: TemplateId }[] = [
  { key: 'c01', date: '2026-10-02', template: '4x2' },
  { key: 'c02', date: '2026-10-15', dateNote: 'mid-October 2026', template: '4x2' },
  { key: 'lbtg', date: '2026-11-02', dateNote: 'early November 2026', template: '4x2' },
  { key: 'ubsl', date: '2026-11-15', template: '4x2' },
  { key: 'ubbq', date: '2026-11-30', template: '3x3' },
];

export async function ensurePastCards(repo: Repo) {
  if (!(await repo.redis.set(keys.seeded('past-cards'), new Date().toISOString(), { nx: true }))) return;
  const byId = new Map((await repo.listExercises()).map((e) => [e.id, e]));
  for (const c of PAST_CARDS) {
    const w = CIRCUITS.find((x) => x.key === c.key)!.build();
    w.id = `card-${c.key}`;
    w.template = c.template;
    await repo.createPublication({
      id: `pub_card-${c.key}`,
      workoutId: w.id,
      version: 1,
      audience: { type: 'class' },
      date: c.date,
      dateNote: c.dateNote,
      publishedAt: `${c.date}T12:00:00.000Z`,
      idempotencyKey: `seed-card-${c.key}`,
      status: 'live',
      snapshot: snapshotOf(w, byId),
      source: w,
    });
  }
}

// ── Dev only (npm run dev, Playwright). Fictional people, never real addresses. ──

const DEMO: { id: string; name: string; state: 'joined' | 'invited' | 'expired' }[] = [
  { id: 'c_maya', name: 'Maya Chen', state: 'joined' },
  { id: 'c_jordan', name: 'Jordan Ellis', state: 'joined' },
  { id: 'c_priya', name: 'Priya Shah', state: 'joined' },
  { id: 'c_tom', name: 'Tom Becker', state: 'joined' },
  { id: 'c_rosa', name: 'Rosa Alvarez', state: 'joined' },
  { id: 'c_dana', name: 'Dana Kim', state: 'invited' },
  { id: 'c_chris', name: 'Chris Wu', state: 'expired' },
];

/** The prototype's starting data, rebuilt through the real API code paths. */
export async function seedDemo(repo: Repo, trainerEmails: string[], now: Date) {
  await ensureBank(repo);
  await ensureTrainers(repo, trainerEmails, now);
  // The demo trainers have seen the welcome (the e2e tests and local runs open straight on Workouts;
  // e2e/welcome.spec.ts adds a new trainer to see it once).
  for (const email of trainerEmails) {
    const t = await repo.getUserByEmail(email);
    if (t && !t.welcomedAt) await repo.putUser({ ...t, welcomedAt: now.toISOString() });
  }
  const day = 24 * 3600 * 1000;
  for (const d of DEMO) {
    const email = `${d.name.split(' ')[0]!.toLowerCase()}@example.com`;
    const user: User = { id: d.id, email, name: d.name, role: 'client', inMainClass: true, createdAt: now.toISOString() };
    if (d.state === 'joined') user.joinedAt = now.toISOString();
    else {
      // A placeholder hash: no real token exists for demo invites, so these links can't be used.
      user.inviteHash = `demo-${d.id}`;
      user.inviteExpiresAt = new Date(now.getTime() + (d.state === 'invited' ? 6 : -2) * day).toISOString();
    }
    await repo.putUser(user);
  }

  const today = localDate(now);
  const pub = async (key: string, audience: Audience, date: string, note?: string, title?: string) => {
    const w = CIRCUITS.find((c) => c.key === key)!.build();
    w.template = PAST_CARDS.find((c) => c.key === key)?.template;
    if (title) w.title = title;
    const saved = await repo.saveWorkout(w, now);
    if (!saved.ok) throw new Error('seed: draft save failed');
    const r = await publishWorkout(repo, now, { workoutId: w.id, audience, date, note, idempotencyKey: newId('seed') });
    if (!r.ok) throw new Error(`seed: ${r.error}`);
  };
  // Today's class, one from earlier in the week, and a private travel workout for Maya.
  await pub('ubsl', { type: 'class' }, today, 'Grab a kettlebell and two sets of dumbbells.');
  await pub('lbtg', { type: 'class' }, addDays(today, -2));
  await pub('ubbq', { type: 'person', clientId: 'c_maya' }, today, 'For your Denver trip — dumbbells only. Wall sit works against any wall.', 'Hotel gym: Upper Back, Biceps & Quads');
}
