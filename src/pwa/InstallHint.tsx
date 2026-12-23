import { Fragment, useEffect, useState } from 'react';
import { HOME_SCREEN_GUIDE_URL } from '../../shared/links';
import { APP_NAME, installGuide, type InstallGuide } from './install-guide';

// "Add to Home Screen", with the steps for the browser in use (src/pwa/install-guide.ts):
//  - already installed (opened from the Home Screen or as an app): nothing
//  - Chrome/Edge (desktop, Android) when the browser offers it: an Install button
//  - otherwise the browser's own steps (iPhone Safari, iPhone Chrome, Android Chrome, …)

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; listeners.forEach((l) => l()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((l) => l()); });
}

/** Opened from the Home Screen (or installed as an app). */
export const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
/** This browser's steps. */
export const guide = (): InstallGuide => installGuide({ userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints });
/** iPhone or iPad, any browser (they all keep the Home Screen app's sign-in separate). */
export const appleMobile = () => guide().ios;

/** The guide's wording marks taps in <b>…</b>; shown as <strong>, never as raw HTML. */
export function Rich({ text }: { text: string }) {
  return <>{text.split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>))}</>;
}

/** The numbered steps for this browser, then `last` (e.g. "Open the new icon…"). */
export function InstallSteps({ last }: { last?: React.ReactNode }) {
  const g = guide();
  return (
    <>
      <ol className="steps" data-testid="install-steps" data-browser={g.browser}>
        {g.steps.map((s) => <li key={s}><Rich text={s} /></li>)}
        {last && <li>{last}</li>}
      </ol>
      {/* The picture guide covers phones only. */}
      {!g.browser.startsWith('desktop') && (
        <p><a className="link tap install-guide" href={HOME_SCREEN_GUIDE_URL} target="_blank" rel="noreferrer" data-testid="install-guide">Tap here for detailed instructions with pictures</a></p>
      )}
    </>
  );
}

function useInstallPrompt() {
  const [, setTick] = useState(0);
  useEffect(() => { const l = () => setTick((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return { ask: deferred, done: () => { deferred = null; setTick((n) => n + 1); } };
}

/** The tip at the bottom of Today (and after joining on a laptop or Android). */
export function InstallHint() {
  const { ask, done } = useInstallPrompt();
  if (standalone()) return null;
  if (ask) {
    return (
      <p className="hint center">
        <button className="btn small" data-testid="install-app" onClick={() => { void ask.prompt(); void ask.userChoice.then(done); }}>Install the app</button>
        <span className="small muted"> One tap away, and workouts you’ve opened run offline.</span>
      </p>
    );
  }
  const g = guide();
  if (!g.tip) return null;
  return <p className="hint center" data-testid="install-hint" data-browser={g.browser}><Rich text={g.tip} /></p>;
}

/** Settings → App: the same, as a block with numbered steps. */
export function InstallSection() {
  const { ask, done } = useInstallPrompt();
  if (standalone()) return <p className="muted" data-testid="installed">Installed: you opened {APP_NAME} from your Home Screen.</p>;
  const g = guide();
  return (
    <>
      {ask && <p><button className="btn" data-testid="install-app" onClick={() => { void ask.prompt(); void ask.userChoice.then(done); }}>Install the app</button></p>}
      {g.steps.length > 0 ? <InstallSteps last={<>Open <strong>{APP_NAME}</strong> from your Home Screen. Workouts you’ve opened there run without Wi-Fi.</>} /> : !ask && <p className="muted">This browser can’t add apps to the Home Screen. On a phone, open the app in Safari (iPhone) or Chrome (Android).</p>}
    </>
  );
}
