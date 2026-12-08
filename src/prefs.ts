import { useSyncExternalStore } from 'react';
import { TIMER_DEFAULTS } from '../shared/template-defaults';
import type { CountdownSeconds } from './timer/engine';

// Settings saved on THIS device (localStorage), for whoever uses it: the timer's sound and
// countdown, "That's halfway", moving pictures, keeping the screen awake, and the text size.
// Nothing here goes to the server, and signing out keeps them (they're the device's, not the person's).
// The keys of the first three are the ones the timer always used, so earlier choices carry over.

export type CountdownStyle = 'voice' | 'beeps';
export type TextSize = 'normal' | 'large' | 'largest';

export interface DevicePrefs {
  sound: boolean;
  /** Unset: the studio's default for new devices (Settings → Admin), else TIMER_DEFAULTS. */
  countdown: CountdownSeconds | null;
  countdownStyle: CountdownStyle | null;
  halfway: boolean;
  /** Moving pictures. Off (or the phone's Reduce Motion) shows the still frame. */
  motion: boolean;
  keepAwake: boolean;
  textSize: TextSize;
}

const KEYS: Record<keyof DevicePrefs, string> = {
  sound: 'timer-sound',
  countdown: 'timer-countdown',
  countdownStyle: 'timer-countdown-style',
  halfway: 'timer-halfway',
  motion: 'pictures-move',
  keepAwake: 'keep-awake',
  textSize: 'text-size',
};

function read<T>(key: string): T | undefined {
  try {
    const v = localStorage.getItem(key);
    return v === null ? undefined : (JSON.parse(v) as T);
  } catch {
    return undefined;
  }
}

const countdownOf = (v: unknown): CountdownSeconds | null => (v === 10 || v === 5 || v === 3 ? v : null);
const styleOf = (v: unknown): CountdownStyle | null => (v === 'beeps' || v === 'voice' ? v : null);
const sizeOf = (v: unknown): TextSize => (v === 'large' || v === 'largest' ? v : 'normal');
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

function load(): DevicePrefs {
  return {
    sound: bool(read(KEYS.sound), true),
    countdown: countdownOf(read(KEYS.countdown)),
    countdownStyle: styleOf(read(KEYS.countdownStyle)),
    halfway: bool(read(KEYS.halfway), TIMER_DEFAULTS.halfway.enabled),
    motion: bool(read(KEYS.motion), true),
    keepAwake: bool(read(KEYS.keepAwake), true),
    textSize: sizeOf(read(KEYS.textSize)),
  };
}

let prefs: DevicePrefs = typeof localStorage === 'undefined' ? { sound: true, countdown: null, countdownStyle: null, halfway: true, motion: true, keepAwake: true, textSize: 'normal' } : load();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const getPrefs = () => prefs;
export function usePrefs(): DevicePrefs { return useSyncExternalStore(subscribe, getPrefs); }

export function setPref<K extends keyof DevicePrefs>(key: K, value: DevicePrefs[K]) {
  prefs = { ...prefs, [key]: value };
  try {
    if (value === null) localStorage.removeItem(KEYS[key]);
    else localStorage.setItem(KEYS[key], JSON.stringify(value));
  } catch { /* private mode: kept for this visit only */ }
  if (key === 'textSize') applyTextSize();
  listeners.forEach((l) => l());
}

/** The whole app's text size: html[data-text-size] scales every rem (src/styles.css). */
export function applyTextSize() {
  if (typeof document !== 'undefined') document.documentElement.dataset.textSize = prefs.textSize;
}
