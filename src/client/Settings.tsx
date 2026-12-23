import { useEffect, useState, type ReactNode } from 'react';
import { Brand } from '../App';
import { confirmEmailChange, deleteAccount, requestEmailChange, signOut, signOutEverywhere, updateName, useStore } from '../store';
import { setPref, usePrefs, type TextSize, type Theme } from '../prefs';
import { deviceCountdown, deviceCountdownStyle } from '../timer/useTimer';
import type { CountdownSeconds } from '../timer/engine';
import { clearSavedWorkouts, offlineSummary } from '../offline';
import { APP_VERSION, checkForUpdate, usePwa } from '../pwa/register';
import { InstallSection } from '../pwa/InstallHint';
import { useReducedMotion } from '../ui/Art';
import { ReportProblem } from '../ui/ReportProblem';
import { Sheet } from '../ui/Sheet';
import { Icon, type IconName } from '../ui/icons';
import { dayLabel } from '../store';
import { ClientNav } from './ClientNav';
import { EmptyState } from '../ui/EmptyState';

// Settings, for everyone (clients in their app, trainers in the Studio with an extra Admin section).
//  - Account: on the server, and every rule is the server's (server/app.ts → /api/me…).
//  - Timer, Display: saved on THIS device (src/prefs.ts); the timer reads them live.
//  - Offline: what this device keeps (src/offline.ts).
//  - App: Add to Home Screen, the version and updates, Report a problem, Contact Annie.

/** The client app's Settings tab (#/settings, and #/settings/<section>). */
export function ClientSettings({ section }: { section?: string }) {
  return (
    <div className="client">
      <header className="client-head"><Brand /></header>
      <main className="client-main settings">
        {!isSection(section) && <h1 className="serif">Settings</h1>}
        <SettingsSections base="#/settings" section={section} />
      </main>
      <ClientNav active="settings" />
    </div>
  );
}

/** Everyone's sections; the Studio adds Admin (trainers only). */
const SECTIONS = [
  { id: 'account', title: 'Account', icon: 'user', page: () => <AccountSection /> },
  { id: 'timer', title: 'Timer', icon: 'clock', page: () => <TimerSection /> },
  { id: 'display', title: 'Display', icon: 'eye', page: () => <DisplaySection /> },
  { id: 'offline', title: 'Offline', icon: 'download', page: () => <OfflineSection /> },
  { id: 'app', title: 'App', icon: 'settings', page: () => <AppSection /> },
] as const satisfies readonly { id: string; title: string; icon: IconName; page: () => ReactNode }[];
export const isSection = (id?: string) => id === 'admin' || SECTIONS.some((s) => s.id === id);

/**
 * Settings as a short list (Account, Timer, Display, Offline, App, and Admin for trainers); each opens
 * its own page with a back arrow. `base` is the list's address (#/settings, or #/studio/settings).
 */
export function SettingsSections({ base, section, admin }: { base: string; section?: string; admin?: { summary: string; page: ReactNode; ownBack?: boolean } }) {
  const viewer = useStore((s) => s.viewer);
  const account = useStore((s) => s.account);
  const prefs = usePrefs();
  useStore((s) => s.app.timerDefaults);
  const open = SECTIONS.find((s) => s.id === section);
  if (open || (section === 'admin' && admin)) {
    return (
      <div className="settings-detail" data-testid="settings">
        {!(section === 'admin' && admin?.ownBack) && <a className="back-link settings-back" href={base} data-testid="settings-back"><Icon name="back" size={18} /> Settings</a>}
        {open ? open.page() : admin!.page}
      </div>
    );
  }
  const summary: Record<(typeof SECTIONS)[number]['id'], string> = {
    account: [viewer.name, account?.email].filter(Boolean).join(' · '),
    timer: `${deviceCountdown()} sec · ${deviceCountdownStyle() === 'beeps' ? 'Beeps' : 'Count'} · Sound ${prefs.sound ? 'on' : 'off'}`,
    display: `${{ auto: 'Match device settings', light: 'Light', dark: 'Dark' }[prefs.theme]} · ${{ normal: 'Normal', large: 'Large', largest: 'Largest' }[prefs.textSize]} text`,
    offline: 'Workouts kept on this device',
    app: viewer.role === 'trainer' ? 'Home Screen, updates, report a problem, welcome tour' : 'Home Screen, updates, report a problem',
  };
  const items = [...SECTIONS.map((s) => ({ id: s.id as string, title: s.title as string, icon: s.icon as IconName, summary: summary[s.id] })), ...(admin ? [{ id: 'admin', title: 'Admin', icon: 'users' as IconName, summary: admin.summary }] : [])];
  return <SettingsList base={base} items={items} testId="settings" />;
}

/** A list of settings pages: title, a one-line summary of what's set, and a chevron. */
export function SettingsList({ base, items, testId }: { base: string; items: { id: string; title: string; icon?: IconName; summary: string }[]; testId: string }) {
  return (
    <ul className="list-card settings-nav" data-testid={testId}>
      {items.map((it) => (
        <li key={it.id}>
          <a className="row-link settings-link" href={`${base}/${it.id}`} data-testid={`settings-link-${it.id}`}>
            {it.icon && <span className="settings-link-icon" aria-hidden="true"><Icon name={it.icon} size={20} /></span>}
            <div><strong>{it.title}</strong><span className="muted">{it.summary}</span></div>
            <Icon name="chevron" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Section({ id, title, note, children }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="card settings-card" aria-labelledby={`${id}-h`} data-testid={`settings-${id}`}>
      <h2 id={`${id}-h`} className="card-title serif">{title}</h2>
      {note && <p className="hint">{note}</p>}
      {children}
    </section>
  );
}

export function Toggle({ label, note, checked, onChange, testId, disabled }: { label: ReactNode; note?: ReactNode; checked: boolean; onChange: (v: boolean) => void; testId: string; disabled?: boolean }) {
  return (
    <label className="switch-row settings-switch">
      <span className="switch-text">{label}{note && <small className="muted">{note}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} data-testid={testId} />
    </label>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange, testId }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; testId: string }) {
  const id = `${testId}-label`;
  return (
    <div className="settings-choice">
      <span className="cd-label" id={id}>{label}</span>
      <div className="seg" role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)} data-testid={`${testId}-${o.value}`}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

// ── Account ──

function AccountSection() {
  const viewer = useStore((s) => s.viewer);
  const account = useStore((s) => s.account);
  const offline = useStore((s) => s.offline);
  const [name, setName] = useState(viewer.name ?? '');
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<null | 'everywhere' | 'delete'>(null);
  useEffect(() => { setName(viewer.name ?? ''); }, [viewer.name]);
  const changed = name.trim() && name.trim() !== viewer.name;
  return (
    <Section id="account" title="Account" note={offline ? 'You’re offline: account changes need a connection.' : undefined}>
      <form className="settings-inline" onSubmit={async (e) => {
        e.preventDefault(); if (!changed) return;
        setError(''); setSaved('');
        try { await updateName(name.trim()); setSaved('Saved.'); } catch (err) { setError(message(err, 'Couldn’t save your name.')); }
      }}>
        <label className="field"><span>Your name</span>
          <input value={name} onChange={(e) => { setName(e.target.value); setSaved(''); }} maxLength={120} autoComplete="name" data-testid="settings-name" />
        </label>
        <button className="btn" disabled={!changed || offline} data-testid="settings-name-save">Save</button>
      </form>
      {saved && <p className="hint" role="status">{saved}</p>}
      {error && <p className="warn-text" role="alert">{error}</p>}
      <EmailRow email={account?.email ?? ''} owner={!!account?.owner} disabled={offline} />
      <div className="settings-actions">
        <button className="btn" onClick={() => void signOut()} data-testid="settings-sign-out">Sign out</button>
        <button className="btn" onClick={() => setSheet('everywhere')} disabled={offline} data-testid="settings-sign-out-everywhere">Sign out of all devices</button>
        {account?.owner
          ? <p className="hint">Your address is one of the app’s owners, so this account can’t be deleted here.</p>
          : <button className="btn danger" onClick={() => setSheet('delete')} disabled={offline} data-testid="settings-delete">Delete my account</button>}
      </div>
      {sheet === 'everywhere' && <SignOutEverywhere onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <DeleteAccount trainer={viewer.role === 'trainer'} onClose={() => setSheet(null)} />}
    </Section>
  );
}

function EmailRow({ email, owner, disabled }: { email: string; owner: boolean; disabled: boolean }) {
  const [step, setStep] = useState<'show' | 'new' | 'code'>('show');
  const [next, setNext] = useState('');
  const [code, setCode] = useState('');
  const [testCode, setTestCode] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const okEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next.trim());
  if (step === 'show') {
    return (
      <div className="settings-row">
        <span><span className="cd-label">Email</span><strong data-testid="settings-email">{email}</strong>{owner && <small className="muted block-small">An owner address: ask Paul to change it.</small>}</span>
        {!owner && <button className="btn small" onClick={() => { setStep('new'); setDone(''); setError(''); }} disabled={disabled} data-testid="settings-email-change">Change</button>}
        {done && <p className="hint" role="status">{done}</p>}
      </div>
    );
  }
  return (
    <form className="settings-email-form" onSubmit={async (e) => {
      e.preventDefault(); if (busy) return;
      setBusy(true); setError('');
      try {
        if (step === 'new') { if (!okEmail) return; setTestCode((await requestEmailChange(next.trim())).testCode); setStep('code'); }
        else { await confirmEmailChange(code.trim()); setDone(`Done: you now sign in with ${next.trim()}.`); setStep('show'); setNext(''); setCode(''); }
      } catch (err) { setError(message(err, 'That didn’t work.')); } finally { setBusy(false); }
    }}>
      {step === 'new' ? (
        <>
          <label className="field"><span>New email</span>
            <input type="email" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="email" inputMode="email" autoFocus data-testid="settings-new-email" />
          </label>
          <p className="hint">We’ll email a code to the new address. Until you type it in here, you keep signing in with {email}.</p>
        </>
      ) : (
        <>
          <p>We emailed a 6-digit code to <strong>{next.trim()}</strong>. It works for 10 minutes. (No code? That address may not be available.)</p>
          {testCode && <p className="test-code" role="status" data-testid="test-code">Test version: your code is <strong>{testCode}</strong></p>}
          <label className="field"><span>Code</span>
            <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="123456" data-testid="settings-email-code" />
          </label>
        </>
      )}
      {error && <p className="warn-text" role="alert">{error}</p>}
      <div className="settings-actions">
        <button className="btn primary" disabled={busy || (step === 'new' ? !okEmail : !/^\d{6}$/.test(code))} data-testid="settings-email-next">{step === 'new' ? 'Email me a code' : 'Use this email'}</button>
        <button type="button" className="btn ghost" onClick={() => { setStep('show'); setError(''); }}>Cancel</button>
      </div>
    </form>
  );
}

function SignOutEverywhere({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState('');
  return (
    <Sheet open onClose={onClose} title="Sign out of all devices?">
      <p>This signs you out on every phone, tablet and computer, this one too. You can sign back in with your email.</p>
      {error && <p className="warn-text" role="alert">{error}</p>}
      <div className="stack">
        <button className="btn primary" onClick={() => { setError(''); signOutEverywhere().catch((e) => setError(message(e, 'Couldn’t sign out everywhere.'))); }} data-testid="confirm-sign-out-everywhere">Sign out everywhere</button>
        <button className="btn" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}

function DeleteAccount({ trainer, onClose }: { trainer: boolean; onClose: () => void }) {
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  return (
    <Sheet open onClose={onClose} title="Delete your account?">
      <p>{trainer
        ? 'You lose access to the Studio. The workouts, exercises and clients stay as they are.'
        : 'Your account and the workouts Annie sent just to you are removed. To use the app again, Annie would invite you again.'}</p>
      <p className="warn-text">This can’t be undone.</p>
      <Toggle label="Yes, delete my account" checked={sure} onChange={setSure} testId="delete-sure" />
      {error && <p className="warn-text" role="alert">{error}</p>}
      <div className="stack">
        <button className="btn danger" disabled={!sure} onClick={() => { setError(''); deleteAccount().catch((e) => setError(message(e, 'Couldn’t delete your account.'))); }} data-testid="confirm-delete">Delete my account</button>
        <button className="btn" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}

// ── Timer (this device) ──

function TimerSection() {
  const prefs = usePrefs();
  useStore((s) => s.app.timerDefaults); // the Studio's default for this device, if it hasn't chosen
  const osReduced = useReducedMotion() && prefs.motion;
  return (
    <Section id="timer" title="Timer" note="Saved on this device. The countdown and sound can also be changed during a workout.">
      <Choice<CountdownSeconds> label="Countdown" value={deviceCountdown()} onChange={(v) => setPref('countdown', v)} testId="settings-countdown"
        options={[{ value: 3, label: '3 sec' }, { value: 5, label: '5 sec' }, { value: 10, label: '10 sec' }]} />
      <Choice label="Countdown sound" value={deviceCountdownStyle()} onChange={(v) => setPref('countdownStyle', v)} testId="settings-style"
        options={[{ value: 'beeps', label: <>Beeps<small>beep · beep · BEEP</small></> }, { value: 'voice', label: <>Count<small>“3, 2, 1”</small></> }]} />
      <Toggle label="Sound" note="Annie’s voice and the countdown" checked={prefs.sound} onChange={(v) => setPref('sound', v)} testId="settings-sound" />
      <Toggle label="“That’s halfway”" note="Said at the middle of each exercise" checked={prefs.halfway} onChange={(v) => setPref('halfway', v)} testId="settings-halfway" />
      <Toggle label="Moving pictures" note={osReduced ? 'Your phone’s Reduce Motion is on, so pictures stay still anyway.' : 'Off: each move shows one still picture'} checked={prefs.motion} onChange={(v) => setPref('motion', v)} testId="settings-motion" />
      <Toggle label="Keep the screen awake" note="While a workout runs or is paused" checked={prefs.keepAwake} onChange={(v) => setPref('keepAwake', v)} testId="settings-awake" />
    </Section>
  );
}

// ── Display ──

function DisplaySection() {
  const prefs = usePrefs();
  return (
    <Section id="display" title="Display" note="For the whole app on this device. The timer keeps its own colors and size.">
      <Choice<Theme> label="Appearance" value={prefs.theme} onChange={(v) => setPref('theme', v)} testId="settings-theme"
        options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'auto', label: 'Match device settings' }]} />
      <Choice<TextSize> label="Text size" value={prefs.textSize} onChange={(v) => setPref('textSize', v)} testId="settings-text"
        options={[{ value: 'normal', label: 'Normal' }, { value: 'large', label: <span style={{ fontSize: '1.1em' }}>Large</span> }, { value: 'largest', label: <span style={{ fontSize: '1.2em' }}>Largest</span> }]} />
    </Section>
  );
}

// ── Offline ──

const size = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);

function OfflineSection() {
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof offlineSummary>> | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');
  const refresh = () => { void offlineSummary().then(setSummary).catch(() => setSummary({ workouts: [], bytes: 0 })); };
  useEffect(refresh, []);
  const n = summary?.workouts.length ?? 0;
  return (
    <Section id="offline" title="Offline" note="Workouts you open are saved on this device, so they run without Wi-Fi.">
      {!summary ? <p className="muted">Checking…</p> : n ? (
        <>
          <p data-testid="offline-count"><strong>{n} workout{n === 1 ? '' : 's'}</strong> saved · about {size(summary.bytes)}</p>
          <ul className="settings-list">{summary.workouts.map((w) => <li key={w.id}>{w.title} <span className="muted small">· {dayLabel(w.date)}</span></li>)}</ul>
          <button className="btn" onClick={() => setConfirm(true)} data-testid="offline-clear">Clear saved workouts</button>
        </>
      ) : <EmptyState figure="forearm-plank-hold" title="No workouts saved on this device yet." testId="offline-count" />}
      {note && <p className="hint" role="status">{note}</p>}
      {confirm && (
        <Sheet open onClose={() => setConfirm(false)} title="Clear saved workouts?">
          <p>They’re removed from this device, with their voice clips and pictures. You stay signed in, and any workout you open again is saved again.</p>
          <div className="stack">
            <button className="btn primary" onClick={() => { void clearSavedWorkouts().then(() => { setConfirm(false); setNote('Cleared.'); refresh(); }); }} data-testid="offline-clear-confirm">Clear</button>
            <button className="btn" onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        </Sheet>
      )}
    </Section>
  );
}

// ── App ──

const UPDATE_TEXT = {
  busy: 'Finish your workout first.',
  ready: 'A new version is ready: tap Reload at the top.',
  latest: 'You have the latest version.',
  offline: 'You’re offline. Try again with a connection.',
  unavailable: 'Updates arrive by themselves here. Reload the page to get the latest.',
} as const;

function AppSection() {
  const contact = useStore((s) => s.app.contactEmail);
  const trainer = useStore((s) => s.viewer.role === 'trainer');
  const { busy } = usePwa();
  const [update, setUpdate] = useState<keyof typeof UPDATE_TEXT | 'checking' | null>(null);
  const [report, setReport] = useState(false);
  return (
    <Section id="app" title="App">
      <h3 className="settings-sub">Add to Home Screen</h3>
      <InstallSection />
      <div className="settings-row">
        <span><span className="cd-label">Version</span><strong data-testid="app-version">{APP_VERSION}</strong></span>
        <button className="btn small" disabled={busy || update === 'checking'} onClick={() => { setUpdate('checking'); void checkForUpdate().then(setUpdate); }} data-testid="check-update">Check for update</button>
      </div>
      {update && update !== 'checking' && <p className="hint" role="status" data-testid="update-result">{UPDATE_TEXT[update]}</p>}
      <div className="settings-actions">
        <button className="btn" onClick={() => setReport(true)} data-testid="settings-report">Report a problem</button>
        {trainer && <a className="btn" href="#/studio/welcome" data-testid="welcome-tour">Welcome tour</a>}
        {contact && <a className="btn" href={`mailto:${contact}?subject=${encodeURIComponent('Annie Exercises')}`} data-testid="contact-annie"><Icon name="mail" size={18} /> Contact Annie</a>}
      </div>
      {report && <ReportProblem onClose={() => setReport(false)} />}
    </Section>
  );
}
