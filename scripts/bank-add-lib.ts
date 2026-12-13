// The parts of `npm run bank:add` (scripts/bank-add.ts) that the tests use.

import { BANK, ImportedBank } from '../shared/bank';
import { Exercise as ExerciseSchema } from '../shared/schema';
import type { Exercise } from '../shared/types';
import { spokenFor } from './import-sheet';

const APP_ONLY = ['favorite', 'video', 'artReview', 'showArt', 'oneOff'] as const;
export const norm = (s: string) => s.toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();

/** Her app moves (saved to the bank, not one-offs) that the repo doesn't have yet. */
export function newAppMoves(backup: Exercise[], bank: readonly Exercise[] = BANK): Exercise[] {
  const have = new Set(bank.map((e) => e.id));
  return backup.filter((e) => e.custom && !e.oneOff && !have.has(e.id));
}

/**
 * The repo copy of one of her moves: her words, without what only the app keeps. The timer says
 * "Start <spoken>." — the app's own spoken wording if she has one, otherwise the same rule as the
 * rest of the bank (her name, lowercase). The exercise-voice skill can change it before rendering.
 */
export function repoCopy(e: Exercise): Exercise {
  const copy: Record<string, unknown> = { ...e, spoken: e.spoken || spokenFor(e.name) };
  for (const k of APP_ONLY) delete copy[k];
  return ExerciseSchema.parse(copy);
}

export function pick(moves: Exercise[], wanted: string[]): { found: Exercise[]; missing: string[] } {
  const found: Exercise[] = [];
  const missing: string[] = [];
  for (const w of wanted) {
    const hit = moves.find((e) => e.id === w) ?? moves.filter((e) => norm(e.name) === norm(w)).at(0);
    if (hit && !found.includes(hit)) found.push(hit);
    else if (!hit) missing.push(w);
  }
  return { found, missing };
}

/** The bank file with these moves added at the end; everything already there is left exactly as it was. */
export function addToBankFile(text: string, moves: Exercise[]): string {
  const raw = JSON.parse(text) as { exercises: { id: string }[] };
  const ids = new Set(ImportedBank.parse(raw).exercises.map((e) => e.id));
  raw.exercises.push(...moves.filter((e) => !ids.has(e.id)).map(repoCopy));
  ImportedBank.parse(raw);
  return JSON.stringify(raw, null, 2) + '\n';
}

