import { useEffect, useState } from 'react';

// "Add to Home Screen", only where it applies:
//  - iPhone/iPad Safari (not yet installed): how to do it (iOS has no install button for websites)
//  - Chrome/Edge (desktop, Android): an Install button, when the browser offers one
//  - already installed (opened from the Home Screen or as an app): nothing

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; listeners.forEach((l) => l()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((l) => l()); });
}

/** Opened from the Home Screen (or installed as an app). */
export const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
/** iPhone or iPad (iPadOS reports itself as a Mac with touch). */
export const appleMobile = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function InstallHint() {
  const [, setTick] = useState(0);
  useEffect(() => { const l = () => setTick((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  if (standalone()) return null;
  if (deferred) {
    const ask = deferred;
    return (
      <p className="hint center">
        <button className="btn small" data-testid="install-app" onClick={() => { void ask.prompt(); void ask.userChoice.then(() => { deferred = null; setTick((n) => n + 1); }); }}>Install the app</button>
        <span className="small muted"> One tap away, and workouts you’ve opened run offline.</span>
      </p>
    );
  }
  if (appleMobile()) return <p className="hint center" data-testid="install-hint">Tip: in Safari, tap Share → <strong>Add to Home Screen</strong> to keep Annie one tap away. Workouts you’ve opened then run without Wi-Fi.</p>;
  return null;
}
