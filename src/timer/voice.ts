import { clipIdsFor, clipUrl, LEAD_IN_KEY, LEAD_IN_WARMUP_KEY, withBuiltins, workoutAssets, type ClipManifest } from './voice-clips';
// Thin typed adapter over the approved reference voice (public/timer/*.js, byte-identical
// to AnnieTimerReference/dist). Nothing here synthesizes speech: if a move has no
// recorded "Start <name>" clip, voice.js's own fallback plays the generic "Start." clip.
// Browser speechSynthesis is never used.

type Assets = Record<string, string>;
interface VoiceInstance {
  load(): Promise<boolean>;
  countdown(ms: number): boolean;
  clearCountdown(): void;
  announce(keys: string[]): boolean;
  stop(): void;
  preview(seconds: number): boolean;
}
interface TimerVoiceApi {
  create(ctx: AudioContext, assets: Assets): VoiceInstance;
  cuesFor(event: string, step: { kind: string; name: string } | null, assets: Assets): string[];
}
interface PhoneAudioApi {
  isAppleMobile(device: Navigator): boolean;
  route(device: Navigator, enabled: boolean): boolean;
}
declare global {
  interface Window {
    TimerVoice?: TimerVoiceApi;
    TimerVoiceAssets?: Assets;
    PhoneAudio?: PhoneAudioApi;
    webkitAudioContext?: typeof AudioContext;
  }
}

/**
 * Approved clips that live as their own files next to the reference voice (public/timer).
 * Treated exactly like the reference clips: never edited or re-encoded, hash-checked by
 * `npm run check:voice`, decoded by voice.js itself. Key → file.
 */
export const EXTRA_CLIPS: Record<string, string> = {
  /** "That's halfway." Supertonic 3 · F2 · 24 kHz mono 16-bit, 0.898 s (Luke, Dec 2026). */
  halfway: '/timer/thats-halfway.wav',
};
const extra: Assets = {};
let extrasLoading: Promise<void> | null = null;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Fetch the extra clips once, when the timer screen opens (well before Start), so they are
 * in memory with the rest of the voice and keep working if Wi-Fi drops after Start.
 * A clip that fails to load is simply silent; the on-screen label still shows.
 */
export function loadExtraClips(): Promise<void> {
  extrasLoading ??= Promise.all(Object.entries(EXTRA_CLIPS).map(async ([key, url]) => {
    try {
      const res = await fetch(url);
      if (res.ok) extra[key] = toBase64(await res.arrayBuffer());
    } catch { /* offline before first load: stays silent */ }
  })).then(() => undefined);
  return extrasLoading;
}

/** The reference clips plus the extra approved clips, as one assets object for TimerVoice.create. */
export const assets = (): Assets => ({ ...(window.TimerVoiceAssets ?? {}), ...extra });

let manifestLoading: Promise<ClipManifest> | null = null;
/** The name-clip manifest (public/timer/names/manifest.json) plus the three built-in clips. */
export function loadManifest(): Promise<ClipManifest> {
  manifestLoading ??= fetch('/timer/names/manifest.json')
    .then((r) => (r.ok ? (r.json() as Promise<ClipManifest>) : null))
    .catch(() => null)
    .then(withBuiltins);
  return manifestLoading;
}
async function fetchBase64(url: string): Promise<string | undefined> {
  try {
    const res = await fetch(url);
    return res.ok ? toBase64(await res.arrayBuffer()) : undefined;
  } catch { return undefined; }
}

/**
 * The cues for a timer event, from the approved voice.js, minus its "Time." clip.
 * Pass the WORKOUT's assets (VoiceDriver.assets()), so voice.js sees its "start:<name>" clips.
 * Decision (Luke, Dec 4 2026): an interval ends straight into the next opening cue
 * ("Rest." / "Start <name>." / "Start."), and the workout ends with "You are all done."
 * voice.js itself stays byte-identical; the `time` clip is simply no longer requested.
 */
export function cuesFor(event: 'start' | 'intervalEnd' | 'done', step: { kind: string; name: string } | null, workoutAssets: Assets = assets()): string[] {
  return (window.TimerVoice?.cuesFor(event, step, workoutAssets) ?? []).filter((key) => key !== 'time');
}

export function isAppleMobile(): boolean {
  return window.PhoneAudio?.isAppleMobile(navigator) ?? false;
}
export function routeAudio(enabled: boolean) {
  window.PhoneAudio?.route(navigator, enabled);
}

/** Mirrors reference app.js `audio()`: resume inside the tap, load clips, 2.5 s timeout, rebuild a dead context. */
export class VoiceDriver {
  ctx: AudioContext | null = null;
  voice: VoiceInstance | null = null;
  private retry = false;
  private manifest: ClipManifest = withBuiltins(null);
  private files: Record<string, string> = {};
  private preloading: Promise<void> | null = null;
  private preparing: Promise<void> | null = null;
  /** `steps`: this workout's steps, so only the name clips it uses are loaded. */
  constructor(private steps: readonly { kind: string; name: string; exerciseId?: string }[] = []) {}

  /**
   * Fetch, when the timer screen opens (before Start), the extra approved clips and the name
   * clips this workout uses. Everything is then in memory: Wi-Fi can drop after Start.
   */
  preload(): Promise<void> {
    this.preloading ??= (async () => {
      const [, manifest] = await Promise.all([loadExtraClips(), loadManifest()]);
      this.manifest = manifest;
      await Promise.all(clipIdsFor(this.steps, manifest).map(async (id) => {
        const entry = manifest.clips[id];
        const url = entry && clipUrl(entry);
        const audio = url ? await fetchBase64(url) : undefined;
        if (audio) this.files[id] = audio;
      }));
    })();
    return this.preloading;
  }

  /**
   * Get the voice ready BEFORE Start (Luke, Dec 8 2026: on an iPhone the opening line came ~3 s late,
   * because Start was the moment every clip got decoded). When the timer screen opens: fetch the clips,
   * make the audio context (it waits, silent, until Start resumes it inside the tap, as iOS requires)
   * and decode every clip. Start then only has to resume it. Harmless if it fails: Start does it all.
   */
  prepare(): Promise<void> {
    this.preparing ??= (async () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      await this.preload();
      if (!AC || !window.TimerVoice || this.ctx) return;
      try {
        const ctx = new AC({ latencyHint: 'playback' });
        this.ctx = ctx;
        this.voice = window.TimerVoice.create(ctx, this.assets());
        await this.voice.load();
      } catch { /* Start sets the audio up again */ }
    })();
    return this.preparing;
  }

  /**
   * This workout's assets: reference clips + extras + "start:<name>" for each step that has a clip.
   * Built once per set of loaded clips, not on every cue: joining an "or" move's two clips takes a few
   * milliseconds each, and every step asks (Dec 13 2026: a workout of 136 "or" moves took 2 s a step).
   */
  assets(): Assets {
    const base = assets();
    const loaded = `${Object.keys(base).length}/${Object.keys(this.files).length}`;
    if (this.built?.manifest === this.manifest && this.built.loaded === loaded) return this.built.value;
    const value = workoutAssets(base, this.steps, this.manifest, this.files);
    this.built = { manifest: this.manifest, loaded, value };
    return value;
  }
  private built?: { manifest: ClipManifest; loaded: string; value: Assets };
  hasLeadIn(): boolean {
    return Object.hasOwn(this.assets(), LEAD_IN_KEY);
  }
  /** "Starting warm-up in ten seconds." is loaded (the workout opens with its warm-up). */
  hasWarmupLeadIn(): boolean {
    return Object.hasOwn(this.assets(), LEAD_IN_WARMUP_KEY);
  }

  async ensure(): Promise<boolean> {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !window.TimerVoice) return false;
    routeAudio(true);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!this.ctx || this.ctx.state === 'closed' || (this.retry && this.ctx.state !== 'running')) {
        this.voice?.stop();
        if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => {});
        this.ctx = new AC({ latencyHint: 'playback' });
        this.voice = null;
      }
      const active = this.ctx;
      // resume() must be called synchronously inside the tap (iOS); everything else can wait.
      const resume = active.state !== 'running' ? active.resume() : Promise.resolve();
      const api = window.TimerVoice;
      const ready = (async () => {
        await this.preload();
        if (active !== this.ctx) return false;
        this.voice ??= api.create(active, this.assets());
        const [, loaded] = await Promise.all([resume, this.voice.load()]);
        return loaded && active.state === 'running';
      })();
      const ok = await Promise.race([ready, new Promise<boolean>((r) => { timeout = setTimeout(() => r(false), 2500); })]);
      if (active === this.ctx) this.retry = !ok;
      return ok && active === this.ctx;
    } catch {
      this.retry = true;
      return false;
    } finally {
      clearTimeout(timeout);
    }
  }
}
