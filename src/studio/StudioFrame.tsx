import { useState } from 'react';
import { Brand } from '../App';
import { signOut, useStore } from '../store';
import { Icon, type IconName } from '../ui/icons';
import { ReportProblem } from '../ui/ReportProblem';

// The Studio's frame (side nav on wide screens, tabs on phones) and footer. Part of the Studio
// bundle, which only Annie downloads (src/App.tsx loads src/studio/StudioApp.tsx on demand).

// Schedule first (what runs when), then Build (making workouts; still the Studio's start page).
const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '/studio/schedule', label: 'Schedule', icon: 'calendar' },
  { path: '/studio', label: 'Build', icon: 'pencil' },
  { path: '/studio/exercises', label: 'Exercises', icon: 'dumbbell' },
  { path: '/studio/clients', label: 'Clients', icon: 'users' },
  { path: '/studio/settings', label: 'Settings', icon: 'settings' },
];

export function StudioFrame({ active, children }: { active: string; children: React.ReactNode }) {
  return (
    <div className="studio-frame">
      <nav className="studio-nav" aria-label="Studio">
        <div className="studio-nav-brand"><Brand small /><span className="studio-word">Studio</span></div>
        {TABS.map((t) => (
          <a key={t.path} href={'#' + t.path} className={'nav-item' + (active === t.path ? ' on' : '')} aria-current={active === t.path ? 'page' : undefined} data-testid={`studio-tab-${t.label.toLowerCase()}`}>
            <Icon name={t.icon} /><span>{t.label}</span>
          </a>
        ))}
      </nav>
      <main className="studio-main">
        {/* Phones and tablets: Annie's logo at the top (wider screens have it in the side menu). */}
        <header className="studio-top" data-testid="studio-top"><Brand small /><span className="studio-word">Studio</span></header>
        <EmailOffBanner />
        {children}
        <StudioFooter />
      </main>
    </div>
  );
}

/** Before launch "Send email to clients" is off (Settings → Admin): a reminder on every Studio page. */
function EmailOffBanner() {
  const off = useStore((s) => s.admin?.settings.emailToClients === false);
  if (!off) return null;
  return (
    <p className="email-off" role="status" data-testid="email-off-banner">
      <strong>Email to clients is off.</strong> Only trainers get sign-in codes; invites are copied as links, not emailed. <a href="#/studio/settings/admin/email">Settings</a>
    </p>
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

