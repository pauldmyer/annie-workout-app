import { useState } from 'react';
import { Brand } from '../App';
import { signOut } from '../store';
import { Icon, type IconName } from '../ui/icons';
import { ReportProblem } from './ReportProblem';

// The Studio's frame (side nav on wide screens, tabs on phones) and footer. Part of the Studio
// bundle, which only Annie downloads (src/App.tsx loads src/studio/StudioApp.tsx on demand).

const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '/studio', label: 'Workouts', icon: 'list' },
  { path: '/studio/exercises', label: 'Exercises', icon: 'dumbbell' },
  { path: '/studio/clients', label: 'Clients', icon: 'users' },
];

export function StudioFrame({ active, children }: { active: string; children: React.ReactNode }) {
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

