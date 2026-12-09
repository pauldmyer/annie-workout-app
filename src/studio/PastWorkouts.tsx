import { useMemo, useState } from 'react';
import { rangeOf, within, type DateFilter } from '../../shared/calendar';
import { fmtLong } from '../../shared/compile';
import { addDays } from '../../shared/dates';
import { TEMPLATES, type TemplateId } from '../../shared/template-defaults';
import { dayLabel, localDate, useStore, type Pub } from '../store';
import { Icon } from '../ui/icons';
import { classLabel } from '../../shared/classes';

// Studio → Build → Past workouts: everything ever published, as a list to reuse from (open one
// to publish it again or edit a copy). The calendar of what runs when is Studio → Schedule.

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const TEMPLATE_FILTERS: (TemplateId | 'all' | 'custom')[] = ['all', '4x2', '3x3', 'friday', 'blank', 'custom'];
const DATE_FILTERS: { id: Exclude<DateFilter, object> | 'custom'; label: string }[] = [
  { id: 'all', label: 'Any date' }, { id: 'this-week', label: 'This week' }, { id: 'last-week', label: 'Last week' },
  { id: 'this-month', label: 'This month' }, { id: 'last-month', label: 'Last month' }, { id: 'custom', label: 'Custom range' },
];
const SHOW = 6;
export const templateTitle = (id?: TemplateId) => (id ? TEMPLATES[id].title : 'Custom');
/** "Oct 2", or "~ mid-October 2026" when the date is only known roughly. */
export const pubDate = (p: Pub) => (p.dateNote ? `~ ${p.dateNote}` : dayLabel(p.date));

/** Does a sent workout match the search words? Title, muscle groups, any move, or the template's name. */
export function pubMatches(p: Pub, q: string): boolean {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return true;
  const hay = norm([p.snapshot.title, ...p.snapshot.focus, ...p.snapshot.sections.flatMap((s) => s.moves.map((m) => m.name)), templateTitle(p.snapshot.template)].join(' '));
  return words.every((w) => hay.includes(w) || (w.endsWith('s') && hay.includes(w.slice(0, -1))));
}

/** One entry per workout (same workout and version), each with every date it was sent for, newest first. */
export function pastGroups(pubs: Pub[]): Pub[][] {
  const m = new Map<string, Pub[]>();
  for (const p of pubs) { const k = `${p.workoutId ?? p.id}:${p.version}`; m.set(k, [...(m.get(k) ?? []), p]); }
  return [...m.values()]
    .map((list) => list.sort((a, b) => b.date.localeCompare(a.date) || b.publishedAt.localeCompare(a.publishedAt)))
    .sort((a, b) => b[0]!.date.localeCompare(a[0]!.date));
}

export function PastWorkouts({ pubs }: { pubs: Pub[] }) {
  const clients = useStore((s) => s.clients);
  const today = localDate();
  const [q, setQ] = useState('');
  const [template, setTemplate] = useState<(typeof TEMPLATE_FILTERS)[number]>('all');
  const [dateFilter, setDateFilter] = useState<(typeof DATE_FILTERS)[number]['id']>('all');
  const [custom, setCustom] = useState({ from: addDays(today, -30), to: today });
  const [all, setAll] = useState(false);
  const classes = useStore((s) => s.admin?.settings.classes);
  const who = (p: Pub) => (p.audience.type === 'class' ? classLabel(classes, p.audience) : clients.find((c) => c.id === (p.audience as { clientId: string }).clientId)?.name ?? 'One person');

  // Search and template filters apply to every view.
  const words = norm(q).split(' ').filter(Boolean);
  const matches = (p: Pub) => {
    const t = p.snapshot.template;
    if (template === 'custom' ? !!t : template !== 'all' && t !== template) return false;
    return pubMatches(p, q);
  };
  const visible = useMemo(() => pubs.filter(matches), [pubs, q, template]); // eslint-disable-line react-hooks/exhaustive-deps

  // List: one row per workout (same workout and version), with every date it was published for.
  const range = rangeOf(dateFilter === 'custom' ? custom : dateFilter, today);
  const groups = useMemo(() => pastGroups(visible).filter((list) => list.some((p) => within(p.date, range))), [visible, range?.from, range?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtering = !!words.length || template !== 'all' || dateFilter !== 'all';
  const shown = all || filtering ? groups : groups.slice(0, SHOW);
  return (
    <section aria-labelledby="past-h" className="block">
      <div className="past-head">
        <h2 id="past-h" className="section-title">Every workout you’ve sent</h2>
        <a className="btn small ghost" href="#/studio/schedule"><Icon name="calendar" size={16} /> On the calendar</a>
      </div>
      <p className="hint">Everything you’ve sent, to reuse. Open one to send it again, edit a copy, or run it on the TV.</p>
      <div className="search">
        <Icon name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, muscle group or exercise" aria-label="Search past workouts" data-testid="past-search" />
      </div>
      <div className="filter-row" role="group" aria-label="Template">
        {TEMPLATE_FILTERS.map((f) => (
          <button key={f} className={'chip-btn small' + (template === f ? ' on' : '')} aria-pressed={template === f} onClick={() => setTemplate(f)}>
            {f === 'all' ? 'All' : f === 'custom' ? 'Other' : TEMPLATES[f].title}
          </button>
        ))}
      </div>

      <>
          <div className="filter-row" role="group" aria-label="Date">
            {DATE_FILTERS.map((f) => (
              <button key={f.id} className={'chip-btn small' + (dateFilter === f.id ? ' on' : '')} aria-pressed={dateFilter === f.id} onClick={() => setDateFilter(f.id)}>{f.label}</button>
            ))}
          </div>
          {dateFilter === 'custom' && (
            <div className="field-pair date-range">
              <label className="field"><span>From</span><input type="date" value={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} data-testid="range-from" /></label>
              <label className="field"><span>To</span><input type="date" value={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} data-testid="range-to" /></label>
            </div>
          )}
          {groups.length === 0 && <p className="hint">No past workouts match.</p>}
          <ul className="list-card">
            {shown.map((list) => {
              const p = list[0]!;
              return (
                <li key={p.id}>
                  <a className="row-link" href={`#/studio/past/${p.id}`} data-testid="past-row">
                    <div>
                      <strong>{p.snapshot.title}</strong>
                      <span className="muted">{fmtLong(p.snapshot.totalSeconds)} · {templateTitle(p.snapshot.template)}{list.length > 1 ? ` · sent ${list.length}×` : ''}</span>
                      <span className="past-dates" data-testid="past-dates">{list.map((x) => `${pubDate(x)} · ${who(x)}`).join('  ·  ')}</span>
                    </div>
                    <Icon name="chevron" />
                  </a>
                </li>
              );
            })}
          </ul>
          {!all && !filtering && groups.length > SHOW && <button className="btn ghost wide-btn" onClick={() => setAll(true)}>Show all {groups.length}</button>}
      </>

    </section>
  );
}
