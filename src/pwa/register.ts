import { useSyncExternalStore } from 'react';

// The page's side of the service worker (sw/sw.ts): register it, notice new versions, and take
// one only at a safe moment.
//
// A new version installs in the background and waits. The app shows a quiet "A new version is
// ready · Reload" (src/App.tsx), but never while a timer is running or paused: the timer marks
// itself busy (useBusy in src/player/Player.tsx), and the banner appears once the workout is done
// or closed. Reloading is always the person's tap. A version also takes over by itself the next
// time the app starts with no window open.

type State = { updateReady: boolean; busy: boolean };
let state: State = { updateReady: false, busy: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function usePwa(): State { return useSyncExternalStore(subscribe, () => state); }

/** A timer is running or paused: no reload, no update banner, no background re-sign-in. */
export function setBusy(busy: boolean) { if (state.busy !== busy) set({ busy }); }
export const isBusy = () => state.busy;
/** Run `fn` now, or as soon as no timer is running. */
export function whenIdle(fn: () => void) {
  if (!state.busy) { fn(); return; }
  const off = subscribe(() => { if (!state.busy) { off(); fn(); } });
}

let waiting: ServiceWorker | null = null;
let applying = false;

/** Reload into the new version (the person tapped Reload). Never called while a timer is busy. */
export function applyUpdate() {
  if (state.busy) return;
  applying = true;
  if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
  else location.reload();
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // The new version took over because the person tapped Reload: load it.
  sw.addEventListener('controllerchange', () => { if (applying) location.reload(); });
  void sw.register('/sw.js').then((reg) => {
    const ready = (w: ServiceWorker | null) => { if (w && sw.controller) { waiting = w; set({ updateReady: true }); } };
    const watch = (w: ServiceWorker | null) => w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); });
    ready(reg.waiting);
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    // Look for a new version when the app comes back to the screen, and every 30 minutes.
    const check = () => { if (navigator.onLine) void reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => { /* no service worker (private mode, old browser): the app still works online */ });

  // A part of the app (Studio) that a newer version no longer has: reload once, when it's safe.
  window.addEventListener('vite:preloadError', (event) => {
    if (!navigator.onLine || state.busy) return;
    const last = Number(sessionStorage.getItem('annie-reloaded-at') ?? 0);
    if (Date.now() - last < 10_000) return;
    event.preventDefault();
    sessionStorage.setItem('annie-reloaded-at', String(Date.now()));
    location.reload();
  });
}

/** Is this device ready to run workouts offline (a service worker is installed and active)? */
export async function offlineCapable(): Promise<boolean> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return false;
  await navigator.serviceWorker.ready;
  return true;
}
