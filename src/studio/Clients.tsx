import { useState } from 'react';
import { dayLabel, inviteClient, localDate, reinvite, useStore, type Invited } from '../store';
import { Icon } from '../ui/icons';

export function ClientsPage() {
  const clients = useStore((s) => s.clients);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<Invited | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const label = { joined: 'Joined', invited: 'Invited', expired: 'Invite expired' } as const;
  return (
    <div className="page">
      <header className="page-head"><div><p className="kicker">Annie’s Studio</p><h1>Clients</h1></div></header>
      <p className="hint">Everyone joins the main class by default. Class workouts reach everyone here; “One person” workouts reach only that person.</p>
      <form className="card invite" onSubmit={async (e) => {
        e.preventDefault(); if (!ok || busy) return;
        setBusy(true); setError(''); setSent(null); setCopied(false);
        try { setSent(await inviteClient(name.trim(), email.trim())); setName(''); setEmail(''); } catch (err) { setError(err instanceof Error ? err.message : 'Couldn’t add the invite.'); } finally { setBusy(false); }
      }}>
        <h2 className="card-title">Invite someone</h2>
        <div className="field-pair">
          <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" /></label>
          <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></label>
        </div>
        <button className="btn primary" disabled={!ok || busy}><Icon name="mail" size={18} /> Add invite</button>
        {error && <p className="warn-text" role="alert">{error}</p>}
        {sent && <InviteNote invited={sent} copied={copied} onCopy={() => setCopied(true)} />}
      </form>
      <ul className="list-card">
        {clients.map((c) => (
          <li key={c.id} className="client-row">
            <span className="avatar" aria-hidden="true">{c.name.split(' ').map((p) => p[0]).join('')}</span>
            <span className="move-text"><strong>{c.name}</strong><span className="muted small">{c.email} · Main class</span></span>
            <span className={'status ' + c.status}>{label[c.status]}{c.inviteExpires && c.status === 'invited' ? ` · until ${dayLabel(localDate(new Date(c.inviteExpires)))}` : ''}</span>
            {c.status !== 'joined' && <button className="btn small" onClick={() => { setCopied(false); reinvite(c.id).then(setSent).catch((e) => setError(e instanceof Error ? e.message : 'Couldn’t re-invite.')); }} data-testid="reinvite">{c.status === 'expired' ? 'Re-invite' : 'New link'}</button>}
          </li>
        ))}
      </ul>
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
