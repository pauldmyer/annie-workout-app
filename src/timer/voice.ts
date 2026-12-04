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

/** Which moves have their own recorded opening cue. */
export function hasNamedClip(name: string): boolean {
  return Object.hasOwn(assets(), 'start:' + name);
}
export function recordedNames(): string[] {
  return Object.keys(assets()).filter((k) => k.startsWith('start:')).map((k) => k.slice(6));
}

/**
 * The cues for a timer event, from the approved voice.js, minus its "Time." clip.
 * Decision (Luke, Dec 4 2026): an interval ends straight into the next opening cue
 * ("Rest." / "Start <name>." / "Start."), and the workout ends with "You are all done."
 * voice.js itself stays byte-identical; the `time` clip is simply no longer requested.
 */
export function cuesFor(event: 'start' | 'intervalEnd' | 'done', step: { kind: string; name: string } | null): string[] {
  return (window.TimerVoice?.cuesFor(event, step, assets()) ?? []).filter((key) => key !== 'time');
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
        await loadExtraClips();
        if (active !== this.ctx) return false;
        this.voice ??= api.create(active, assets());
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
