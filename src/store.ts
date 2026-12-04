import { useSyncExternalStore } from 'react';
import { BANK } from './domain/bank';
import { snapshotOf } from './domain/compile';
import { CIRCUITS, uid } from './domain/templates';
import type { Audience, Client, Exercise, Publication, Viewer, Workout } from './domain/types';

// ─────────────────────────────────────────────────────────────────────────
// PROTOTYPE DATA LAYER. Everything lives in this browser's localStorage.
// The functions below are shaped like the production API (docs/product-spec.md §API)
// and apply the same access rules the server will enforce:
//   - Studio reads/writes require the trainer role.
//   - A client sees live class publications plus publications addressed to them, nothing else.
//   - Publishing is idempotent on idempotencyKey; publications are frozen snapshots.
// No email is sent, no account is created, nothing leaves the device.
// ─────────────────────────────────────────────────────────────────────────

export interface State {
  bank: Exercise[];
  workouts: Workout[];
  publications: Publication[];
  clients: Client[];
  viewer: Viewer;
}

const KEY = 'annie-prototype-v1';

export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return localDate(d);
}
/** Next weekday after `iso` (class runs Mon–Fri per the monthly schedule). */
export function nextClassDay(iso: string): string {
  let d = addDays(iso, 1);
  while ([0, 6].includes(new Date(d + 'T12:00:00').getDay())) d = addDays(d, 1);
  return d;
}
export function dayLabel(iso: string, today = localDate()): string {
  const d = new Date(iso + 'T12:00:00');
  const base = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  if (iso === today) return `Today · ${base}`;
  if (iso === addDays(today, 1)) return `Tomorrow · ${base}`;
  return base;
}

const CLIENTS: Client[] = [
  { id: 'c_maya', name: 'Maya Chen', email: 'maya@example.com', status: 'joined', inMainClass: true },
  { id: 'c_jordan', name: 'Jordan Ellis', email: 'jordan@example.com', status: 'joined', inMainClass: true },
  { id: 'c_priya', name: 'Priya Shah', email: 'priya@example.com', status: 'joined', inMainClass: true },
  { id: 'c_tom', name: 'Tom Becker', email: 'tom@example.com', status: 'joined', inMainClass: true },
  { id: 'c_rosa', name: 'Rosa Alvarez', email: 'rosa@example.com', status: 'joined', inMainClass: true },
  { id: 'c_dana', name: 'Dana Kim', email: 'dana@example.com', status: 'invited', inMainClass: true, inviteExpires: addDays(localDate(), 6) },
  { id: 'c_chris', name: 'Chris Wu', email: 'chris@example.com', status: 'expired', inMainClass: true, inviteExpires: addDays(localDate(), -2) },
];

function publishInto(s: State, w: Workout, audience: Audience, date: string, note?: string, at = new Date()): Publication {
  const byId = new Map(s.bank.map((e) => [e.id, e]));
  w.publishedVersion += 1;
  w.dirty = false;
  const p: Publication = { id: uid('pub'), workoutId: w.id, version: w.publishedVersion, audience, date, note, publishedAt: at.toISOString(), idempotencyKey: uid('idem'), status: 'live', snapshot: snapshotOf(w, byId) };
  s.publications.push(p);
  return p;
}

function seed(): State {
  const today = localDate();
  const s: State = { bank: BANK.map((e) => ({ ...e })), workouts: [], publications: [], clients: CLIENTS.map((c) => ({ ...c })), viewer: { role: 'trainer' } };
  // Today's class: Upper Back, Shoulders & Legs (from the Nov card)
  const ubsl = CIRCUITS.find((c) => c.key === 'ubsl')!.build();
  s.workouts.push(ubsl);
  publishInto(s, ubsl, { type: 'class' }, today, 'Grab a kettlebell and two sets of dumbbells.');
  // Earlier this week: Lower Back, Triceps & Glutes
  const lbtg = CIRCUITS.find((c) => c.key === 'lbtg')!.build();
  s.workouts.push(lbtg);
  publishInto(s, lbtg, { type: 'class' }, addDays(today, -2));
  // A private travel assignment for Maya
  const travel = CIRCUITS.find((c) => c.key === 'ubbq')!.build();
  travel.title = 'Hotel gym: Upper Back, Biceps & Quads';
  s.workouts.push(travel);
  publishInto(s, travel, { type: 'person', clientId: 'c_maya' }, today, 'For your Denver trip — dumbbells only. Wall sit works against any wall.');
  return s;
}

function read(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch { /* ignore */ }
  return seed();
}

let state: State = read();
const listeners = new Set<() => void>();
function commit(next: State) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
function mutate(fn: (draft: State) => void) {
  const draft = structuredClone(state);
  fn(draft);
  commit(draft);
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Subscribe to the (immutable) state snapshot and select in render, so selectors may return fresh arrays. */
export function useStore<T>(select: (s: State) => T): T {
  return select(useSyncExternalStore(subscribe, getSnapshot));
}
function getSnapshot() { return state; }
export const getState = () => state;

export class Forbidden extends Error {}
function requireTrainer() {
  if (state.viewer.role !== 'trainer') throw new Forbidden('Studio is only available to Annie.');
}

// ── Viewer (prototype role switcher only) ──
export function setViewer(v: Viewer) { mutate((d) => { d.viewer = v; }); }
export function resetDemo() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } commit(seed()); }

// ── Client-facing reads (server-enforced in production) ──
export function canSee(viewer: Viewer, p: Publication): boolean {
  if (viewer.role === 'trainer') return true;
  if (p.status !== 'live') return false;
  return p.audience.type === 'class' || p.audience.clientId === viewer.clientId;
}
export function visiblePublications(s: State): Publication[] {
  return s.publications.filter((p) => canSee(s.viewer, p));
}
export function getPublication(id: string): Publication {
  const p = state.publications.find((x) => x.id === id);
  if (!p || !canSee(state.viewer, p)) throw new Forbidden('Not found'); // same answer for "missing" and "not yours"
  return p;
}

// ── Studio writes ──
export function createWorkout(w: Workout): string { requireTrainer(); mutate((d) => { d.workouts.unshift(w); }); return w.id; }
export function saveWorkout(w: Workout) {
  requireTrainer();
  mutate((d) => {
    const i = d.workouts.findIndex((x) => x.id === w.id);
    const next = { ...w, updatedAt: new Date().toISOString(), dirty: true };
    if (i >= 0) d.workouts[i] = next; else d.workouts.unshift(next);
  });
}
export function deleteWorkout(id: string) { requireTrainer(); mutate((d) => { d.workouts = d.workouts.filter((w) => w.id !== id); }); }

/** Idempotent: the same key always returns the same publication (double-tap, retry, flaky Wi-Fi). */
export function publish(workoutId: string, audience: Audience, date: string, idempotencyKey: string, note?: string): Publication {
  requireTrainer();
  const existing = state.publications.find((p) => p.idempotencyKey === idempotencyKey);
  if (existing) return existing;
  let out!: Publication;
  mutate((d) => {
    const w = d.workouts.find((x) => x.id === workoutId)!;
    const byId = new Map(d.bank.map((e) => [e.id, e]));
    w.publishedVersion += 1;
    w.dirty = false;
    out = { id: uid('pub'), workoutId, version: w.publishedVersion, audience, date, note, publishedAt: new Date().toISOString(), idempotencyKey, status: 'live', snapshot: snapshotOf(w, byId) };
    d.publications.push(out);
  });
  return out;
}
export function unpublish(pubId: string) {
  requireTrainer();
  mutate((d) => { const p = d.publications.find((x) => x.id === pubId); if (p) p.status = 'unpublished'; });
}
export function saveExercise(e: Exercise) {
  requireTrainer();
  mutate((d) => { const i = d.bank.findIndex((x) => x.id === e.id); if (i >= 0) d.bank[i] = e; else d.bank.push(e); });
}
export function inviteClient(name: string, email: string) {
  requireTrainer();
  mutate((d) => { d.clients.push({ id: uid('c'), name, email, status: 'invited', inMainClass: true, inviteExpires: addDays(localDate(), 7) }); });
}
export function reinvite(id: string) {
  requireTrainer();
  mutate((d) => { const c = d.clients.find((x) => x.id === id); if (c) { c.status = 'invited'; c.inviteExpires = addDays(localDate(), 7); } });
}
