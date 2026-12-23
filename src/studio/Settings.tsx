import { useEffect, useState } from 'react';
import { Choice, isSection, Section, SettingsList, SettingsSections, Toggle } from '../client/Settings';
import { addTrainer, autoBackups, refreshAdmin, removeTrainer, renameTrainer, startFresh, saveSettings, sendTestEmail, useStore, videoUsage, type AutoBackups as AutoBackupsT, type VideoUsage } from '../store';
import { CLOSING_PLANK_AND_STRETCH } from '../../shared/template-defaults';
import type { AppSettingsPatch, ArtVisibility, Block } from '../../shared/types';
import { fmt } from '../../shared/compile';
import { defaultStretches, defaultWarmup } from '../../shared/templates';
import { RoutineItems } from './RoutineItems';
import { Sheet } from '../ui/Sheet';
import { Icon } from '../ui/icons';

// Studio → Settings: everyone's sections, then Admin (trainers only; the server checks every change:
// server/app.ts → /api/settings, /api/trainers).

/** #/studio/settings[/<section>[/<admin item>]] */
export function StudioSettings({ section, sub }: { section?: string; sub?: string }) {
  const admin = useStore((s) => s.admin);
  const listing = !isSection(section);
  const summary = admin ? `${admin.trainers.length} ${admin.trainers.length === 1 ? 'trainer' : 'trainers'} · email to clients ${admin.settings.emailToClients ? 'on' : 'off'} · class days · defaults · backup` : 'Trainers, email, class days, defaults, backup';
  return (
    <div className="page settings">
      {listing && <header className="page-head"><div><p className="kicker">Your studio</p><h1>Settings</h1></div></header>}
      <SettingsSections base="#/studio/settings" section={section} admin={{ summary, page: <Admin sub={sub} />, ownBack: !!sub }} />
    </div>
  );
}

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const ADMIN_BASE = '#/studio/settings/admin';
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Settings → Admin: a list of its own pages, grouped the same way as Settings. */
function Admin({ sub }: { sub?: string }) {
  const admin = useStore((s) => s.admin);
  const [error, setError] = useState('');
  useEffect(() => { refreshAdmin().catch((e) => setError(message(e, 'Couldn’t load the settings.'))); }, []);
  const save = (patch: AppSettingsPatch) => { setError(''); saveSettings(patch).catch((e) => setError(message(e, 'Couldn’t save.'))); };
  if (!admin) return <Section id="admin" title="Admin">{error ? <p className="warn-text">{error}</p> : <p className="muted">Loading…</p>}</Section>;
  const s = admin.settings;
  const pages: { id: string; title: string; summary: string; page: () => React.ReactNode }[] = [
    { id: 'trainers', title: 'Trainers', summary: admin.trainers.map((t) => t.name || t.email).join(', '), page: () => <Trainers /> },
    { id: 'email', title: 'Email to clients', summary: s.emailToClients ? 'On' : 'Off: invites are copied as links', page: () => <EmailSwitch /> },
    { id: 'pictures', title: 'Pictures', summary: s.artVisibility === 'approved-only' ? 'Clients see approved pictures only' : 'Clients see all except “Needs a change”', page: Pictures },
    { id: 'class', title: 'Class days', summary: s.classSchedule.days.length ? s.classSchedule.days.map((d) => DAY_NAMES[d]).join(', ') : 'No class days set', page: () => <ClassSchedule /> },
    { id: 'upcoming', title: 'Clients and upcoming workouts', summary: s.clientsSeeUpcoming === 'this-week' ? 'This week' : 'Off', page: Upcoming },
    { id: 'routines', title: 'Warm-up & stretches', summary: `Warm-up ${fmt(blockSeconds(s.warmup))}${s.warmupOnFriday ? '' : ', not on Fridays'} · Stretches ${fmt(blockSeconds(s.stretches))}`, page: () => <Routines /> },
    { id: 'defaults', title: 'Workout defaults', summary: `Work ${s.workoutDefaults.work} s · Rest ${s.workoutDefaults.rest} s · ${s.timerDefaults.countdownSeconds} sec countdown`, page: Defaults },
    { id: 'video', title: 'Video storage', summary: 'Your form videos', page: () => <VideoStorage /> },
    { id: 'voice', title: 'Voice check', summary: 'Listen to every name the timer says', page: () => (
      <Section id="admin-voice" title="Voice check" note="Every name the timer says (“Start goblet squat.”, “Or run.”), in Annie’s voice, to listen to before new ones ship.">
        <a className="btn primary" href="#/studio/voice-check" data-testid="open-voice-check">Open Voice check</a>
      </Section>
    ) },
    { id: 'welcome', title: 'Welcome video', summary: 'Annie’s Christmas welcome, to watch again', page: () => (
      <Section id="admin-welcome" title="Welcome video" note="The two-minute video that introduced the app to Annie at Christmas 2026. Only trainers can open it.">
        <a className="btn primary" href="#/welcome" data-testid="open-welcome-video">Watch the video</a>
      </Section>
    ) },
    { id: 'data', title: 'Data and status', summary: 'Download a backup, the app’s status', page: () => <DataAndStatus /> },
  ];
  const open = pages.find((p) => p.id === sub);
  if (open) {
    return (
      <div className="settings-admin" id="admin">
        <a className="back-link settings-back" href={ADMIN_BASE} data-testid="admin-back"><Icon name="back" size={18} /> Admin</a>
        {error && <p className="warn-text" role="alert">{error}</p>}
        {open.page()}
      </div>
    );
  }
  return (
    <div className="settings-admin" id="admin">
      <h2 className="settings-admin-title serif">Admin <span className="muted small">· trainers only</span></h2>
      {error && <p className="warn-text" role="alert">{error}</p>}
      <SettingsList base={ADMIN_BASE} items={pages} testId="admin-list" />
    </div>
  );

  function Pictures() {
    return (
      <Section id="admin-pictures" title="Pictures" note="Which exercise pictures clients see, on their phones and on the class TV. The Studio always shows every picture.">
        <Choice<ArtVisibility> label="Clients see" value={s.artVisibility} onChange={(v) => save({ artVisibility: v })} testId="art-visibility"
          options={[{ value: 'all-except-changes-requested', label: <>All except<small>“Needs a change”</small></> }, { value: 'approved-only', label: <>Approved only<small>“That’s my version”</small></> }]} />
        <p className="hint">Before launch this switches to <strong>Approved only</strong>, once the pictures have been reviewed in Exercises → Pictures.</p>
      </Section>
    );
  }
  function Upcoming() {
    return (
      <Section id="admin-upcoming" title="Clients and upcoming workouts" note="This week (the default): their Today also lists their own class and personal workouts for the rest of the week, never anyone else’s. Off: they see only today’s class (or the next one), their own workouts and their last 2 class workouts.">
        <Choice<'off' | 'this-week'> label="Clients can see upcoming workouts" value={s.clientsSeeUpcoming} onChange={(v) => save({ clientsSeeUpcoming: v })} testId="see-upcoming"
          options={[{ value: 'off', label: 'Off' }, { value: 'this-week', label: 'This week' }]} />
      </Section>
    );
  }
  function Defaults() {
    return (
      <Section id="admin-defaults" title="Workout defaults" note="New blank workouts start with this work and rest. The 4x2, 3x3 and Friday Circuit templates keep their own times.">
        <Choice<number> label="Work" value={s.workoutDefaults.work} onChange={(v) => save({ workoutDefaults: { ...s.workoutDefaults, work: v } })} testId="default-work"
          options={[30, 40, 45, 60].map((v) => ({ value: v, label: `${v} s` }))} />
        <Choice<number> label="Rest" value={s.workoutDefaults.rest} onChange={(v) => save({ workoutDefaults: { ...s.workoutDefaults, rest: v } })} testId="default-rest"
          options={[0, 10, 15, 20, 30].map((v) => ({ value: v, label: `${v} s` }))} />
        <p className="hint">The countdown on phones that haven’t chosen their own (each person can change theirs in Settings → Timer):</p>
        <Choice<3 | 5 | 10> label="Countdown" value={s.timerDefaults.countdownSeconds} onChange={(v) => save({ timerDefaults: { ...s.timerDefaults, countdownSeconds: v } })} testId="default-countdown"
          options={[{ value: 3, label: '3 sec' }, { value: 5, label: '5 sec' }, { value: 10, label: '10 sec' }]} />
        <Choice<'beeps' | 'voice'> label="Countdown sound" value={s.timerDefaults.countdownStyle} onChange={(v) => save({ timerDefaults: { ...s.timerDefaults, countdownStyle: v } })} testId="default-style"
          options={[{ value: 'beeps', label: 'Beeps' }, { value: 'voice', label: 'Count' }]} />
      </Section>
    );
  }
}

function Trainers() {
  const trainers = useStore((s) => s.admin?.trainers ?? []);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [removing, setRemoving] = useState<{ id: string; email: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; email: string; you: boolean } | null>(null);
  const [newName, setNewName] = useState('');
  const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  return (
    <Section id="admin-trainers" title="Trainers" note="Everyone here can open the Studio. Owners always have access and can’t be removed here; Paul looks after that list.">
      <ul className="list-card settings-trainers">
        {trainers.map((t) => (
          <li key={t.id} className="client-row" data-testid="trainer-row">
            <span className="move-text"><strong>{t.name}</strong><span className="muted small">{t.email}</span></span>
            <span className="trainer-actions">
              {t.owner && <span className="status joined">Owner</span>}
              {t.you && <span className="status">You</span>}
              <button className="btn small" onClick={() => { setRenaming({ id: t.id, email: t.email, you: t.you }); setNewName(t.name); setError(''); }} data-testid="trainer-rename">Rename</button>
              {!t.owner && !t.you && <button className="btn small danger" onClick={() => setRemoving(t)} data-testid="trainer-remove">Remove</button>}
            </span>
          </li>
        ))}
      </ul>
      <form className="settings-add-trainer" onSubmit={async (e) => {
        e.preventDefault(); if (!ok || busy) return;
        setBusy(true); setError(''); setNote('');
        try { await addTrainer(email.trim(), name.trim()); setNote(`${email.trim()} can now open the Studio. No email was sent: they sign in with their address and a code.`); setEmail(''); setName(''); } catch (err) { setError(message(err, 'Couldn’t add them.')); } finally { setBusy(false); }
      }}>
        <div className="field-pair">
          <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" data-testid="trainer-email" /></label>
          <label className="field"><span>Name (optional)</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} data-testid="trainer-name" /></label>
        </div>
        <button className="btn" disabled={!ok || busy} data-testid="trainer-add"><Icon name="plus" size={18} /> Add a trainer</button>
      </form>
      {note && <p className="hint" role="status">{note}</p>}
      {error && <p className="warn-text" role="alert">{error}</p>}
      {renaming && (
        <Sheet open onClose={() => setRenaming(null)} title="Rename trainer">
          <form className="form" onSubmit={async (e) => {
            e.preventDefault(); const n = newName.trim(); if (!n || busy) return;
            setBusy(true); setError('');
            try { await renameTrainer(renaming.id, n, renaming.you); setRenaming(null); setNote(`Saved. ${renaming.email} is now ${n}.`); } catch (err) { setError(message(err, 'Couldn’t save the name.')); } finally { setBusy(false); }
          }}>
            <label className="field"><span>Name</span><input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={120} autoFocus data-testid="trainer-rename-name" /></label>
            <p className="hint">For {renaming.email}. Only the name changes: their email and access stay the same, and nothing is sent.</p>
            {error && <p className="warn-text" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setRenaming(null)}>Cancel</button>
              <button className="btn primary" disabled={!newName.trim() || busy} data-testid="trainer-rename-save">Save</button>
            </div>
          </form>
        </Sheet>
      )}
      {removing && (
        <Sheet open onClose={() => setRemoving(null)} title="Remove trainer access?">
          <p><strong>{removing.email}</strong> will no longer open the Studio, and is signed out everywhere. Your workouts stay as they are.</p>
          <div className="stack">
            <button className="btn danger" onClick={() => { const id = removing.id; setRemoving(null); removeTrainer(id).catch((e) => setError(message(e, 'Couldn’t remove them.'))); }} data-testid="trainer-remove-confirm">Remove</button>
            <button className="btn" onClick={() => setRemoving(null)}>Cancel</button>
          </div>
        </Sheet>
      )}
    </Section>
  );
}

function EmailSwitch() {
  const s = useStore((x) => x.admin!.settings);
  const [confirm, setConfirm] = useState(false);
  const [contact, setContact] = useState(s.contactEmail ?? '');
  const [error, setError] = useState('');
  useEffect(() => { setContact(s.contactEmail ?? ''); }, [s.contactEmail]);
  const save = (patch: AppSettingsPatch) => { setError(''); saveSettings(patch).catch((e) => setError(message(e, 'Couldn’t save.'))); };
  const contactOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact.trim());
  return (
    <Section id="admin-email" title="Email to clients">
      <Toggle label="Send email to clients" checked={s.emailToClients} testId="email-to-clients"
        note={s.emailToClients ? 'On: clients get sign-in codes and invite emails.' : 'Off: only trainers get sign-in codes. Invites are made and copied as links, never emailed.'}
        onChange={(on) => (on ? setConfirm(true) : save({ emailToClients: false }))} />
      <p className="hint">Annie decides when this goes on, and Paul turns it on. While it’s off, “Contact Annie” is hidden from clients, and the Studio shows a reminder.</p>
      <form className="settings-inline" onSubmit={(e) => { e.preventDefault(); if (contactOk) save({ contactEmail: contact.trim() }); }}>
        <label className="field"><span>“Contact Annie” goes to</span><input type="email" value={contact} onChange={(e) => setContact(e.target.value)} data-testid="contact-email" /></label>
        <button className="btn" disabled={!contactOk || contact.trim() === s.contactEmail}>Save</button>
      </form>
      {error && <p className="warn-text" role="alert">{error}</p>}
      {confirm && (
        <Sheet open onClose={() => setConfirm(false)} title="Start emailing clients?">
          <p>From now on, clients can get sign-in codes, and new invites are emailed. Annie decides when, and Paul gives the yes and turns it on.</p>
          <div className="stack">
            <button className="btn primary" onClick={() => { setConfirm(false); save({ emailToClients: true }); }} data-testid="email-on-confirm">Turn on</button>
            <button className="btn" onClick={() => setConfirm(false)}>Keep it off</button>
          </div>
        </Sheet>
      )}
    </Section>
  );
}

function VideoStorage() {
  const [u, setU] = useState<VideoUsage | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { videoUsage().then(setU).catch((e) => setError(message(e, 'Couldn’t check.'))); }, []);
  const gb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
  const frac = u ? Math.min(1, u.usedBytes / u.quotaBytes) : 0;
  return (
    <Section id="admin-video" title="Video storage" note="Your own form videos. YouTube links take no space.">
      {error ? <p className="warn-text">{error}</p> : !u ? <p className="muted">Checking…</p> : (
        <>
          <p data-testid="video-usage"><strong>{gb(u.usedBytes)}</strong> of {gb(u.quotaBytes)} used{u.storage ? '' : ' · storage isn’t connected here'}</p>
          <div className={'meter' + (frac >= u.warnAtFraction ? ' warn' : '')} aria-hidden="true"><span style={{ width: `${frac * 100}%` }} /></div>
        </>
      )}
    </Section>
  );
}

function DataAndStatus() {
  const status = useStore((s) => s.admin!.status);
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  return (
    <Section id="admin-data" title="Data and status">
      <a className="btn" href="/api/export" download data-testid="settings-backup"><Icon name="down" size={18} /> Download a backup</a>
      <AutoBackups />
      <dl className="facts settings-status" data-testid="app-status">
        <dt>Version</dt><dd>{status.version}</dd>
        <dt>Data</dt><dd>{status.store === 'upstash' ? 'Saved online' : status.store === 'memory' ? 'Test data (starts over when restarted)' : status.store}</dd>
        <dt>Email</dt><dd>{status.emailConfigured ? 'Set up' : 'Not set up here'}</dd>
        <dt>Address</dt><dd>{status.appUrl}</dd>
      </dl>
      <button className="btn" disabled={!status.emailConfigured} onClick={() => { setError(''); setSent(''); sendTestEmail().then((r) => setSent(`Sent to ${r.to}. Check your inbox (and spam).`)).catch((e) => setError(message(e, 'Couldn’t send.'))); }} data-testid="test-email">
        <Icon name="mail" size={18} /> Send a test email to me
      </button>
      {sent && <p className="hint" role="status">{sent}</p>}
      {error && <p className="warn-text" role="alert">{error}</p>}
      <StartFresh />
    </Section>
  );
}

/** "Tue, Dec 15" from a backup's file name (annie-workouts-2026-12-15.json). */
const backupDay = (name: string) => {
  const d = /(\d{4}-\d{2}-\d{2})/.exec(name)?.[1];
  return d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : name;
};

/**
 * Automatic nightly backups (Luke, Dec 15 2026): the app saves a copy of everything every night and keeps
 * the last 30 (server/backups.ts). Shown here so nobody has to remember to make one; any of them downloads.
 */
function AutoBackups() {
  const [b, setB] = useState<AutoBackupsT | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { autoBackups().then(setB).catch((e) => setError(message(e, 'Couldn’t check the backups.'))); }, []);
  const kb = (n: number) => `${Math.max(1, Math.round(n / 1000))} KB`;
  return (
    <div className="auto-backups" data-testid="auto-backups">
      <h3 className="card-title">Automatic backups</h3>
      {error ? <p className="warn-text">{error}</p> : !b ? <p className="muted">Checking…</p> : !b.enabled ? (
        <p className="hint">Not set up here yet.</p>
      ) : (
        <>
          <p className="hint">Every night the app saves a copy of everything and keeps the last 30. You don’t need to do anything.</p>
          <p data-testid="auto-backups-last">
            {b.last
              ? <>Last saved: <strong>{backupDay(b.last.name)}</strong>, {new Date(b.last.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</>
              : 'The first one is saved tonight.'}
          </p>
          {b.files.length > 0 && (
            <details className="auto-backups-list">
              <summary>{b.files.length === 1 ? 'See the saved backup' : `See all ${b.files.length} saved backups`}</summary>
              <ul>
                {b.files.map((f) => (
                  <li key={f.name}>
                    <a href={`/api/backups/${f.name}`} download data-testid="auto-backup-link"><Icon name="down" size={16} /> {backupDay(f.name)}</a>
                    <span className="muted auto-backup-size">{kb(f.sizeBytes)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

/**
 * One-time, before the reveal (Luke, Dec 11 2026): clear the test workouts so Annie starts with an
 * empty schedule. Backup first, then type START FRESH. Taken out after the reveal (HANDOFF, launch week).
 */
function StartFresh() {
  const [backedUp, setBackedUp] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const ready = backedUp && typed.trim().toUpperCase() === 'START FRESH' && !busy;
  return (
    <div className="start-fresh" data-testid="start-fresh">
      <h3 className="card-title">Start fresh (before the reveal)</h3>
      <p className="hint">Clears every workout you’ve sent or scheduled, every draft and every saved template, so Annie starts with an empty schedule. Her 5 past cards stay in Past workouts. Clients, exercises, pictures, videos, classes and settings all stay. This can’t be undone, except from a backup.</p>
      <ol className="hint start-fresh-steps">
        <li><a href="/api/export" download onClick={() => setBackedUp(true)} data-testid="start-fresh-backup">Download a backup</a> and keep the file.</li>
        <li><label className="field"><span>Type START FRESH</span><input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={!backedUp} data-testid="start-fresh-type" /></label></li>
      </ol>
      <button className="btn danger" disabled={!ready} data-testid="start-fresh-go" onClick={async () => {
        setBusy(true); setError('');
        try {
          const r = await startFresh();
          setDone(`Done: ${r.workouts} sent ${r.workouts === 1 ? 'workout' : 'workouts'}, ${r.drafts} ${r.drafts === 1 ? 'draft' : 'drafts'} and ${r.templates} ${r.templates === 1 ? 'template' : 'templates'} cleared. Reloading…`);
          setTimeout(() => location.reload(), 1500);
        } catch (e) { setError(message(e, 'Couldn’t clear them.')); setBusy(false); }
      }}>{busy ? 'Clearing…' : 'Start fresh'}</button>
      {done && <p className="hint" role="status">{done}</p>}
      {error && <p className="warn-text" role="alert">{error}</p>}
    </div>
  );
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The days the classes meet: Schedule flags class days with no class workout yet. */
function ClassSchedule() {
  const cs = useStore((x) => x.admin!.settings.classSchedule);
  const classesSet = useStore((x) => !!x.admin!.settings.classes);
  const [error, setError] = useState('');
  const save = (patch: Partial<typeof cs>) => { setError(''); saveSettings({ classSchedule: { ...cs, ...patch } }).catch((e) => setError(message(e, 'Couldn’t save.'))); };
  const toggle = (d: number) => save({ days: cs.days.includes(d) ? cs.days.filter((x) => x !== d) : [...cs.days, d].sort() });
  return (
    <Section id="admin-class" title="Class days" note={<>The days your classes meet. Schedule then flags a class day that has no class workout yet. Nothing is assumed until you pick days. Name your classes and choose who’s in each on <a href="#/studio/clients">Clients</a>.</>}>
      <div className="filter-row wrap day-chips" role="group" aria-label="Class days">
        {DAYS.map((d, i) => (
          <button key={d} type="button" className={'chip-btn' + (cs.days.includes(i) ? ' on' : '')} aria-pressed={cs.days.includes(i)} onClick={() => toggle(i)} data-testid={`class-day-${i}`}>{d}</button>
        ))}
      </div>
      {/* One class (not set up yet): its time here. With classes, each has its own time below. */}
      {!classesSet && <div className="settings-inline">
        <label className="field"><span>Time (optional)</span>
          <input type="time" value={cs.time ?? ''} onChange={(e) => save({ time: e.target.value || null })} data-testid="class-time" />
        </label>
        {cs.time && <button className="btn" onClick={() => save({ time: null })}>Clear</button>}
      </div>}
      {error && <p className="warn-text" role="alert">{error}</p>}
    </Section>
  );
}


const blockSeconds = (b: Block) => b.items.reduce((t, i) => t + i.seconds, 0);

/**
 * Settings → Admin → Warm-up & stretches: what every new workout starts with (Paul, Dec 8 2026).
 * Workouts already built keep their own; each one can still be changed in the builder.
 */
function Routines() {
  const admin = useStore((s) => s.admin);
  if (!admin) return null;
  const s = admin.settings;
  return (
    <>
      <RoutineEditor id="admin-warmup" title="Warm-up" testId="warmup"
        note="Plays right after “Starting in 10 seconds” in every new workout. Workouts you’ve already built keep theirs."
        saved={s.warmup} addSeconds={20} original={defaultWarmup} onSave={(b) => saveSettings({ warmup: b })}>
        <Toggle label="Friday Circuits too" note="Off: Friday Circuits start straight at the first station." checked={s.warmupOnFriday}
          onChange={(v) => { void saveSettings({ warmupOnFriday: v }); }} testId="warmup-friday" />
      </RoutineEditor>
      <RoutineEditor id="admin-stretches" title="Stretches" testId="stretches"
        note={`The stretches at the end of every new workout, Friday Circuits included. The 4x2 and 3x3 start them with the ${fmt(CLOSING_PLANK_AND_STRETCH.plank.seconds)} plank.`}
        saved={s.stretches} addSeconds={30} original={defaultStretches} onSave={(b) => saveSettings({ stretches: b })} />
    </>
  );
}

function RoutineEditor({ id, title, note, testId, saved, addSeconds, original, onSave, children }: {
  id: string; title: string; note: string; testId: string; saved: Block; addSeconds: number;
  original: () => Block; onSave: (b: Block) => Promise<unknown>; children?: React.ReactNode;
}) {
  const bank = useStore((st) => st.bank);
  const [draft, setDraft] = useState<Block>(() => structuredClone(saved));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const save = () => { setState('saving'); onSave(draft).then(() => setState('saved'), () => setState('error')); };
  return (
    <Section id={id} title={`${title} · ${fmt(blockSeconds(draft))}`} note={note}>
      {children}
      <RoutineItems block={draft} bank={bank} addMoves addSeconds={addSeconds}
        setItems={(fn) => { setState('idle'); setDraft((d) => { const next = structuredClone(d); fn(next); return next; }); }} />
      <div className="settings-actions">
        <button className="btn primary" disabled={!changed || state === 'saving' || !draft.items.length} onClick={save} data-testid={`${testId}-save`}>
          {state === 'saving' ? 'Saving…' : 'Save for new workouts'}
        </button>
        {changed && <button className="btn ghost" onClick={() => setDraft(structuredClone(saved))} data-testid={`${testId}-discard`}>Discard changes</button>}
        <button className="link tap" onClick={() => { const o = original(); setState('idle'); setDraft({ ...o, id: draft.id }); }} data-testid={`${testId}-original`}>Back to the original</button>
      </div>
      {state === 'saved' && !changed && <p className="hint" role="status">Saved. New workouts start with this.</p>}
      {state === 'error' && <p className="warn-text" role="alert">Couldn’t save. Try again.</p>}
    </Section>
  );
}
