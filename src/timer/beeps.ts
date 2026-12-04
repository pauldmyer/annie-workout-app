// Countdown beeps: the alternative to the spoken count, chosen per device (docs/timing-rules.md).
// Tones are generated with Web Audio on the same AudioContext as the approved voice, so they
// follow the same audio routing (they play over podcasts on iPhone). These are tones, not
// speech: browser speech synthesis is still never used.
//
// Sound: one short, soft-attack sine "pip" per second (A5, 880 Hz), then a longer, brighter
// tone a fifth higher (E6, ~1319 Hz) at the moment the interval ends. A quiet 2nd partial gives
// the pips presence on small phone speakers without sounding harsh.

export interface Beep {
  /** Seconds from now. */
  at: number;
  high: boolean;
}

export const LOW = { freq: 880, seconds: 0.14, peak: 0.42 };
export const HIGH = { freq: 1318.51, seconds: 0.42, peak: 0.48 };

/** A beep this late (seconds) still plays, at once, rather than being dropped. */
export const LATE_GRACE = 0.3;

/**
 * Which beeps to play with `leftMs` remaining and a `countdown`-second count: one per whole
 * second from `countdown` down to 1, then the high tone at 0. A beep up to LATE_GRACE seconds
 * late plays straight away; only beeps further in the past (joining mid-count) are skipped.
 */
export function beepPlan(leftMs: number, countdown: number): Beep[] {
  const left = leftMs / 1000;
  if (!(left > 0)) return [];
  const out: Beep[] = [];
  for (let k = countdown; k >= 1; k--) {
    const at = left - k;
    if (at >= -LATE_GRACE) out.push({ at: Math.max(0, at), high: false });
  }
  out.push({ at: left, high: true });
  return out;
}

interface Scheduled { stop(at: number): void; gain: GainNode; end: number }

export class Beeper {
  private active = new Set<Scheduled>();
  private planned = false;
  private quietAt = 0;
  constructor(private getCtx: () => AudioContext | null) {}

  /** Schedule the rest of this interval's countdown. Once per interval, like the voice track. */
  schedule(leftMs: number, countdown: number): boolean {
    const ctx = this.getCtx();
    if (this.planned || !ctx || ctx.state !== 'running') return false;
    const plan = beepPlan(leftMs, countdown);
    if (!plan.length) return false;
    for (const b of plan) this.tone(ctx, ctx.currentTime + b.at, b.high ? HIGH : LOW);
    this.planned = true;
    return true;
  }

  /** Milliseconds until every scheduled beep has finished (0 if none). */
  msUntilQuiet(): number {
    const ctx = this.getCtx();
    return ctx ? Math.max(0, (this.quietAt - ctx.currentTime) * 1000) : 0;
  }

  /** A natural interval change: let the end tone ring out, allow the next interval's countdown. */
  next() { this.planned = false; }

  /** Pause, skip, +30 or a settings change: fade out anything still scheduled or sounding. */
  stop() {
    const ctx = this.getCtx();
    this.planned = false;
    this.quietAt = 0;
    if (!ctx) { this.active.clear(); return; }
    const now = ctx.currentTime;
    for (const s of this.active) {
      try {
        s.gain.gain.cancelScheduledValues(now);
        s.gain.gain.setValueAtTime(s.gain.gain.value, now);
        s.gain.gain.linearRampToValueAtTime(0, now + 0.02);
        s.stop(now + 0.03);
      } catch { /* already stopped */ }
    }
    this.active.clear();
  }

  private tone(ctx: AudioContext, at: number, t: typeof LOW) {
    try {
      const gain = ctx.createGain();
      const main = ctx.createOscillator();
      const partial = ctx.createOscillator();
      const partialGain = ctx.createGain();
      main.type = 'sine';
      main.frequency.value = t.freq;
      partial.type = 'sine';
      partial.frequency.value = t.freq * 2;
      partialGain.gain.value = 0.12;
      const end = at + t.seconds;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(t.peak, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, end);
      main.connect(gain);
      partial.connect(partialGain).connect(gain);
      gain.connect(ctx.destination);
      main.start(at);
      partial.start(at);
      main.stop(end + 0.02);
      partial.stop(end + 0.02);
      const s: Scheduled = { gain, end, stop: (when) => { main.stop(when); partial.stop(when); } };
      this.active.add(s);
      this.quietAt = Math.max(this.quietAt, end);
      main.onended = () => {
        this.active.delete(s);
        main.disconnect(); partial.disconnect(); partialGain.disconnect(); gain.disconnect();
      };
    } catch { /* audio unavailable: stay silent rather than throw mid-workout */ }
  }
}
