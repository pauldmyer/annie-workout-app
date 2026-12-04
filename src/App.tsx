import { useEffect, useState } from 'react';
import { boot, clearNotice, devUsers, resetDemo, resolveConflict, setViewer, signOut, useStore } from './store';
import { StudioHome } from './studio/StudioHome';
import { Editor } from './studio/Editor';
import { PublishPage } from './studio/Publish';
import { BankPage } from './studio/Bank';
import { ClientsPage } from './studio/Clients';
import { PicturesPage } from './studio/Pictures';
import { PastWorkout } from './studio/PastWorkout';
import { VoiceCheck } from './studio/VoiceCheck';
import { ReportProblem } from './studio/ReportProblem';
import { Today, WorkoutDetail } from './client/Today';
import { InvitePage, SignIn } from './client/SignIn';
import { Player } from './player/Player';
import { Icon, type IconName } from './ui/icons';
import { Sheet } from './ui/Sheet';

export function useRoute(): string[] {
  const get = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [r, setR] = useState(get);
  useEffect(() => {
    const on = () => { setR(get()); document.querySelector('main')?.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}
export const go = (path: string) => { location.hash = path; };

/** Development only: switch between Annie and the fictional demo clients. Not in production builds. */
function DevBar() {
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
      <button className="proto-reset" onClick={() => { if (confirm('Reset the demo data?')) void resetDemo().then(() => go('/')); }}>Reset</button>
    </div>
  );
}

export function Brand({ small }: { small?: boolean }) {
  // Text wordmark until Annie's logo file is supplied (docs/open-decisions.md).
  return (
    <span className={'brand' + (small ? ' small' : '')}>
      <span className="brand-name">Annie</span>
      <span className="brand-sub">eats and exercises</span>
    </span>
  );
}

const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '/studio', label: 'Workouts', icon: 'list' },
  { path: '/studio/exercises', label: 'Exercises', icon: 'dumbbell' },
  { path: '/studio/clients', label: 'Clients', icon: 'users' },
];

function StudioFrame({ active, children }: { active: string; children: React.ReactNode }) {
  return (
    <div className="studio-frame">
      <nav className="studio-nav" aria-label="Studio">
        <div className="studio-nav-brand"><Brand small /><span className="studio-word">Studio</span></div>
        {TABS.map((t) => (
          <a key={t.path} href={'#' + t.path} className={'nav-item' + (active === t.path ? ' on' : '')} aria-current={active === t.path ? 'page' : undefined}>
            <Icon name={t.icon} /><span>{t.label}</span>
          </a>
        ))}
      </nav>
      <main className="studio-main">
        {children}
        <StudioFooter />
      </main>
    </div>
  );
}

export function StudioFooter() {
  const [open, setOpen] = useState(false);
  return (
    <footer className="studio-foot">
      <button className="link" onClick={() => setOpen(true)} data-testid="report-problem">Report a problem</button>
      <span aria-hidden="true"> · </span>
      <a className="link" href="/api/export" download data-testid="download-backup">Download a backup</a>
      <span aria-hidden="true"> · </span>
      <button className="link" onClick={() => void signOut()}>Sign out</button>
      {open && <ReportProblem onClose={() => setOpen(false)} />}
    </footer>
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
  const [a, b, c] = route;
  useEffect(() => { void boot(); }, []);
  const isTv = a === 'tv';
  let page: React.ReactNode;

  if (a === 'invite' && b) page = <InvitePage token={b} />;
  else if (status === 'loading') page = <main className="center-page" aria-busy="true"><Brand /></main>;
  else if (status === 'signed-out') page = <SignIn />;
  else if (status === 'error') page = <main className="center-page"><div className="empty-card"><h1>Can’t reach the app</h1><p className="muted">Check your connection and try again.</p><button className="btn primary" onClick={() => void boot()}>Try again</button></div></main>;
  else if (!a) page = viewer.role === 'trainer' ? <StudioFrame active="/studio"><StudioHome /></StudioFrame> : <Today />;
  else if (a === 'studio') {
    if (viewer.role !== 'trainer') page = <NotForClients />;
    else if (b === 'w' && c && route[3] === 'publish') page = <PublishPage id={c} />;
    else if (b === 'w' && c) page = <Editor id={c} />;
    else if (b === 'past' && c) page = <PastWorkout id={c} />;
    else if (b === 'voice-check' && import.meta.env.DEV) page = <StudioFrame active="/studio/exercises"><VoiceCheck /></StudioFrame>;
    else if (b === 'exercises') page = <StudioFrame active="/studio/exercises"><BankPage /></StudioFrame>;
    else if (b === 'clients') page = <StudioFrame active="/studio/clients"><ClientsPage /></StudioFrame>;
    else if (b === 'art') page = <StudioFrame active="/studio/exercises"><PicturesPage /></StudioFrame>;
    else page = <StudioFrame active="/studio"><StudioHome /></StudioFrame>;
  } else if (a === 'today') page = <Today />;
  else if (a === 'workout' && b) page = <WorkoutDetail id={b} />;
  else if (a === 'play' && b) page = <Player key={b} pubId={b} mode="solo" />;
  else if (a === 'tv' && b) page = <Player key={b} pubId={b} mode="tv" />;
  else page = <NotForClients />;

  return (
    <div className={'app' + (isTv || a === 'play' ? ' fullbleed' : '')}>
      {import.meta.env.DEV && !isTv && a !== 'play' && <DevBar />}
      <Notice />
      {page}
      <ConflictSheet />
    </div>
  );
}
