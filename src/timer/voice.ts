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

export const assets = (): Assets => window.TimerVoiceAssets ?? {};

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
        this.voice = window.TimerVoice.create(this.ctx, assets());
      }
      const active = this.ctx;
      const resume = active.state !== 'running' ? active.resume() : Promise.resolve();
      const ready = Promise.all([resume, this.voice!.load()]).then(([, loaded]) => loaded && active.state === 'running');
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
