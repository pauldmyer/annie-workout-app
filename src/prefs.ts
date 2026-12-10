import { useSyncExternalStore } from 'react';
import { TIMER_DEFAULTS } from '../shared/template-defaults';
import type { CountdownSeconds } from './timer/engine';

// Settings saved on THIS device (localStorage), for whoever uses it: the timer's sound and
// countdown, "That's halfway", moving pictures, keeping the screen awake, and the text size.
// Nothing here goes to the server, and signing out keeps them (they're the device's, not the person's).
// The keys of the first three are the ones the timer always used, so earlier choices carry over.

export type CountdownStyle = 'voice' | 'beeps';
export type TextSize = 'normal' | 'large' | 'largest';
/** Settings → Display → Appearance. Automatic follows the phone's light/dark setting. */
export type Theme = 'auto' | 'light' | 'dark';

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
  theme: Theme;
}

const KEYS: Record<keyof DevicePrefs, string> = {
  sound: 'timer-sound',
  countdown: 'timer-countdown',
  countdownStyle: 'timer-countdown-style',
  halfway: 'timer-halfway',
  motion: 'pictures-move',
  keepAwake: 'keep-awake',
  textSize: 'text-size',
  theme: 'theme',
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
/** Large unless this device chose Normal or Largest (Luke, Dec 10 2026: Large by default, easier to read). */
const sizeOf = (v: unknown): TextSize => (v === 'normal' || v === 'largest' ? v : 'large');
/** Light unless this device chose Dark or Match device settings (Luke, Dec 8 2026: light by default). */
const themeOf = (v: unknown): Theme => (v === 'auto' || v === 'dark' ? v : 'light');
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
    theme: themeOf(read(KEYS.theme)),
  };
}

let prefs: DevicePrefs = typeof localStorage === 'undefined' ? { sound: true, countdown: null, countdownStyle: null, halfway: true, motion: true, keepAwake: true, textSize: 'large', theme: 'light' } : load();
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
  if (key === 'theme') applyTheme();
  listeners.forEach((l) => l());
}

/** The whole app's text size: html[data-text-size] scales every rem (src/styles.css). */
export function applyTextSize() {
  if (typeof document !== 'undefined') document.documentElement.dataset.textSize = prefs.textSize;
}

// ── Appearance: light or dark (html[data-theme], src/styles.css), the status bar and the theme-color ──

const THEME_COLOR = { light: '#1f2b1d', dark: '#0b110a' } as const;
const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
/** The theme in use now: the device's choice, or the phone's setting when it's Match device settings. */
export const resolvedTheme = (): 'light' | 'dark' => (prefs.theme === 'auto' ? (darkQuery?.matches ? 'dark' : 'light') : prefs.theme);

export function applyTheme() {
  if (typeof document === 'undefined') return;
  const t = resolvedTheme();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[t]);
}
// Match device settings: follow the phone when it switches (at sunset, say), without a reload.
darkQuery?.addEventListener?.('change', () => { if (prefs.theme === 'auto') { applyTheme(); listeners.forEach((l) => l()); } });
