import { useState } from 'react';
import { Section } from '../client/Settings';
import { localDate, saveSettings, useStore } from '../store';
import { uid } from '../../shared/templates';
import type { ClassGroup } from '../../shared/types';
import { Icon } from '../ui/icons';

const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/**
 * Clients → Classes (Dec 9 2026: a 6 am and a 7 am class). Each class has a name, a time and
 * its people; a person can be in several. Someone in no class sees only workouts sent just to them.
 * Until it's saved once, there's one class with everyone in it (as before).
 */
export function ClassesCard() {
  const loaded = useStore((x) => !!x.admin);
  const pubs = useStore((x) => x.publications);
  const saved = useStore((x) => x.admin?.settings.classes);
  const oneTime = useStore((x) => x.admin?.settings.classSchedule.time ?? null);
  const clients = useStore((x) => x.clients).filter((c) => c.status !== 'expired');
  // Until Annie edits, this follows what's saved (an invite can add someone to a class meanwhile), so
  // saving never undoes a change made elsewhere. Her edits are kept until she saves or discards them.
  const [firstId] = useState(() => uid('cls'));
  const fresh = (): ClassGroup[] => structuredClone(saved) ?? [{ id: firstId, name: 'Class', time: oneTime, memberIds: clients.filter((c) => !c.trainer).map((c) => c.id) }];
  const [edits, setEdits] = useState<ClassGroup[] | null>(null);
  const draft = edits ?? fresh();
  const setDraft = (f: (d: ClassGroup[]) => ClassGroup[]) => setEdits((e) => f(e ?? fresh()));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');
  const changed = !saved || (edits !== null && JSON.stringify(edits) !== JSON.stringify(saved));
  const edit = (i: number, patch: Partial<ClassGroup>) => { setState('idle'); setDraft((d) => d.map((k, j) => (j === i ? { ...k, ...patch } : k))); };
  const toggle = (i: number, id: string) => edit(i, { memberIds: draft[i]!.memberIds.includes(id) ? draft[i]!.memberIds.filter((x) => x !== id) : [...draft[i]!.memberIds, id] });
  const nameless = draft.some((k) => !k.name.trim());
  const save = () => {
    setState('saving'); setError('');
    saveSettings({ classes: draft.map((k) => ({ ...k, name: k.name.trim() })) }).then(() => { setEdits(null); setState('saved'); }, (e) => { setState('error'); setError(message(e, 'Couldn’t save.')); });
  };
  if (!loaded) return null;
  // Trainers see every workout anyway, so only clients are flagged as in no class.
  const noClass = clients.filter((c) => !c.trainer && !draft.some((k) => k.memberIds.includes(c.id)));
  // Removing a class: upcoming workouts sent only to removed classes would reach nobody. Say so before Save.
  const kept = new Set(draft.map((k) => k.id));
  const orphaned = saved ? pubs.filter((p) => p.status === 'live' && p.date >= localDate() && p.audience.type === 'class' && p.audience.classIds && p.audience.classIds.every((id) => !kept.has(id))) : [];
  return (
    <Section id="classes" title="Classes" note="Name each class and tick who’s in it. Someone can be in more than one. Class workouts show only to the people in the classes you send them to; someone in no class sees only what you send just to them.">
      {!saved && <p className="hint" data-testid="classes-not-set">Right now there’s one class and everyone is in it. Add your classes below, then Save.</p>}
      <ul className="class-list">
        {draft.map((k, i) => (
          <li key={k.id} className="class-card" data-testid="class-card">
            <div className="settings-inline">
              <label className="field grow"><span>Name</span><input value={k.name} onChange={(e) => edit(i, { name: e.target.value })} placeholder="e.g. 6 am class" maxLength={40} data-testid="class-name" /></label>
              <label className="field"><span>Time</span><input type="time" value={k.time ?? ''} onChange={(e) => edit(i, { time: e.target.value || null })} data-testid="class-time-each" /></label>
            </div>
            <fieldset className="class-members">
              <legend>{k.memberIds.length === 1 ? '1 person' : `${k.memberIds.length} people`}</legend>
              {clients.every((c) => c.trainer) && <p className="muted small">No clients yet. Add them under Clients.</p>}
              {clients.map((c) => (
                <label key={c.id} className="check">
                  <input type="checkbox" checked={k.memberIds.includes(c.id)} onChange={() => toggle(i, c.id)} data-testid="class-member" />
                  <span>{c.name}{c.trainer ? ' (trainer)' : c.status === 'invited' ? ' (invited)' : ''}</span>
                </label>
              ))}
            </fieldset>
            {draft.length > 1 && <button className="link tap danger" onClick={() => { setState('idle'); setDraft((d) => d.filter((_, j) => j !== i)); }} data-testid="class-remove">Remove {k.name.trim() || 'this class'}</button>}
          </li>
        ))}
      </ul>
      <button className="btn ghost" onClick={() => { setState('idle'); setDraft((d) => [...d, { id: uid('cls'), name: '', time: null, memberIds: [] }]); }} data-testid="class-add"><Icon name="plus" size={16} /> Add a class</button>
      {noClass.length > 0 && <p className="hint" data-testid="class-none">In no class (they see only what you send just to them): {noClass.map((c) => c.name).join(', ')}.</p>}
      <div className="settings-actions">
        <button className="btn primary" disabled={!changed || nameless || state === 'saving'} onClick={save} data-testid="classes-save">{state === 'saving' ? 'Saving…' : 'Save classes'}</button>
        {saved && changed && <button className="btn ghost" onClick={() => { setState('idle'); setEdits(null); }}>Discard changes</button>}
      </div>
      {nameless && <p className="warn-text small">Give each class a name.</p>}
      {orphaned.length > 0 && <p className="warn-text small" role="alert" data-testid="class-orphaned">Saving takes {orphaned.length === 1 ? 'this upcoming workout' : `these ${orphaned.length} upcoming workouts`} off everyone’s Today, because {orphaned.length === 1 ? 'it was' : 'they were'} sent only to a class you’re removing: {orphaned.map((p) => `“${p.snapshot.title}”`).join(', ')}. Send {orphaned.length === 1 ? 'it' : 'them'} to another class from Schedule first if you want to keep {orphaned.length === 1 ? 'it' : 'them'}.</p>}
      {state === 'saved' && !changed && <p className="hint" role="status">Saved.</p>}
      {error && <p className="warn-text" role="alert">{error}</p>}
    </Section>
  );
}
