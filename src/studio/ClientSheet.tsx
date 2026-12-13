import { useState } from 'react';
import type { Client } from '../../shared/types';
import { removeClient, saveSettings, updateClient, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Confirm, Sheet } from '../ui/Sheet';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * One person on the Clients page (Luke, Dec 13 2026): any trainer edits a client's name and email,
 * puts them in classes with one tap, or removes them. A trainer can be put in classes here too;
 * renaming or removing a trainer stays in Settings → Admin → Trainers.
 */
export function ClientSheet({ client, onClose }: { client: Client; onClose: () => void }) {
  const classes = useStore((s) => s.admin?.settings.classes ?? []);
  const everyone = useStore((s) => s.admin?.settings.classWorkouts !== 'their-classes');
  const [name, setName] = useState(client.name);
  const [email, setEmail] = useState(client.email);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState(false);
  const changed = name.trim() !== client.name || email.trim().toLowerCase() !== client.email;
  const ok = name.trim() && EMAIL.test(email.trim());
  const emailChanged = email.trim().toLowerCase() !== client.email;

  const toggle = (id: string) => {
    setError('');
    saveSettings({ classes: classes.map((k) => (k.id !== id ? k : k.memberIds.includes(client.id) ? { ...k, memberIds: k.memberIds.filter((m) => m !== client.id) } : { ...k, memberIds: [...k.memberIds, client.id] })) })
      .catch((e) => setError(e instanceof Error ? e.message : 'Couldn’t change their class.'));
  };

  return (
    <>
      <Sheet open onClose={onClose} title={client.name}>
        {client.trainer ? (
          <p className="hint" data-testid="client-is-trainer">A trainer. Rename or remove trainers in Settings → Admin → Trainers.</p>
        ) : (
          <form className="stack" onSubmit={async (e) => {
            e.preventDefault(); if (!ok || !changed || busy) return;
            setBusy(true); setError(''); setSaved(false);
            try {
              await updateClient(client.id, { ...(name.trim() !== client.name ? { name: name.trim() } : {}), ...(emailChanged ? { email: email.trim() } : {}) });
              setSaved(true);
            } catch (err) { setError(err instanceof Error ? err.message : 'Couldn’t save.'); } finally { setBusy(false); }
          }}>
            <label className="field"><span>Name</span><input value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} maxLength={120} data-testid="client-edit-name" /></label>
            <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setSaved(false); }} data-testid="client-edit-email" /></label>
            {emailChanged && <p className="hint" data-testid="client-email-note">{client.status === 'joined'
              ? 'They’ll sign in with the new address next time. Nothing is sent.'
              : 'Their invite link stops working (it was for the old address). Tap Re-invite afterwards for a new one.'}</p>}
            <button className="btn primary" disabled={!ok || !changed || busy} data-testid="client-save">{saved && !changed ? <><Icon name="check" size={18} /> Saved</> : 'Save'}</button>
          </form>
        )}

        <div className="field" role="group" aria-labelledby="client-classes-label">
          <span id="client-classes-label">Classes</span>
          {classes.length ? (
            <div className="filter-row wrap">
              {classes.map((k) => {
                const on = k.memberIds.includes(client.id);
                return <button key={k.id} type="button" className={'chip-btn' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggle(k.id)} data-testid="client-class">{on && <Icon name="check" size={14} />} {k.name}</button>;
              })}
            </div>
          ) : <p className="hint">No classes yet. Set them up under Classes on the Clients page.</p>}
          {classes.length > 0 && <p className="hint">{everyone ? 'Everyone sees every class workout; this shows which class they come to.' : 'They see the workouts sent to the classes they’re in.'}</p>}
        </div>

        {error && <p className="warn-text" role="alert">{error}</p>}

        {!client.trainer && (
          <button type="button" className="btn ghost danger" onClick={() => setRemoving(true)} data-testid="client-remove"><Icon name="trash" size={18} /> Remove client</button>
        )}
      </Sheet>
      <Confirm open={removing} title={`Are you sure you want to remove ${client.name}?`} yes="Yes, remove" danger testId="client-remove-confirm"
        body="They’re signed out and can’t sign in again, their invite link stops working, and they come out of every class. Workouts you already sent just to them stay in your schedule. To add them back, invite them again."
        onNo={() => setRemoving(false)}
        onYes={() => {
          setRemoving(false);
          removeClient(client.id).then(onClose).catch((e) => setError(e instanceof Error ? e.message : 'Couldn’t remove them.'));
        }} />
    </>
  );
}
