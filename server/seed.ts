import { BANK } from '../shared/bank';
import { addDays, localDate } from '../shared/dates';
import { CIRCUITS } from '../shared/templates';
import type { Audience } from '../shared/types';
import { newId } from './auth';
import { keys } from './db/keys';
import type { Repo } from './db/repo';
import { publishWorkout } from './publish';
import type { User } from './records';

/** Production-safe: loads Annie's bank (from her own materials) once. Never overwrites her edits. */
export async function ensureBank(repo: Repo) {
  if (!(await repo.redis.set(keys.seeded('bank'), new Date().toISOString(), { nx: true }))) return;
  for (const e of BANK) await repo.putExercise(e);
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
