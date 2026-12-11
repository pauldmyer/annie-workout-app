import { useState } from 'react';
import { addDays } from '../../shared/dates';
import { PUBLISH_DEFAULTS } from '../../shared/template-defaults';
import { classLabel } from '../../shared/classes';
import { classTime } from '../../shared/schedule';
import type { Audience, ClassGroup } from '../../shared/types';
import { dayLabel, getState, localDate, takePublishDay, useStore } from '../store';
import { Icon } from '../ui/icons';

// "Who gets it" and "Which day", shared by Preview & publish and Past workouts → Publish again.
// No day is chosen until the trainer picks one (Today, Tomorrow or a date); from Schedule, its day is filled in.

/** `classIds`: the classes it's for, when Annie has classes (Settings → Admin → Classes); all of them to start. */
export interface Choice { audType: 'class' | 'person'; person: string; date: string; note: string; classIds: string[] }

/** Annie's classes when there are two or more (one class, or none set up: "Whole class" as before). */
const classList = (): ClassGroup[] | null => { const k = getState().admin?.settings.classes; return k && k.length > 1 ? k : null; };

/** `date`: a day to start with (Schedule → "+ Schedule" or "Copy to that day"); else the one "+ Schedule" left; else none (pick a day). */
/** `from`: Send again / Copy to that day start from who it went to (the same classes, or the same person). */
export function usePublishChoice(date?: string | null, from?: Audience) {
  const ahead = PUBLISH_DEFAULTS.daysAhead;
  return useState<Choice>(() => {
    const all = (getState().admin?.settings.classes ?? []).map((k) => k.id);
    const same = from?.type === 'class' && from.classIds ? from.classIds.filter((id) => all.includes(id)) : [];
    return {
      audType: from?.type === 'person' ? 'person' : 'class',
      person: from?.type === 'person' ? from.clientId : '',
      date: (date && date >= localDate() ? date : null) ?? takePublishDay() ?? (ahead === null ? '' : addDays(localDate(), ahead)),
      note: '',
      classIds: same.length ? same : all,
    };
  });
}
/** "Send to class" ("Send to 6 am class", "Send to both classes"), "Send to Maya" (first name), "Send to…" before someone's picked. */
export const sendLabel = (audType: Choice['audType'], personName?: string, classIds?: string[]) => {
  if (audType !== 'class') return `Send to ${personName?.split(' ')[0] ?? '…'}`;
  const list = classList();
  if (!list || !classIds) return 'Send to class';
  if (!classIds.length) return 'Send to…';
  if (classIds.length === list.length) return list.length === 2 ? 'Send to both classes' : 'Send to all classes';
  return `Send to ${classLabel(list, { type: 'class', classIds })}`;
};
/** "Tue, Dec 8": the day on the send button. */
export const shortDay = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
/** Ready to send: someone to send it to, and a day. */
export const readyToSend = (c: Choice) => !!audienceOf(c) && !!c.date;
export const audienceOf = (c: Choice): Audience | null => {
  if (c.audType === 'person') return c.person ? { type: 'person', clientId: c.person } : null;
  // Classes set up: the ones ticked (at least one). Not set up: every class, as before.
  const set = getState().admin?.settings.classes;
  if (!set) return { type: 'class' };
  const ids = c.classIds.filter((id) => set.some((k) => k.id === id));
  return ids.length ? { type: 'class', classIds: ids } : null;
};

export function PublishChoice({ c, set, title, workoutId }: { c: Choice; set: (c: Choice) => void; title: string; workoutId?: string }) {
  const clients = useStore((s) => s.clients);
  const pubs = useStore((s) => s.publications);
  const today = localDate();
  const tomorrow = addDays(today, 1);
  const joined = clients.filter((x) => x.status !== 'expired');
  const personName = clients.find((x) => x.id === c.person)?.name;
  const classes = useStore((s) => s.admin?.settings.classes);
  const forEveryone = useStore((s) => s.admin?.settings.classWorkouts !== 'their-classes');
  const list = classes && classes.length > 1 ? classes : null;
  const picked = list ? list.filter((k) => c.classIds.includes(k.id)) : [];
  const classWho = list ? (picked.length ? classLabel(list, { type: 'class', classIds: picked.map((k) => k.id) }) : 'no class yet') : 'Whole class';
  const who = c.audType === 'class' ? classWho : personName ?? 'one person';
  // Already a class workout that day for one of these classes?
  const overlaps = (a: Audience) => a.type === 'class' && (!list || !a.classIds || a.classIds.some((id) => c.classIds.includes(id)));
  const sameDay = pubs.find((p) => p.status === 'live' && overlaps(p.audience) && p.date === c.date && p.workoutId !== workoutId);
  // How many will see it: everyone (all clients) unless "Only their own class" is on, then the people in the classes picked.
  const inClasses = list && !forEveryone ? new Set(picked.flatMap((k) => k.memberIds)).size : joined.filter((x) => !x.trainer).length;
  // With "Everyone sees every class", a class workout reaches everyone; the classes picked are its label.
  const sees = c.audType === 'class' && list && forEveryone ? 'Everyone' : who;
  const forClass = c.audType === 'class' && list && forEveryone && picked.length ? <>, for the <strong>{classWho}</strong>,</> : null;
  const up = (patch: Partial<Choice>) => set({ ...c, ...patch });
  return (
    <>
      <h2 className="card-title">Who gets it</h2>
      <div className="seg two" role="radiogroup" aria-label="Audience">
        <button role="radio" aria-checked={c.audType === 'class'} className={c.audType === 'class' ? 'on' : ''} onClick={() => up({ audType: 'class' })}><Icon name="users" size={18} /><span>{list ? 'Class' : 'Whole class'}</span><small>{inClasses === 1 ? '1 person' : `${inClasses} people`}</small></button>
        <button role="radio" aria-checked={c.audType === 'person'} className={c.audType === 'person' ? 'on' : ''} onClick={() => up({ audType: 'person' })}><Icon name="user" size={18} /><span>One person</span><small>Private</small></button>
      </div>
      {c.audType === 'class' && list && (
        <div className="filter-row wrap class-pick" role="group" aria-label="Which classes">
          {list.map((k) => {
            const on = c.classIds.includes(k.id);
            return (
              <button key={k.id} type="button" className={'chip-btn' + (on ? ' on' : '')} aria-pressed={on} data-testid="class-chip"
                onClick={() => up({ classIds: on ? c.classIds.filter((x) => x !== k.id) : [...c.classIds, k.id] })}>
                {k.name}{k.time ? ` · ${classTime(k.time)}` : ''}
              </button>
            );
          })}
        </div>
      )}
      {c.audType === 'class' && list && !picked.length && <p className="hint pick-day">Pick a class</p>}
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
      {c.audType === 'class' && sameDay && <p className="warn-text small">“{sameDay.snapshot.title}” is already {list ? `a workout for ${classLabel(list, sameDay.audience)}` : 'the class workout'} on this day. Both will show; take one down in Schedule if needed.</p>}

      <label className="field"><span>Note to {c.audType === 'class' ? (list && picked.length ? classWho : 'the class') : personName ?? 'them'} (optional)</span><input value={c.note} onChange={(e) => up({ note: e.target.value })} placeholder="e.g. Grab a kettlebell today." /></label>

      <p className="confirm-line" data-testid="confirm-line">{c.date
        ? <><strong>{sees}</strong> will see <strong>{title}</strong>{forClass} on <strong>{dayLabel(c.date)}</strong>.</>
        : <><strong>{sees}</strong> will see <strong>{title}</strong>{forClass} on the day you pick.</>}</p>
    </>
  );
}
