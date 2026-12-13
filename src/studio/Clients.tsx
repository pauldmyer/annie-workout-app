import { useState } from 'react';
import { dayLabel, inviteClient, localDate, reinvite, saveSettings, useStore, type Invited } from '../store';
import { Icon } from '../ui/icons';
import { EmptyState } from '../ui/EmptyState';
import { ClassesCard } from './ClassesCard';
import { ClientSheet } from './ClientSheet';

export function ClientsPage() {
  const clients = useStore((s) => s.clients);
  // "Class workouts: Only their own class" (Clients → Classes): then each person has classes. Everyone (the default): no one does.
  const classes = useStore((s) => (s.admin?.settings.classWorkouts === 'their-classes' ? s.admin.settings.classes : undefined));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<Invited | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // With classes set up, a new person goes straight into the ones ticked here (Clients → Classes otherwise).
  const [inClasses, setInClasses] = useState<string[]>([]);
  // Every class, whichever way class workouts reach people: a row shows the ones a person is in (Luke, Dec 13 2026).
  const allClasses = useStore((s) => s.admin?.settings.classes ?? []);
  const [open, setOpen] = useState<string | null>(null);
  const openClient = clients.find((c) => c.id === open);
  const ok = name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const label = { joined: 'Joined', invited: 'Invited', expired: 'Invite expired' } as const;
  return (
    <div className="page">
      <header className="page-head"><div><p className="kicker">Your studio</p><h1>Clients</h1></div></header>
      <p className="hint">{classes ? 'Class workouts reach the people in the classes you send them to; a “One person” workout reaches only that person.' : 'Every client sees every class workout; a “One person” workout reaches only that person.'}</p>
      <button type="button" className="btn ghost small" onClick={() => document.querySelector('[data-testid="settings-classes"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} data-testid="jump-classes"><Icon name="users" size={16} /> {classes ? `Your classes (${classes.length})` : 'Set up your classes'}</button>
      <form className="card invite" onSubmit={async (e) => {
        e.preventDefault(); if (!ok || busy) return;
        setBusy(true); setError(''); setSent(null); setCopied(false);
        try {
          const c = await inviteClient(name.trim(), email.trim());
          const picked = (classes ?? []).filter((k) => inClasses.includes(k.id));
          if (classes && picked.length) await saveSettings({ classes: classes.map((k) => (inClasses.includes(k.id) && !k.memberIds.includes(c.id) ? { ...k, memberIds: [...k.memberIds, c.id] } : k)) });
          setSent(c); setName(''); setEmail(''); setInClasses([]);
        } catch (err) { setError(err instanceof Error ? err.message : 'Couldn’t add the invite.'); } finally { setBusy(false); }
      }}>
        <h2 className="card-title">Invite someone</h2>
        <div className="field-pair">
          <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" /></label>
          <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></label>
        </div>
        {classes && classes.length > 0 && (
          <div className="field" role="group" aria-labelledby="invite-classes">
            <span id="invite-classes">Their class{classes.length > 1 ? 'es' : ''}</span>
            <div className="filter-row wrap">
              {classes.map((k) => {
                const on = inClasses.includes(k.id);
                return <button key={k.id} type="button" className={'chip-btn' + (on ? ' on' : '')} aria-pressed={on} data-testid="invite-class"
                  onClick={() => setInClasses((l) => (on ? l.filter((x) => x !== k.id) : [...l, k.id]))}>{k.name}</button>;
              })}
            </div>
            {!inClasses.length && <p className="hint">In no class, they see only what you send just to them.</p>}
          </div>
        )}
        <button className="btn primary" disabled={!ok || busy}><Icon name="mail" size={18} /> Add invite</button>
        {error && <p className="warn-text" role="alert">{error}</p>}
        {sent && <InviteNote invited={sent} copied={copied} onCopy={() => setCopied(true)} />}
      </form>
      {clients.every((c) => c.trainer) && (
        <EmptyState figure="jumping-jacks" title="No clients yet." testId="clients-empty">
          <p>Invite someone above: they get a link to join, and see your class workouts on Today.</p>
        </EmptyState>
      )}
      <ul className="list-card">
        {clients.map((c) => (
          <li key={c.id} className="client-row person-row" data-testid="client-row">
            {/* Tap a person: edit, put in classes, or remove (ClientSheet). */}
            <button type="button" className="person-open" onClick={() => setOpen(c.id)} aria-label={`${c.name}: edit, classes, remove`} data-testid="client-open">
              <span className="avatar" aria-hidden="true">{c.name.split(' ').map((p) => p[0]).join('')}</span>
              <span className="person-text">
                <strong className="person-name" data-testid="client-name">{c.name}</strong>
                <span className="person-email muted">{c.email}</span>
                {(() => {
                  const theirs = allClasses.filter((k) => k.memberIds.includes(c.id)).map((k) => k.name).join(' · ');
                  return theirs || classes ? <span className="person-classes muted small" data-testid="client-classes">{theirs || 'In no class'}</span> : null;
                })()}
              </span>
              <Icon name="chevron" size={18} className="person-chevron" />
            </button>
            <span className="person-status"><span className={'status ' + (c.trainer ? 'joined' : c.status)} data-testid="client-status">{c.trainer ? 'Trainer' : label[c.status]}{!c.trainer && c.inviteExpires && c.status === 'invited' ? ` · until ${dayLabel(localDate(new Date(c.inviteExpires)))}` : ''}</span></span>
            {c.status !== 'joined' && <button className="btn small person-action" onClick={() => { setCopied(false); reinvite(c.id).then(setSent).catch((e) => setError(e instanceof Error ? e.message : 'Couldn’t re-invite.')); }} data-testid="reinvite">{c.status === 'expired' ? 'Re-invite' : 'New link'}</button>}
          </li>
        ))}
      </ul>
      <ClassesCard />
      {openClient && <ClientSheet key={openClient.id} client={openClient} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** After inviting: emailed, or (email to clients off) the link to copy and send yourself. */
function InviteNote({ invited, copied, onCopy }: { invited: Invited; copied: boolean; onCopy: () => void }) {
  return (
    <div className="hint invite-note" role="status" data-testid="invite-note">
      {invited.emailed
        ? <p>{import.meta.env.DEV ? `Development: the invite email to ${invited.email} was printed in the terminal, not sent.` : `Invite sent to ${invited.email}.`} The link works once, only for that email, for 7 days.</p>
        : <p><strong>Not emailed</strong> (email to clients is off). Copy the link and send it to {invited.email} yourself. It works once, only for that email, for 7 days.</p>}
      <div className="invite-link">
        <input readOnly value={invited.inviteUrl} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} data-testid="invite-url" />
        <button type="button" className="btn small" onClick={() => { void navigator.clipboard?.writeText(invited.inviteUrl).then(onCopy).catch(() => {}); }} data-testid="invite-copy"><Icon name="copy" size={16} /> {copied ? 'Copied' : 'Copy link'}</button>
      </div>
    </div>
  );
}
