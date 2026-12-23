import { lazy, Suspense, useEffect, useState } from 'react';
import { ChristmasWelcome } from './ChristmasWelcome';
import { boot, clearNotice, dayLabel, devUsers, resetDemo, resolveConflict, setViewer, useStore } from './store';
import { Today, WorkoutDetail } from './client/Today';
import { InvitePage, SignIn } from './client/SignIn';
import { ClientSettings } from './client/Settings';
import { Player } from './player/Player';
import { AnnieLogo } from './ui/AnnieMark';
import { Icon } from './ui/icons';
import { Confirm, Sheet } from './ui/Sheet';
import { applyUpdate, usePwa } from './pwa/register';
import { fmtLong } from '../shared/compile';
import { unconfirmedOf } from '../shared/unconfirmed';

// Annie's Studio is its own bundle, loaded only when she opens it: clients never download it.
const StudioApp = lazy(() => import('./studio/StudioApp'));

export function useRoute(): string[] {
  const get = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [r, setR] = useState(get);
  useEffect(() => {
    // A new page starts at its top (the window kept the last page's scroll: Schedule could open halfway down).
    const on = () => { setR(get()); document.querySelector('main')?.scrollTo(0, 0); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}
export const go = (path: string) => { location.hash = path; };

/** Development only: switch between Annie and the fictional demo clients. Not in production builds. */
function DevBar() {
  const [resetting, setResetting] = useState(false);
  const viewer = useStore((s) => s.viewer);
  const [users, setUsers] = useState<{ id: string; name: string; role: string }[]>([]);
  useEffect(() => { devUsers().then(setUsers).catch(() => setUsers([])); }, [viewer]);
  const value = viewer.role === 'trainer' ? users.find((u) => u.role === 'trainer')?.id ?? '' : viewer.clientId;
  return (
    <div className="proto-bar" role="region" aria-label="Prototype controls">
      <span className="proto-tag">Dev</span>
      <span className="proto-note">Memory store · demo people · emails print in the terminal</span>
      <label className="proto-view">
        <span>View as</span>
        <select value={value} onChange={(e) => {
          const u = users.find((x) => x.id === e.target.value);
          if (!u) return;
          void setViewer({ userId: u.id }).then(() => go(u.role === 'trainer' ? '/studio' : '/today'));
        }}>
          {!value && <option value="">Signed out</option>}
          {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
        </select>
      </label>
      <DevUnconfirmed />
      <button className="proto-reset" onClick={() => setResetting(true)} data-testid="demo-reset">Reset</button>
      <Confirm open={resetting} title="Reset the demo data?" body="This clears everything in development, including Annie’s picture reviews and notes." yes="Reset" danger testId="demo-reset-confirm"
        onNo={() => setResetting(false)} onYes={() => { setResetting(false); void resetDemo().then(() => go('/')); }} />
    </div>
  );
}

/** Dev bar only: the builder's pending template values ("Unconfirmed"), which the app itself never shows. */
function DevUnconfirmed() {
  const [a, b, id] = useRoute();
  const w = useStore((s) => (a === 'studio' && b === 'w' ? s.workouts.find((x) => x.id === id) : undefined));
  const notes = w ? unconfirmedOf(w) : [];
  if (!notes.length) return null;
  return <span className="proto-note" data-testid="dev-unconfirmed"><strong>Unconfirmed:</strong> {notes.join(' · ')}</span>;
}

/** Annie's official logo, side by side (src/ui/AnnieMark.tsx → AnnieLogo; brand/official/). */
export function Brand({ small }: { small?: boolean }) {
  return (
    <span className={'brand' + (small ? ' small' : '')} data-testid="brand">
      <AnnieLogo height={small ? 30 : 40} />
    </span>
  );
}

function NotForClients() {
  return (
    <main className="center-page">
      <div className="empty-card">
        <h1>This page isn’t available</h1>
        <p>Annie’s Studio is only for Annie.</p>
        <a className="btn primary" href="#/today">Go to Today</a>
      </div>
    </main>
  );
}

function Notice() {
  const notice = useStore((s) => s.notice);
  if (!notice) return null;
  return (
    <div className="notice" role="alert">
      <span>{notice}</span>
      <button className="icon-btn subtle" aria-label="Dismiss" onClick={clearNotice}><Icon name="x" size={16} /></button>
    </div>
  );
}

/** A new version is installed and waiting. Shown only at a safe moment: never while a timer runs. */
function UpdateBanner() {
  const { updateReady, busy } = usePwa();
  if (!updateReady || busy) return null;
  return (
    <div className="update-banner" role="status" data-testid="update-ready">
      <span>A new version of the app is ready.</span>
      <button className="btn small" onClick={applyUpdate} data-testid="update-reload">Reload</button>
    </div>
  );
}

/** Annie without a connection: the Studio needs one, but the workouts she opened here still run. */
function OfflineStudio() {
  const pubs = useStore((s) => s.publications);
  return (
    <main className="center-page">
      <div className="empty-card" data-testid="offline-studio">
        <Brand />
        <h1>You’re offline</h1>
        <p className="muted">The Studio needs a connection. Workouts you opened on this device still run:</p>
        {pubs.length ? (
          <ul className="list-card">
            {pubs.map((p) => (
              <li key={p.id} className="row-link">
                <div><strong>{p.snapshot.title}</strong><span className="muted small">{dayLabel(p.date)} · {fmtLong(p.snapshot.totalSeconds)}</span></div>
                <a className="btn small" href={`#/tv/${p.id}`}>Run on TV</a>
              </li>
            ))}
          </ul>
        ) : <p className="muted">None yet: open a workout while online to keep it here.</p>}
        <button className="btn primary" onClick={() => void boot()}>Try again</button>
      </div>
    </main>
  );
}

function ConflictSheet() {
  const conflict = useStore((s) => s.conflict);
  if (!conflict) return null;
  return (
    <Sheet open onClose={() => {}} title="Edited on another device">
      <p><strong>{conflict.mine.title}</strong> was changed on another device while you were editing here.</p>
      <div className="stack">
        <button className="btn primary" onClick={() => void resolveConflict('mine')} data-testid="keep-mine">Keep mine</button>
        <button className="btn" onClick={() => void resolveConflict('theirs')} disabled={!conflict.theirs}>Use theirs</button>
      </div>
    </Sheet>
  );
}

export function App() {
  const route = useRoute();
  const status = useStore((s) => s.status);
  const viewer = useStore((s) => s.viewer);
  const offline = useStore((s) => s.offline);
  const [a, b] = route;
  useEffect(() => { void boot(); }, []);
  const isTv = a === 'tv';
  // The Christmas welcome video: trainers only, from Settings → Admin → Welcome video. Its old address
  // (Annie's QR code) opens the app for anyone else (Luke, Dec 23 2026).
  const welcome = a === 'welcome' && status === 'ready' && viewer.role === 'trainer';
  const bare = isTv || welcome; // full screen, no dev bar
  let page: React.ReactNode;

  useEffect(() => { if (a === 'welcome' && status !== 'loading' && !welcome) go('/'); }, [a, status, welcome]);

  if (welcome) page = <ChristmasWelcome />;
  else if (a === 'invite' && b) page = <InvitePage token={b} />;
  else if (status === 'loading') page = <main className="center-page" aria-busy="true"><Brand /></main>;
  else if (status === 'signed-out') page = <SignIn />;
  else if (status === 'error') page = <main className="center-page"><div className="empty-card"><h1>Can’t reach the app</h1><p className="muted">Check your connection and try again.</p><button className="btn primary" onClick={() => void boot()}>Try again</button></div></main>;
  else if (!a || a === 'studio' || a === 'welcome') {
    if (viewer.role === 'trainer' && offline) page = <OfflineStudio />;
    else if (viewer.role === 'trainer') page = <Suspense fallback={<main className="center-page" aria-busy="true"><Brand /></main>}><StudioApp route={a ? route : ['studio']} /></Suspense>;
    else page = a ? <NotForClients /> : <Today />;
  } else if (a === 'today') page = <Today />;
  else if (a === 'settings') {
    // Trainers have Settings in the Studio (with Admin); offline, the client version works for anyone.
    if (viewer.role === 'trainer' && !offline) page = <Suspense fallback={<main className="center-page" aria-busy="true"><Brand /></main>}><StudioApp route={['studio', ...route]} /></Suspense>;
    else page = <ClientSettings section={b} />;
  }
  else if (a === 'workout' && b) page = <WorkoutDetail id={b} />;
  else if (a === 'play' && b) page = <Player key={b} pubId={b} mode="solo" />;
  else if (a === 'tv' && b) page = <Player key={b} pubId={b} mode="tv" />;
  else page = <NotForClients />;

  return (
    <div className={'app' + (bare || a === 'play' ? ' fullbleed' : '')}>
      {import.meta.env.DEV && !bare && a !== 'play' && <DevBar />}
      <Notice />
      <UpdateBanner />
      {page}
      <ConflictSheet />
    </div>
  );
}
