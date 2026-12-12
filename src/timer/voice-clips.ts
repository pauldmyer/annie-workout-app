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

type StepLike = { kind: string; name: string; exerciseId?: string; orExerciseId?: string; warmup?: boolean };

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

/** An "or" move's second clip, "Or run.", or undefined (it then says just its first choice). */
export function orClipIdFor(step: StepLike, manifest: ClipManifest): string | undefined {
  if (step.kind !== 'work' || !step.orExerciseId) return undefined;
  const id = `or-${step.orExerciseId}`;
  return manifest.clips[id] ? id : undefined;
}

/** A 16-bit PCM WAV's format and samples (the rendered clips: 24 kHz mono), or undefined for anything else. */
function readWav(bytes: Uint8Array): { fmt: Uint8Array; data: Uint8Array } | undefined {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return undefined;
  let fmt: Uint8Array | undefined, data: Uint8Array | undefined;
  for (let at = 12; at + 8 <= bytes.length;) {
    const size = v.getUint32(at + 4, true), body = bytes.subarray(at + 8, Math.min(bytes.length, at + 8 + size));
    if (tag(at) === 'fmt ') fmt = body;
    if (tag(at) === 'data') data = body;
    at += 8 + size + (size % 2);
  }
  if (!fmt || !data || fmt.length < 16) return undefined;
  const f = new DataView(fmt.buffer, fmt.byteOffset, fmt.byteLength);
  return f.getUint16(0, true) === 1 && f.getUint16(14, true) === 16 ? { fmt, data } : undefined;
}
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function toB64(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }

/**
 * "Start bike." then "Or run.": two of Annie's clips, back to back with a short pause, as one WAV
 * (the reference voice.js plays one clip per step; it isn't changed). The samples are copied as they
 * are, never re-encoded. Undefined if the two aren't the same plain 16-bit PCM format.
 */
export function joinClips(first: string, second: string, gapSec = 0.18): string | undefined {
  try { return join(first, second, gapSec); } catch { return undefined; }
}
function join(first: string, second: string, gapSec: number): string | undefined {
  const a = readWav(fromB64(first)), b = readWav(fromB64(second));
  if (!a || !b || a.fmt.length !== b.fmt.length || !a.fmt.every((x, i) => x === b.fmt[i])) return undefined;
  const f = new DataView(a.fmt.buffer, a.fmt.byteOffset, a.fmt.byteLength);
  const blockAlign = f.getUint16(12, true), rate = f.getUint32(4, true);
  const gap = Math.round(rate * gapSec) * blockAlign;
  const dataLen = a.data.length + gap + b.data.length;
  const out = new Uint8Array(12 + 8 + a.fmt.length + 8 + dataLen);
  const v = new DataView(out.buffer);
  const put = (at: number, s: string) => { for (let i = 0; i < 4; i++) out[at + i] = s.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, out.length - 8, true); put(8, 'WAVE');
  put(12, 'fmt '); v.setUint32(16, a.fmt.length, true); out.set(a.fmt, 20);
  const d = 20 + a.fmt.length;
  put(d, 'data'); v.setUint32(d + 4, dataLen, true);
  out.set(a.data, d + 8); out.set(b.data, d + 8 + a.data.length + gap);
  return toB64(out);
}

/** Only the clips this workout needs (plus "Starting in ten seconds."), so the timer loads what it uses. */
export function clipIdsFor(steps: readonly StepLike[], manifest: ClipManifest): string[] {
  const ids = new Set<string>();
  for (const s of steps) { const id = clipIdFor(s, manifest); if (id) ids.add(id); const or = orClipIdFor(s, manifest); if (or) ids.add(or); }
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
    if (!audio) continue;
    // An "or" move: "Start bike." then "Or run." (or just "Start bike." if the second clip is missing).
    const orId = orClipIdFor(s, manifest), second = orId && audioFor(orId);
    out[`start:${s.name}`] = (second && joinClips(audio, second)) || audio;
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
