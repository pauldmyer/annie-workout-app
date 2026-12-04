import { useEffect, useState } from 'react';
import { resetDemo, setViewer, useStore } from './store';
import { StudioHome } from './studio/StudioHome';
import { Editor } from './studio/Editor';
import { PublishPage } from './studio/Publish';
import { BankPage } from './studio/Bank';
import { ClientsPage } from './studio/Clients';
import { ArtConcepts } from './studio/ArtConcepts';
import { Today, WorkoutDetail } from './client/Today';
import { Player } from './player/Player';
import { Icon, type IconName } from './ui/icons';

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

function ProtoBar() {
  const viewer = useStore((s) => s.viewer);
  const clients = useStore((s) => s.clients.filter((c) => c.status === 'joined'));
  const value = viewer.role === 'trainer' ? 'trainer' : viewer.clientId;
  return (
    <div className="proto-bar" role="region" aria-label="Prototype controls">
      <span className="proto-tag">Prototype</span>
      <span className="proto-note">Mock data · nothing is sent</span>
      <label className="proto-view">
        <span>View as</span>
        <select value={value} onChange={(e) => {
          const v = e.target.value;
          setViewer(v === 'trainer' ? { role: 'trainer' } : { role: 'client', clientId: v });
          go(v === 'trainer' ? '/studio' : '/today');
        }}>
          <option value="trainer">Annie (trainer)</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name} (client)</option>)}
        </select>
      </label>
      <button className="proto-reset" onClick={() => { if (confirm('Reset the prototype to its starting data?')) { resetDemo(); go('/'); } }}>Reset</button>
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
      <main className="studio-main">{children}</main>
    </div>
  );
}

function NotForClients() {
  return (
    <main className="center-page">
      <div className="empty-card">
        <h1>This page isn’t available</h1>
        <p>Annie’s Studio is only for Annie. In the real app the server refuses this request too, even from a typed-in link.</p>
        <a className="btn primary" href="#/today">Go to Today</a>
      </div>
    </main>
  );
}

export function App() {
  const route = useRoute();
  const viewer = useStore((s) => s.viewer);
  const [a, b, c] = route;
  const isTv = a === 'tv';
  let page: React.ReactNode;

  if (!a) page = viewer.role === 'trainer' ? <StudioFrame active="/studio"><StudioHome /></StudioFrame> : <Today />;
  else if (a === 'studio') {
    if (viewer.role !== 'trainer') page = <NotForClients />;
    else if (b === 'w' && c && route[3] === 'publish') page = <PublishPage id={c} />;
    else if (b === 'w' && c) page = <Editor id={c} />;
    else if (b === 'exercises') page = <StudioFrame active="/studio/exercises"><BankPage /></StudioFrame>;
    else if (b === 'clients') page = <StudioFrame active="/studio/clients"><ClientsPage /></StudioFrame>;
    else if (b === 'art') page = <StudioFrame active="/studio/exercises"><ArtConcepts /></StudioFrame>;
    else page = <StudioFrame active="/studio"><StudioHome /></StudioFrame>;
  } else if (a === 'today') page = <Today />;
  else if (a === 'workout' && b) page = <WorkoutDetail id={b} />;
  else if (a === 'play' && b) page = <Player key={b} pubId={b} mode="solo" />;
  else if (a === 'tv' && b) page = <Player key={b} pubId={b} mode="tv" />;
  else page = <NotForClients />;

  return (
    <div className={'app' + (isTv || a === 'play' ? ' fullbleed' : '')}>
      {!isTv && a !== 'play' && <ProtoBar />}
      {page}
    </div>
  );
}
