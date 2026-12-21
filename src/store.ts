import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AppSettings, AppSettingsPatch, ArtReview, Audience, Client, ClientAppSettings, Exercise, MyTemplate, Publication, PublicPublication, Viewer, Workout } from '../shared/types';
import { artStatus, clientSeesArt, DEFAULT_ART_VISIBILITY, reviewViewsFor, type ArtReviewView } from '../shared/art-review';
import { TIMER_DEFAULTS } from '../shared/template-defaults';
import { hasArt, versionOf } from './ui/art-store';
import { dayLabel, localDate } from '../shared/dates';
import { api, ApiError, whenSignedOut } from './api';
import { forgetEverything, rememberUser, savedPublication, savedSession, type SavedToday } from './offline';
import { whenIdle } from './pwa/register';

// ─────────────────────────────────────────────────────────────────────────
// DATA LAYER. A cache in front of the API (docs/product-spec.md §API), with the same
// function names the prototype's localStorage store had, so the screens barely changed.
//   - The server decides what each person may see; this cache only holds what it was sent.
//   - Draft edits apply instantly here, then autosave (debounced) with revision compare-and-set.
//     A conflict surfaces as "Edited on another device: keep mine / use theirs".
//   - Publishing is idempotent on idempotencyKey; publications are frozen snapshots.
// ─────────────────────────────────────────────────────────────────────────

export { localDate, addDays, nextClassDay, dayLabel } from '../shared/dates';
export { ApiError } from './api';

/** What a client may receive (no draft id); the trainer also gets workoutId. */
export type Pub = PublicPublication & Partial<Pick<Publication, 'workoutId' | 'idempotencyKey'>> & {
  /** Annie's picture reviews for this publication's moves (sent with it; never stored in it). */
  artReviews?: Record<string, ArtReviewView>;
  /** Trainer only: how many people have started it (Schedule → Unpublish says so). */
  runs?: number;
};
/** Who is signed in (GET /api/me), with the settings every app reads (server/settings.ts → clientSettings). */
type Me = ({ role: 'trainer'; id: string; name: string } | { role: 'client'; id: string; clientId: string; name: string }) & {
  email?: string;
  /** In TRAINER_EMAILS: can't be removed or deleted in the app, and their address is set in Vercel. */
  owner?: boolean;
  /** Trainers: has this account seen the Studio's welcome (finished or skipped)? */
  welcomed?: boolean;
  app?: ClientAppSettings;
};
/** Studio → Settings → Admin (trainers only). */
export interface TrainerRow { id: string; name: string; email: string; owner: boolean; you: boolean }
export interface AdminData {
  settings: AppSettings;
  trainers: TrainerRow[];
  status: { version: string; store: string; emailConfigured: boolean; appUrl: string };
}
export const DEFAULT_APP: ClientAppSettings = {
  artVisibility: DEFAULT_ART_VISIBILITY,
  contactEmail: null,
  timerDefaults: { countdownSeconds: TIMER_DEFAULTS.countdownSeconds, countdownStyle: TIMER_DEFAULTS.countdownStyle },
};

export interface State {
  status: 'loading' | 'signed-out' | 'ready' | 'error';
  bank: Exercise[];
  workouts: Workout[];
  /** Trainer: her own templates (Build → Your templates), oldest first. */
  templates: MyTemplate[];
  publications: Pub[];
  clients: Client[];
  viewer: Viewer;
  /** Draft autosave status, for the editor's "saved" label. */
  saving: 'idle' | 'saving' | 'saved' | 'retrying';
  /** A draft save refused because another device saved first. */
  conflict: { mine: Workout; theirs: Workout | null } | null;
  /** A short message for problems that aren't tied to one screen. */
  notice: string | null;
  /** Clients: Annie's picture reviews for the moves in their workouts (from /api/today). */
  artReviews: Record<string, ArtReviewView>;
  /** Trainer: her reviews of block-item pictures (Run, Farmer Carry), keyed by picture id. */
  blockReviews: Record<string, ArtReview>;
  /** Opened without a connection: showing what was saved on this device (src/offline.ts). */
  offline: boolean;
  /** The signed-in person's own account details (Settings → Account). */
  account: { id: string; email: string; owner: boolean; welcomed?: boolean } | null;
  /** What every app reads from the Studio's settings: picture visibility, Contact Annie, the countdown default. */
  app: ClientAppSettings;
  /** Trainers: Settings → Admin. */
  admin: AdminData | null;
  /** Clients, when "Clients can see upcoming workouts" is "This week": their own workouts later this week (ids). */
  thisWeek: string[] | null;
}

const EMPTY: State = { status: 'loading', bank: [], workouts: [], templates: [], publications: [], clients: [], viewer: { role: 'client', clientId: '' }, saving: 'idle', conflict: null, notice: null, artReviews: {}, blockReviews: {}, offline: false, account: null, app: DEFAULT_APP, admin: null, thisWeek: null };
const accountOf = (me: Me) => ({ id: me.id, email: me.email ?? '', owner: !!me.owner, welcomed: me.welcomed });

let state: State = EMPTY;
const listeners = new Set<() => void>();
function commit(next: State) {
  state = next;
  listeners.forEach((l) => l());
}
function mutate(fn: (draft: State) => void) {
  const draft = structuredClone(state);
  fn(draft);
  commit(draft);
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
function getSnapshot() { return state; }
/** Subscribe to the (immutable) state snapshot and select in render, so selectors may return fresh arrays. */
export function useStore<T>(select: (s: State) => T): T {
  return select(useSyncExternalStore(subscribe, getSnapshot));
}
export const getState = () => state;

/** Annie's warm-up and stretches for new workouts (Settings → Admin), or undefined for the built-in ones. */
export function routines(): import('../shared/templates').Routines | undefined {
  const s = state.admin?.settings;
  return s ? { warmup: s.warmup, warmupOnFriday: s.warmupOnFriday, stretches: s.stretches } : undefined;
}

export class Forbidden extends Error {}
function requireTrainer() {
  if (state.viewer.role !== 'trainer') throw new Forbidden('Studio is only available to Annie.');
}
const notify = (e: unknown) => mutate((d) => { d.notice = e instanceof Error ? e.message : 'Something went wrong.'; });
export const clearNotice = () => mutate((d) => { d.notice = null; });

// ── Loading and signing in ──

// The session ended (expired, or signed out on another device): this person's saved data goes too.
whenSignedOut(() => { void forgetEverything(); if (state.status === 'ready') commit({ ...EMPTY, status: 'signed-out' }); });

async function load(me: Me) {
  const viewer: Viewer = me.role === 'trainer' ? { role: 'trainer', name: me.name } : { role: 'client', clientId: me.clientId, name: me.name };
  if (me.role === 'trainer') {
    const [bank, workouts, templates, publications, clients, blockReviews, admin] = await Promise.all([
      api<Exercise[]>('GET', '/api/exercises'),
      api<Workout[]>('GET', '/api/workouts'),
      api<MyTemplate[]>('GET', '/api/templates'),
      api<Publication[]>('GET', '/api/publications'),
      api<Client[]>('GET', '/api/clients'),
      api<Record<string, ArtReview>>('GET', '/api/art-reviews'),
      api<AdminData>('GET', '/api/settings'),
    ]);
    for (const w of workouts) serverRev.set(w.id, w.revision);
    commit({ ...EMPTY, status: 'ready', viewer, bank, workouts, templates, publications, clients, blockReviews, account: accountOf(me), app: me.app ?? DEFAULT_APP, admin });
    void rememberUser(me);
  } else {
    const t = await api<SavedToday>('GET', `/api/today?date=${localDate()}`);
    commit({ ...EMPTY, status: 'ready', viewer, publications: [...t.class, ...t.mine], artReviews: t.artReviews ?? {}, account: accountOf(me), app: me.app ?? DEFAULT_APP, thisWeek: t.thisWeek ?? null });
    // Kept on this device for opening Today offline (wiped on sign-out; src/offline.ts).
    void rememberUser(me, t);
  }
}

/** No connection: open with what was saved on this device for the person signed in here, if anything. */
async function loadSaved(): Promise<boolean> {
  const saved = await savedSession();
  if (!saved) return false;
  const { me, today, pubs } = saved;
  const viewer: Viewer = me.role === 'trainer' ? { role: 'trainer', name: me.name } : { role: 'client', clientId: me.clientId ?? '', name: me.name };
  const fromToday = today ? [...today.class, ...today.mine] : [];
  const publications = [...fromToday, ...pubs.filter((p) => !fromToday.some((x) => x.id === p.id))];
  commit({ ...EMPTY, status: 'ready', viewer, publications, artReviews: today?.artReviews ?? {}, offline: true, thisWeek: today?.thisWeek ?? null, account: { id: me.id, email: me.email ?? '', owner: !!me.owner }, app: me.app ?? DEFAULT_APP });
  return true;
}

/** Called once at start-up: who is signed in on this device? */
export async function boot() {
  try {
    await load(await api<Me>('GET', '/api/me'));
  } catch (e) {
    const status = e instanceof ApiError ? e.status : -1;
    if (status === 0 && (await loadSaved())) return;
    if (status === 401) await forgetEverything();
    commit({ ...EMPTY, status: status === 401 ? 'signed-out' : 'error', notice: e instanceof ApiError && status !== 401 ? e.message : null });
  }
}
export const reload = () => boot();

/**
 * Refresh on Schedule (trainers) and Today (clients): fetch what's been sent since the screen loaded
 * (Luke, Dec 14 2026). A trainer gets only the sent workouts again, so nothing unsaved is touched.
 */
export async function refreshSchedule(): Promise<boolean> {
  try {
    if (state.viewer.role === 'trainer') {
      const publications = await api<Publication[]>('GET', '/api/publications');
      mutate((d) => { d.publications = publications; });
    } else {
      await load(await api<Me>('GET', '/api/me'));
    }
    return true;
  } catch (e) {
    notify(e);
    return false;
  }
}

/** On a trial version the answer can hold the code itself (`testCode`), shown on the sign-in screen. */
type CodeSent = { testCode?: string };
export async function requestCode(email: string): Promise<CodeSent> { return api<CodeSent>('POST', '/api/auth/code', { email }); }
export async function verifyCode(email: string, code: string) { await load(await api<Me>('POST', '/api/auth/verify', { email, code })); }
export async function signOut() {
  await flushAll().catch(() => {});
  await api('POST', '/api/auth/logout').catch(() => {});
  // Nothing of this person's stays on the device: saved Today, workouts, clips and pictures.
  await forgetEverything();
  commit({ ...EMPTY, status: 'signed-out' });
}
export const getInvite = (token: string) => api<{ name: string }>('GET', `/api/invites/${encodeURIComponent(token)}`);
export async function acceptInvite(token: string, email: string): Promise<CodeSent> { return api<CodeSent>('POST', `/api/invites/${encodeURIComponent(token)}/accept`, { email }); }

// ── Dev only: the "View as" switcher (fictional demo people, memory store) ──

export const devUsers = () => api<{ id: string; name: string; role: 'trainer' | 'client' }[]>('GET', '/api/dev/users');
export async function setViewer(v: Viewer | { userId: string }) {
  if (!import.meta.env.DEV) return;
  await flushAll().catch(() => {});
  const userId = 'userId' in v ? v.userId : v.role === 'client' ? v.clientId : (await devUsers()).find((u) => u.role === 'trainer')!.id;
  await load(await api<Me>('POST', '/api/dev/login', { userId }));
}
export async function resetDemo() {
  if (!import.meta.env.DEV) return;
  pending.clear();
  serverRev.clear();
  await api('POST', '/api/dev/seed');
  await setViewer({ role: 'trainer' });
}

// ── Client-facing reads (the server already filtered these) ──

/**
 * Does this move's picture show to clients and on the class TV? Annie's review of the picture as
 * drawn now, and the visibility setting (shared/art-review.ts). Studio screens show every picture.
 */
export function useClientArt(pub?: Pub): (exerciseId?: string) => boolean {
  const bank = useStore((s) => s.bank);
  const fromToday = useStore((s) => s.artReviews);
  const blockReviews = useStore((s) => s.blockReviews);
  const visibility = useStore((s) => s.app.artVisibility);
  return (id) => {
    if (!hasArt(id)) return false;
    const review = pub?.artReviews?.[id] ?? fromToday[id] ?? blockReviews[id] ?? reviewViewsFor(bank, [id])[id];
    return clientSeesArt(artStatus(review, versionOf(id)), visibility);
  };
}

export function canSee(viewer: Viewer, p: Pub): boolean {
  if (viewer.role === 'trainer') return true;
  if (p.status !== 'live') return false;
  return p.audience.type === 'class' || p.audience.clientId === viewer.clientId;
}
export function visiblePublications(s: State): Pub[] {
  return s.publications.filter((p) => canSee(s.viewer, p));
}
/** From the cache only. Throws Forbidden for "missing" and "not yours" alike. */
export function getPublication(id: string): Pub {
  const p = state.publications.find((x) => x.id === id);
  if (!p || !canSee(state.viewer, p)) throw new Forbidden('Not found');
  return p;
}
/**
 * One publication for Workout detail and the timer: from the cache when it's there, otherwise
 * from the server (direct links, older class workouts). Captured once; later changes to the
 * cache never alter what a running session holds.
 */
export function usePublication(id: string): { state: 'loading' } | { state: 'missing' } | { state: 'ok'; pub: Pub } {
  const [r, setR] = useState<ReturnType<typeof usePublication>>(() => {
    try { return { state: 'ok', pub: getPublication(id) }; } catch { return { state: 'loading' }; }
  });
  useEffect(() => {
    if (r.state !== 'loading') return;
    let live = true;
    api<Pub>('GET', `/api/publications/${encodeURIComponent(id)}`)
      .then((pub) => { if (live) setR({ state: 'ok', pub }); })
      // No connection: the copy saved on this device when it was opened before, if any.
      // (A "not found" from the server is final: it's gone or not theirs.)
      .catch(async (e) => {
        const saved = e instanceof ApiError && e.status === 0 ? await savedPublication(id) : undefined;
        if (live) setR(saved ? { state: 'ok', pub: saved } : { state: 'missing' });
      });
    return () => { live = false; };
  }, [id, r.state]);
  return r;
}

// ── Draft autosave with revision compare-and-set ──

const SAVE_DELAY = 600;
/** The latest local version of each draft that the server hasn't confirmed yet. */
const pending = new Map<string, Workout>();
/** The revision the server last confirmed for each draft: the base for the next save. */
const serverRev = new Map<string, number>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const inflight = new Map<string, Promise<void>>();

function schedule(id: string, delay = SAVE_DELAY) {
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => { void flush(id); }, delay));
}

/** Send the newest local version of one draft. Saves for one draft never overlap. */
async function flush(id: string): Promise<void> {
  clearTimeout(timers.get(id));
  timers.delete(id);
  while (inflight.has(id)) await inflight.get(id);
  const w = pending.get(id);
  if (!w || state.conflict?.mine.id === id) return;
  pending.delete(id);
  mutate((d) => { d.saving = 'saving'; });
  const run = (async () => {
    try {
      const saved = await api<Workout>('PUT', `/api/workouts/${encodeURIComponent(id)}`, { ...w, revision: serverRev.get(id) ?? 0 });
      serverRev.set(id, saved.revision);
      mutate((d) => {
        const i = d.workouts.findIndex((x) => x.id === id);
        // Keep newer local edits; take the server's bookkeeping fields.
        if (i >= 0) d.workouts[i] = pending.has(id) ? { ...d.workouts[i]!, revision: saved.revision, publishedVersion: saved.publishedVersion } : saved;
        d.saving = pending.size ? 'saving' : 'saved';
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        const theirs = ((e.body as { current?: Workout | null }) ?? {}).current ?? null;
        mutate((d) => { d.conflict = { mine: pending.get(id) ?? w, theirs }; d.saving = 'idle'; });
        pending.set(id, pending.get(id) ?? w);
      } else if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) {
        if (!pending.has(id)) pending.set(id, w);
        mutate((d) => { d.saving = 'retrying'; });
        schedule(id, 5000);
      } else {
        notify(e);
        mutate((d) => { d.saving = 'idle'; });
      }
    }
  })();
  inflight.set(id, run.finally(() => inflight.delete(id)));
  await run;
}
async function flushAll() { await Promise.all([...pending.keys()].map(flush)); }
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void flushAll(); });
  window.addEventListener('online', () => {
    void flushAll();
    // Opened offline: load the real data once the connection is back (never mid-workout).
    if (state.offline) whenIdle(() => { if (state.offline) void boot(); });
  });
}

/** Resolve "Edited on another device". */
export async function resolveConflict(choice: 'mine' | 'theirs') {
  const c = state.conflict;
  if (!c) return;
  if (c.theirs) serverRev.set(c.mine.id, c.theirs.revision);
  if (choice === 'theirs' && c.theirs) {
    pending.delete(c.mine.id);
    const theirs = c.theirs;
    mutate((d) => { d.conflict = null; const i = d.workouts.findIndex((x) => x.id === theirs.id); if (i >= 0) d.workouts[i] = theirs; else d.workouts.unshift(theirs); });
  } else {
    pending.set(c.mine.id, c.mine);
    mutate((d) => { d.conflict = null; });
    await flush(c.mine.id);
  }
}

// ── Studio writes ──

export function createWorkout(w: Workout): string {
  requireTrainer();
  const fresh = { ...w, revision: 0, dirty: true, publishedVersion: 0 };
  serverRev.set(w.id, 0);
  mutate((d) => { d.workouts.unshift(fresh); });
  pending.set(w.id, fresh);
  void flush(w.id);
  return w.id;
}
export function saveWorkout(w: Workout) {
  requireTrainer();
  const next = { ...w, updatedAt: new Date().toISOString(), dirty: true };
  mutate((d) => {
    const i = d.workouts.findIndex((x) => x.id === w.id);
    if (i >= 0) d.workouts[i] = next; else d.workouts.unshift(next);
    d.saving = 'saving';
  });
  pending.set(w.id, next);
  schedule(w.id);
}
export function deleteWorkout(id: string) {
  requireTrainer();
  pending.delete(id);
  mutate((d) => { d.workouts = d.workouts.filter((w) => w.id !== id); });
  api('DELETE', `/api/workouts/${encodeURIComponent(id)}`).catch(notify);
}

/** Idempotent: the same key always returns the same publication (double-tap, retry, flaky Wi-Fi). */
export async function publish(workoutId: string, audience: Audience, date: string, idempotencyKey: string, note?: string): Promise<Publication> {
  requireTrainer();
  await flush(workoutId);
  if (state.conflict?.mine.id === workoutId) throw new ApiError(409, 'This workout was edited on another device. Choose which version to keep first.');
  const p = await api<Publication>('POST', `/api/workouts/${encodeURIComponent(workoutId)}/publish`, { audience, date, idempotencyKey, note, revision: serverRev.get(workoutId) });
  mutate((d) => {
    if (!d.publications.some((x) => x.id === p.id)) d.publications.push(p);
    const w = d.workouts.find((x) => x.id === workoutId);
    if (w && !pending.has(workoutId)) { w.publishedVersion = p.version; w.dirty = false; }
  });
  return p;
}
// ── Schedule ──

/**
 * Move to another day: the same publication (and frozen snapshot) on `date`. Shown straight away;
 * put back if the server refuses. Retrying with the same key never moves it twice (server/publish.ts).
 */
export async function movePublication(pubId: string, date: string, idempotencyKey = `mv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`): Promise<Pub> {
  requireTrainer();
  const before = state.publications.find((p) => p.id === pubId);
  mutate((d) => { const p = d.publications.find((x) => x.id === pubId); if (p) { p.movedFrom ??= p.date; p.date = date; } });
  try {
    const p = await api<Pub>('POST', `/api/publications/${encodeURIComponent(pubId)}/move`, { date, today: localDate(), idempotencyKey });
    mutate((d) => { const i = d.publications.findIndex((x) => x.id === pubId); if (i >= 0) d.publications[i] = { ...d.publications[i]!, ...p }; });
    return p;
  } catch (e) {
    if (before) mutate((d) => { const i = d.publications.findIndex((x) => x.id === pubId); if (i >= 0) d.publications[i] = before; });
    throw e;
  }
}

/** The timer was started: counted once per person on the server (online only; never blocks the timer). */
export function markStarted(pubId: string) {
  void api('POST', `/api/publications/${encodeURIComponent(pubId)}/started`).catch(() => {});
}

/**
 * "+ Schedule" on a day: the day to prefill in the publish flow that follows (Preview & publish, or
 * Publish again). Used once; forgotten after 30 minutes, and never a day before today.
 */
let publishDay: { date: string; at: number } | null = null;
export function setPublishDay(date: string | null) { publishDay = date ? { date, at: Date.now() } : null; }
export function takePublishDay(): string | null {
  const d = publishDay;
  publishDay = null;
  return d && Date.now() - d.at < 30 * 60_000 && d.date >= localDate() ? d.date : null;
}
export const peekPublishDay = () => (publishDay && publishDay.date >= localDate() && Date.now() - publishDay.at < 30 * 60_000 ? publishDay.date : null);

export function unpublish(pubId: string) {
  requireTrainer();
  mutate((d) => { const p = d.publications.find((x) => x.id === pubId); if (p) p.status = 'unpublished'; });
  api('POST', `/api/publications/${encodeURIComponent(pubId)}/unpublish`).catch((e) => { notify(e); void reload(); });
}
export function saveExercise(e: Exercise) {
  requireTrainer();
  mutate((d) => { const i = d.bank.findIndex((x) => x.id === e.id); if (i >= 0) d.bank[i] = e; else d.bank.push(e); });
  api('PUT', `/api/exercises/${encodeURIComponent(e.id)}`, e).catch((err) => { notify(err); void reload(); });
}
/** The star in the picker and in Exercises: kept with the move on the server, so every device agrees. */
export function setFavorite(e: Exercise, on: boolean) {
  const { favorite: _was, ...rest } = state.bank.find((x) => x.id === e.id) ?? e;
  saveExercise(on ? { ...rest, favorite: true } : rest);
}

// ── Her own templates (Save as template in the builder, on a past workout or in Schedule; Build → Your templates) ──

/** Save a new template, rename one, or put a deleted one back (Undo). Shown at once; the server's copy replaces it. */
export function saveMyTemplate(t: MyTemplate) {
  requireTrainer();
  const put = (d: State, x: MyTemplate) => { const i = d.templates.findIndex((y) => y.id === x.id); if (i >= 0) d.templates[i] = x; else { d.templates.push(x); d.templates.sort((a, b) => a.createdAt.localeCompare(b.createdAt)); } };
  mutate((d) => put(d, t));
  api<MyTemplate>('PUT', `/api/templates/${encodeURIComponent(t.id)}`, t)
    .then((saved) => mutate((d) => { if (d.templates.some((y) => y.id === saved.id)) put(d, saved); }))
    .catch((err) => { notify(err); void reload(); });
}
export function deleteMyTemplate(id: string) {
  requireTrainer();
  mutate((d) => { d.templates = d.templates.filter((t) => t.id !== id); });
  api('DELETE', `/api/templates/${encodeURIComponent(id)}`).catch((err) => { notify(err); void reload(); });
}

/** Annie's review of a block-item picture (Run, Farmer Carry). Exercise pictures save with the exercise. */
export function saveArtReview(artId: string, review: ArtReview) {
  requireTrainer();
  mutate((d) => { d.blockReviews[artId] = review; });
  api('PUT', `/api/art-reviews/${encodeURIComponent(artId)}`, review).catch((err) => { notify(err); void reload(); });
}
/** What inviting returns: the invite's link (to copy), and whether it was emailed (Settings → Admin → email to clients). */
export type Invited = Client & { inviteUrl: string; emailed: boolean };
const asClient = ({ inviteUrl: _u, emailed: _e, ...c }: Invited): Client => c;
/** Adds them to the roster and makes their invite; emailed only while "Send email to clients" is on. */
export async function inviteClient(name: string, email: string): Promise<Invited> {
  requireTrainer();
  const c = await api<Invited>('POST', '/api/clients', { name, email });
  mutate((d) => { d.clients.push(asClient(c)); });
  return c;
}
/** Edit a client's name or email (nothing is sent; a new email ends an unused invite link). */
export async function updateClient(id: string, patch: { name?: string; email?: string }): Promise<Client> {
  requireTrainer();
  const c = await api<Client>('PUT', `/api/clients/${encodeURIComponent(id)}`, patch);
  mutate((d) => { const i = d.clients.findIndex((x) => x.id === id); if (i >= 0) d.clients[i] = c; });
  return c;
}
/** Remove a client: signed out for good and out of every class (the server does both). */
export async function removeClient(id: string) {
  requireTrainer();
  await api('DELETE', `/api/clients/${encodeURIComponent(id)}`);
  mutate((d) => { d.clients = d.clients.filter((x) => x.id !== id); });
  await refreshAdmin();
}
export async function reinvite(id: string): Promise<Invited> {
  requireTrainer();
  const c = await api<Invited>('POST', '/api/invites', { clientId: id });
  mutate((d) => { const i = d.clients.findIndex((x) => x.id === id); if (i >= 0) d.clients[i] = asClient(c); });
  return c;
}

/** "Report a problem" (Studio, and everyone's Settings): recorded on the server (and its log) for Paul to paste into Claude. */
export function reportProblem(r: { note: string; screen: string; workoutId?: string; publicationId?: string; userAgent?: string; appVersion?: string; sound?: string }) {
  return api<{ id: string; at: string }>('POST', '/api/problems', r);
}

// ── Settings → Account (everyone) ──

/** The Studio's welcome was finished or skipped: not shown again for this account (on any device). Sends nothing. */
export function markWelcomed() {
  mutate((d) => { if (d.account) d.account.welcomed = true; });
  api<Me>('POST', '/api/me/welcomed').then(applyMe).catch(() => { /* shown again next time: harmless */ });
}

function applyMe(me: Me) {
  mutate((d) => {
    d.account = accountOf(me);
    if (me.app) d.app = me.app;
    if (d.viewer.role === me.role) d.viewer = { ...d.viewer, name: me.name };
  });
  void rememberUser(me);
}
export async function updateName(name: string) { applyMe(await api<Me>('PUT', '/api/me', { name })); }
/** A code goes to the NEW address; nothing changes until it's typed in (confirmEmailChange). */
export const requestEmailChange = (email: string) => api<CodeSent>('POST', '/api/me/email', { email });
export async function confirmEmailChange(code: string) { applyMe(await api<Me>('POST', '/api/me/email/verify', { code })); }
/** Ends every session of this person (this device too), then wipes this device like Sign out. */
export async function signOutEverywhere() {
  await flushAll().catch(() => {});
  await api('POST', '/api/auth/logout-everywhere');
  await forgetEverything();
  commit({ ...EMPTY, status: 'signed-out' });
}
export async function deleteAccount() {
  await api('POST', '/api/me/delete', { confirm: true });
  pending.clear();
  await forgetEverything();
  commit({ ...EMPTY, status: 'signed-out' });
}

// ── Settings → Admin (trainers) ──

/**
 * Settings → Admin → Data and status → Start fresh (one-time, before the reveal): clears every sent
 * or scheduled workout except Annie's past cards, every draft and every saved template, on the server.
 */
export async function startFresh(): Promise<{ workouts: number; drafts: number; templates: number }> {
  requireTrainer();
  await flushAll();
  return api('POST', '/api/admin/start-fresh', { confirm: 'START FRESH' });
}

export async function refreshAdmin() {
  requireTrainer();
  const admin = await api<AdminData>('GET', '/api/settings');
  mutate((d) => { d.admin = admin; });
}
/** Shown straight away, then saved; put back if the server refuses. */
export async function saveSettings(patch: AppSettingsPatch) {
  requireTrainer();
  const apply = (settings: AppSettings) => mutate((d) => {
    if (d.admin) d.admin.settings = settings;
    d.app = { artVisibility: settings.artVisibility, contactEmail: settings.emailToClients ? settings.contactEmail : null, timerDefaults: settings.timerDefaults };
  });
  const before = state.admin?.settings;
  if (before) apply({ ...before, ...patch });
  try {
    apply(await api<AppSettings>('PUT', '/api/settings', patch));
  } catch (e) {
    if (before) apply(before);
    throw e;
  }
}
export async function addTrainer(email: string, name?: string) {
  requireTrainer();
  await api('POST', '/api/trainers', { email, name: name || undefined });
  await refreshAdmin();
  // A client who became a trainer leaves the roster.
  const clients = await api<Client[]>('GET', '/api/clients');
  mutate((d) => { d.clients = clients; });
}
/** Fix a trainer's name (anyone with Studio access, owners included). Renaming yourself updates you too. */
export async function renameTrainer(id: string, name: string, you = false) {
  requireTrainer();
  await api('PUT', `/api/trainers/${encodeURIComponent(id)}`, { name });
  await refreshAdmin();
  if (you) applyMe(await api<Me>('GET', '/api/me'));
}
export async function removeTrainer(id: string) {
  requireTrainer();
  await api('DELETE', `/api/trainers/${encodeURIComponent(id)}`);
  await refreshAdmin();
  const clients = await api<Client[]>('GET', '/api/clients');
  mutate((d) => { d.clients = clients; });
}
export async function sendTestEmail() {
  requireTrainer();
  return api<{ ok: true; to: string }>('POST', '/api/settings/test-email');
}

// ── Past workouts ──

/** "Publish again": the same frozen workout, a new audience and day. Idempotent on the key. */
export async function republishPublication(pubId: string, audience: Audience, date: string, idempotencyKey: string, note?: string): Promise<Publication> {
  requireTrainer();
  const p = await api<Publication>('POST', `/api/publications/${encodeURIComponent(pubId)}/republish`, { audience, date, idempotencyKey, note });
  mutate((d) => { if (!d.publications.some((x) => x.id === p.id)) d.publications.push(p); });
  return p;
}

/** "Edit a copy": a new draft rebuilt from the workout as it was published. Returns its id. */
export function editCopyOf(p: Pub): string | null {
  requireTrainer();
  const src = (p as Publication).source;
  if (!src) return null;
  const when = p.dateNote ?? dayLabel(p.date);
  return createWorkout({
    ...structuredClone(src),
    id: `w_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    revision: 0,
    publishedVersion: 0,
    dirty: true,
    updatedAt: new Date().toISOString(),
    origin: `Copied from “${p.snapshot.title}” (published ${when})`,
  });
}

// ── Annie's form videos (uploaded straight from her phone to storage) ──

export interface VideoUsage { usedBytes: number; quotaBytes: number; maxFileBytes: number; warnAtFraction: number; storage: 'local' | 'blob' | null }
type UploadTarget = { driver: 'local'; method: 'PUT'; url: string } | { driver: 'blob'; clientToken: string; pathname: string };

export const videoUsage = () => api<VideoUsage>('GET', '/api/videos/usage');

/** The automatic nightly backups (Settings → Data and status). */
export interface BackupFile { name: string; sizeBytes: number; at: string }
export interface AutoBackups { enabled: boolean; last: BackupFile | null; files: BackupFile[] }
export const autoBackups = () => api<AutoBackups>('GET', '/api/backups');

/** iPhones sometimes leave File.type empty: fall back on the extension. */
export const videoTypeOf = (f: File) => (f.type || (/\.mov$/i.test(f.name) ? 'video/quicktime' : /\.mp4$/i.test(f.name) ? 'video/mp4' : '')).toLowerCase();

/**
 * Upload one video for an exercise: a ticket from the API (trainer only; type, size and quota
 * checked), the bytes straight to storage with progress, then the API attaches it.
 */
export async function uploadExerciseVideo(exerciseId: string, file: File, opts: { durationSec?: number; onProgress: (fraction: number) => void; signal: AbortSignal }): Promise<{ exercise: Exercise; usage: VideoUsage }> {
  requireTrainer();
  const start = await api<{ uploadId: string; target: UploadTarget }>('POST', '/api/videos/uploads', { exerciseId, contentType: videoTypeOf(file), sizeBytes: file.size, filename: file.name.slice(0, 200) });
  const t = start.target;
  if (t.driver === 'local') {
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', t.url);
      xhr.setRequestHeader('content-type', videoTypeOf(file));
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) opts.onProgress(e.loaded / e.total); };
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, 'The upload didn’t finish. Try again.')));
      xhr.onerror = () => reject(new ApiError(0, 'No connection. Check your Wi-Fi and try again.'));
      xhr.onabort = () => reject(new DOMException('Canceled', 'AbortError'));
      opts.signal.addEventListener('abort', () => xhr.abort(), { once: true });
      xhr.send(file);
    });
  } else {
    const { put } = await import('@vercel/blob/client');
    await put(t.pathname, file, {
      access: 'public',
      token: t.clientToken,
      contentType: videoTypeOf(file),
      multipart: file.size > 50_000_000,
      abortSignal: opts.signal,
      onUploadProgress: (p) => opts.onProgress(p.percentage / 100),
    });
  }
  opts.onProgress(1);
  const done = await api<{ exercise: Exercise; usage: VideoUsage }>('POST', `/api/videos/uploads/${encodeURIComponent(start.uploadId)}/complete`, { durationSec: opts.durationSec });
  mutate((d) => { const i = d.bank.findIndex((x) => x.id === exerciseId); if (i >= 0) d.bank[i] = done.exercise; });
  return done;
}

/** Take Annie's video off an exercise. The file itself is kept (published workouts may use it). */
export async function removeExerciseVideo(exerciseId: string): Promise<{ exercise: Exercise; usage: VideoUsage }> {
  requireTrainer();
  const r = await api<{ exercise: Exercise; usage: VideoUsage }>('DELETE', `/api/exercises/${encodeURIComponent(exerciseId)}/video`);
  mutate((d) => { const i = d.bank.findIndex((x) => x.id === exerciseId); if (i >= 0) d.bank[i] = r.exercise; });
  return r;
}
