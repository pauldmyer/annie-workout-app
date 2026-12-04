import { useState } from 'react';
import { dayLabel, inviteClient, reinvite, useStore } from '../store';
import { Icon } from '../ui/icons';

export function ClientsPage() {
  const clients = useStore((s) => s.clients);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState('');
  const ok = name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const label = { joined: 'Joined', invited: 'Invited', expired: 'Invite expired' } as const;
  return (
    <div className="page">
      <header className="page-head"><div><p className="kicker">Annie’s Studio</p><h1>Clients</h1></div></header>
      <p className="hint">Everyone joins the main class by default. Class workouts reach everyone here; “One person” workouts reach only that person.</p>
      <form className="card invite" onSubmit={(e) => { e.preventDefault(); if (!ok) return; inviteClient(name.trim(), email.trim()); setSent(email.trim()); setName(''); setEmail(''); }}>
        <h2 className="card-title">Invite someone</h2>
        <div className="field-pair">
          <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" /></label>
          <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></label>
        </div>
        <button className="btn primary" disabled={!ok}><Icon name="mail" size={18} /> Add invite</button>
        {sent && <p className="hint" role="status">Prototype: no email was sent to {sent}. In the real app they get a one-use link tied to this email that expires in 7 days.</p>}
      </form>
      <ul className="list-card">
        {clients.map((c) => (
          <li key={c.id} className="client-row">
            <span className="avatar" aria-hidden="true">{c.name.split(' ').map((p) => p[0]).join('')}</span>
            <span className="move-text"><strong>{c.name}</strong><span className="muted small">{c.email} · Main class</span></span>
            <span className={'status ' + c.status}>{label[c.status]}{c.inviteExpires && c.status === 'invited' ? ` · until ${dayLabel(c.inviteExpires)}` : ''}</span>
            {c.status === 'expired' && <button className="btn small" onClick={() => reinvite(c.id)}>Re-invite</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
