import { useState } from 'react';
import { addDays } from '../../shared/dates';
import { PUBLISH_DEFAULTS } from '../../shared/template-defaults';
import type { Audience } from '../../shared/types';
import { dayLabel, localDate, takePublishDay, useStore } from '../store';
import { Icon } from '../ui/icons';

// "Who gets it" and "Which day", shared by Preview & publish and Past workouts → Publish again.
// No day is chosen until the trainer picks one (Today, Tomorrow or a date); from Schedule, its day is filled in.

export interface Choice { audType: 'class' | 'person'; person: string; date: string; note: string }

/** `date`: a day to start with (Schedule → "+ Schedule" or "Copy to that day"); else the one "+ Schedule" left; else none (pick a day). */
export function usePublishChoice(date?: string | null) {
  const ahead = PUBLISH_DEFAULTS.daysAhead;
  return useState<Choice>(() => ({ audType: 'class', person: '', date: (date && date >= localDate() ? date : null) ?? takePublishDay() ?? (ahead === null ? '' : addDays(localDate(), ahead)), note: '' }));
}
/** "Send to class", "Send to Maya" (first name), "Send to…" before someone's picked. */
export const sendLabel = (audType: Choice['audType'], personName?: string) => (audType === 'class' ? 'Send to class' : `Send to ${personName?.split(' ')[0] ?? '…'}`);
/** "Tue, Dec 8": the day on the send button. */
export const shortDay = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
/** Ready to send: someone to send it to, and a day. */
export const readyToSend = (c: Choice) => !!audienceOf(c) && !!c.date;
export const audienceOf = (c: Choice): Audience | null => (c.audType === 'class' ? { type: 'class' } : c.person ? { type: 'person', clientId: c.person } : null);

export function PublishChoice({ c, set, title, workoutId }: { c: Choice; set: (c: Choice) => void; title: string; workoutId?: string }) {
  const clients = useStore((s) => s.clients);
  const pubs = useStore((s) => s.publications);
  const today = localDate();
  const tomorrow = addDays(today, 1);
  const joined = clients.filter((x) => x.status !== 'expired');
  const personName = clients.find((x) => x.id === c.person)?.name;
  const who = c.audType === 'class' ? 'Whole class' : personName ?? 'one person';
  const sameDay = pubs.find((p) => p.status === 'live' && p.audience.type === 'class' && p.date === c.date && p.workoutId !== workoutId);
  const up = (patch: Partial<Choice>) => set({ ...c, ...patch });
  return (
    <>
      <h2 className="card-title">Who gets it</h2>
      <div className="seg two" role="radiogroup" aria-label="Audience">
        <button role="radio" aria-checked={c.audType === 'class'} className={c.audType === 'class' ? 'on' : ''} onClick={() => up({ audType: 'class' })}><Icon name="users" size={18} /><span>Whole class</span><small>{joined.length} people</small></button>
        <button role="radio" aria-checked={c.audType === 'person'} className={c.audType === 'person' ? 'on' : ''} onClick={() => up({ audType: 'person' })}><Icon name="user" size={18} /><span>One person</span><small>Private</small></button>
      </div>
      {c.audType === 'person' && (
        <label className="field"><span>Person</span>
          <select value={c.person} onChange={(e) => up({ person: e.target.value })} data-testid="person-select">
            <option value="">Choose…</option>
            {joined.map((x) => <option key={x.id} value={x.id}>{x.name}{x.status === 'invited' ? ' (invited)' : ''}</option>)}
          </select>
        </label>
      )}
      {c.audType === 'person' && <p className="hint">Shows only to them, under “Just for you”. It doesn’t replace the class workout.</p>}

      <h2 className="card-title">Which day</h2>
      <div className="filter-row wrap" role="group" aria-label="Which day">
        <button className={'chip-btn' + (c.date === today ? ' on' : '')} aria-pressed={c.date === today} onClick={() => up({ date: today })} data-testid="day-today">{dayLabel(today)}</button>
        <button className={'chip-btn' + (c.date === tomorrow ? ' on' : '')} aria-pressed={c.date === tomorrow} onClick={() => up({ date: tomorrow })} data-testid="day-tomorrow">{dayLabel(tomorrow)}</button>
        <label className={'chip-btn date' + (c.date && c.date !== today && c.date !== tomorrow ? ' on' : '')}>
          <Icon name="calendar" size={14} /><span aria-hidden="true">{c.date && c.date !== today && c.date !== tomorrow ? shortDay(c.date) : 'Another day'}</span>
          {/* The phone's own date picker, over the chip: an empty one would otherwise show today's date, as if picked. */}
          <input type="date" value={c.date} min={today} onChange={(e) => e.target.value && up({ date: e.target.value })} aria-label="Pick a date" data-testid="day-pick" />
        </label>
      </div>
      {!c.date && <p className="hint pick-day" data-testid="pick-day">Pick a day</p>}
      {c.audType === 'class' && sameDay && <p className="warn-text small">“{sameDay.snapshot.title}” is already the class workout for this day. Both will show; take one down in Schedule if needed.</p>}

      <label className="field"><span>Note to {c.audType === 'class' ? 'the class' : personName ?? 'them'} (optional)</span><input value={c.note} onChange={(e) => up({ note: e.target.value })} placeholder="e.g. Grab a kettlebell today." /></label>

      <p className="confirm-line" data-testid="confirm-line">{c.date
        ? <><strong>{who}</strong> will see <strong>{title}</strong> on <strong>{dayLabel(c.date)}</strong>.</>
        : <><strong>{who}</strong> will see <strong>{title}</strong> on the day you pick.</>}</p>
    </>
  );
}
