// Which recorded "Start <name>." clip belongs to which step. Pure and testable.
//
// Every clip is Annie's approved voice (Supertonic 3 · F2), either
//  - recorded inside the reference voice-track-time.js (the original three names), or
//  - its own file in public/timer/names/, rendered by tools/render-names.py.
// public/timer/names/manifest.json lists them all, keyed by EXERCISE ID (not display name),
// so renaming an exercise never silences it. Block items with no exercise (Cardio, Run…)
// are found by name. A step with no clip gets voice.js's own fallback: the recorded "Start."

export interface ClipEntry {
  /** What the clip says, e.g. "Start goblet squat." */
  phrase: string;
  /** A file under /timer/names/ … */
  file?: string;
  /** … or a key inside voice-track-time.js (the three originals, never re-rendered). */
  builtin?: string;
  sha256?: string;
  durationSec?: number;
  seed?: number;
  /** Step names this clip also serves (block items such as "Cardio"). */
  names?: string[];
}
export interface ClipManifest {
  /** Keyed by exercise id, or by a block id such as "block-cardio" / "lead-starting-in". */
  clips: Record<string, ClipEntry>;
}

/** The three approved names recorded in voice-track-time.js, by exercise id. */
export const BUILTIN_CLIPS: ClipManifest['clips'] = {
  'narrow-squat': { phrase: 'Start narrow squats.', builtin: 'start:Narrow Squat' },
  'hammer-curl': { phrase: 'Start hammer curl.', builtin: 'start:Hammer Curl' },
  'overhead-tricep-extensions': { phrase: 'Start overhead triceps extensions.', builtin: 'start:Overhead Tricep Extensions' },
};
/** "Starting in ten seconds." for the lead-in. */
export const LEAD_IN_ID = 'lead-starting-in';
export const LEAD_IN_KEY = 'startingIn';
/** "Starting warm-up in ten seconds." for the lead-in of a workout that opens with its warm-up. */
export const LEAD_IN_WARMUP_ID = 'lead-starting-warmup-in';
export const LEAD_IN_WARMUP_KEY = 'startingWarmupIn';

type StepLike = { kind: string; name: string; exerciseId?: string; warmup?: boolean };

/**
 * Where a rendered clip is fetched from. The query carries the clip's own hash, so a re-rendered
 * clip gets a new address: the offline cache (sw/sw.ts) can keep each address forever.
 * The file itself is served untouched; the query only names the version.
 */
export function clipUrl(c: ClipEntry): string | undefined {
  if (!c.file) return undefined;
  return `/timer/names/${c.file}${c.sha256 ? `?v=${c.sha256.slice(0, 12)}` : ''}`;
}

/** The manifest id whose clip opens this step, or undefined (→ the recorded "Start."). */
export function clipIdFor(step: StepLike, manifest: ClipManifest): string | undefined {
  if (step.kind !== 'work') return undefined;
  if (step.exerciseId && manifest.clips[step.exerciseId]) return step.exerciseId;
  return Object.entries(manifest.clips).find(([, c]) => c.names?.includes(step.name))?.[0];
}

/** Only the clips this workout needs (plus "Starting in ten seconds."), so the timer loads what it uses. */
export function clipIdsFor(steps: readonly StepLike[], manifest: ClipManifest): string[] {
  const ids = new Set<string>();
  for (const s of steps) { const id = clipIdFor(s, manifest); if (id) ids.add(id); }
  if (manifest.clips[LEAD_IN_ID]) ids.add(LEAD_IN_ID);
  if (steps.some((s) => s.warmup) && manifest.clips[LEAD_IN_WARMUP_ID]) ids.add(LEAD_IN_WARMUP_ID);
  return [...ids];
}

/**
 * The assets object for TimerVoice.create: the reference clips, plus "start:<display name>"
 * for every step whose clip was found (by id, so renamed exercises keep their clip), plus the
 * lead-in. `files` holds base64 audio for the file clips that were loaded.
 */
export function workoutAssets(base: Record<string, string>, steps: readonly StepLike[], manifest: ClipManifest, files: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...base };
  const audioFor = (id: string) => {
    const c = manifest.clips[id];
    if (!c) return undefined;
    return c.file ? files[id] : c.builtin ? base[c.builtin] : undefined;
  };
  for (const s of steps) {
    const id = clipIdFor(s, manifest);
    const audio = id && audioFor(id);
    if (audio) out[`start:${s.name}`] = audio;
  }
  const lead = audioFor(LEAD_IN_ID);
  if (lead) out[LEAD_IN_KEY] = lead;
  const warm = steps.some((s) => s.warmup) ? audioFor(LEAD_IN_WARMUP_ID) : undefined;
  if (warm) out[LEAD_IN_WARMUP_KEY] = warm;
  return out;
}

/** Merge the built-in entries with the rendered manifest (rendered never replaces a built-in). */
export function withBuiltins(m: ClipManifest | null): ClipManifest {
  return { clips: { ...(m?.clips ?? {}), ...BUILTIN_CLIPS } };
}
