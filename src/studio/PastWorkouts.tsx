import { useMemo, useState } from 'react';
import { addMonths, byDay, inMonth, monthGrid, monthLabel, rangeOf, weekDays, weekLabel, within, type DateFilter } from '../../shared/calendar';
import { fmtLong } from '../../shared/compile';
import { addDays } from '../../shared/dates';
import { TEMPLATES, type TemplateId } from '../../shared/template-defaults';
import { dayLabel, localDate, useStore, type Pub } from '../store';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';

// Studio → Workouts → Past workouts: everything ever published, as a list or on a calendar.
// Days in the future show what's scheduled, labelled "Published for": completion isn't tracked.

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

export function PastWorkouts({ pubs }: { pubs: Pub[] }) {
  const clients = useStore((s) => s.clients);
  const today = localDate();
  const [view, setView] = useState<'list' | 'week' | 'month'>('list');
  const [q, setQ] = useState('');
  const [template, setTemplate] = useState<(typeof TEMPLATE_FILTERS)[number]>('all');
  const [dateFilter, setDateFilter] = useState<(typeof DATE_FILTERS)[number]['id']>('all');
  const [custom, setCustom] = useState({ from: addDays(today, -30), to: today });
  const [anchor, setAnchor] = useState(today);
  const [all, setAll] = useState(false);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const who = (p: Pub) => (p.audience.type === 'class' ? 'Class' : clients.find((c) => c.id === (p.audience as { clientId: string }).clientId)?.name ?? 'One person');

  // Search and template filters apply to every view.
  const words = norm(q).split(' ').filter(Boolean);
  const matches = (p: Pub) => {
    const t = p.snapshot.template;
    if (template === 'custom' ? !!t : template !== 'all' && t !== template) return false;
    if (!words.length) return true;
    const hay = norm([p.snapshot.title, ...p.snapshot.focus, ...p.snapshot.sections.flatMap((s) => s.moves.map((m) => m.name)), templateTitle(t)].join(' '));
    return words.every((w) => hay.includes(w) || (w.endsWith('s') && hay.includes(w.slice(0, -1))));
  };
  const visible = useMemo(() => pubs.filter(matches), [pubs, q, template]); // eslint-disable-line react-hooks/exhaustive-deps

  // List: one row per workout (same workout and version), with every date it was published for.
  const range = rangeOf(dateFilter === 'custom' ? custom : dateFilter, today);
  const groups = useMemo(() => {
    const m = new Map<string, Pub[]>();
    for (const p of visible) { const k = `${p.workoutId ?? p.id}:${p.version}`; m.set(k, [...(m.get(k) ?? []), p]); }
    return [...m.values()]
      .map((list) => list.sort((a, b) => b.date.localeCompare(a.date) || b.publishedAt.localeCompare(a.publishedAt)))
      .filter((list) => list.some((p) => within(p.date, range)))
      .sort((a, b) => b[0]!.date.localeCompare(a[0]!.date));
  }, [visible, range?.from, range?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtering = !!words.length || template !== 'all' || dateFilter !== 'all';
  const shown = all || filtering ? groups : groups.slice(0, SHOW);
  const days = useMemo(() => byDay([...visible].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))), [visible]);

  const card = (p: Pub) => (
    <a key={p.id} className="cal-card" href={`#/studio/past/${p.id}`} data-testid="cal-card">
      <strong>{p.snapshot.title}</strong>
      <span className="muted small">{who(p)} · {templateTitle(p.snapshot.template)} · {fmtLong(p.snapshot.totalSeconds)}{p.status === 'unpublished' ? ' · unpublished' : ''}</span>
    </a>
  );
  const nav = (label: string, step: (d: string, n: number) => string) => (
    <div className="cal-nav">
      <button className="btn small ghost" onClick={() => setAnchor(step(anchor, -1))} aria-label="Previous"><Icon name="back" size={16} /> Previous</button>
      <button className="btn small" onClick={() => setAnchor(today)}>Today</button>
      <button className="btn small ghost" onClick={() => setAnchor(step(anchor, 1))} aria-label="Next">Next <Icon name="chevron" size={16} /></button>
      <h3 className="cal-title" data-testid="cal-title">{label}</h3>
    </div>
  );

  return (
    <section aria-labelledby="past-h" className="block">
      <div className="past-head">
        <h2 id="past-h" className="section-title">Past workouts</h2>
        <div className="seg view-switch" role="radiogroup" aria-label="View">
          {(['list', 'week', 'month'] as const).map((v) => (
            <button key={v} role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)} data-testid={`view-${v}`}>{v === 'list' ? 'List' : v === 'week' ? 'Week' : 'Month'}</button>
          ))}
        </div>
      </div>
      <p className="hint">Everything you’ve published. Open one to publish it again, edit a copy, or run it on the TV.</p>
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

      {view === 'list' && (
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
                      <span className="muted">{fmtLong(p.snapshot.totalSeconds)} · {templateTitle(p.snapshot.template)}{list.length > 1 ? ` · published ${list.length}×` : ''}</span>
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
      )}

      {view === 'week' && (
        <div className="cal-week" data-testid="cal-week">
          {nav(weekLabel(anchor), (d, n) => addDays(d, 7 * n))}
          <ol className="week-grid">
            {weekDays(anchor).map((d) => {
              const items = days.get(d) ?? [];
              return (
                <li key={d} className={'week-day' + (d === today ? ' today' : '')} data-testid={`day-${d}`}>
                  <span className="day-head">{new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                  {items.length > 0 && <span className="day-label">Published for</span>}
                  {items.map(card)}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {view === 'month' && (
        <div className="cal-month" data-testid="cal-month">
          {nav(monthLabel(anchor), addMonths)}
          <div className="month-grid" role="grid" aria-label={monthLabel(anchor)}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d} className="month-dow" role="columnheader">{d}</span>)}
            {monthGrid(anchor).flat().map((d) => {
              const items = days.get(d) ?? [];
              return (
                <div key={d} role="gridcell" className={'month-day' + (inMonth(d, anchor) ? '' : ' other') + (d === today ? ' today' : '') + (items.length ? ' has' : '')} data-testid={`mday-${d}`}
                  onClick={(e) => { if (items.length && !(e.target as HTMLElement).closest('a')) setOpenDay(d); }}>
                  <button className="month-num" onClick={() => items.length && setOpenDay(d)} aria-label={`${dayLabel(d)}: ${items.length} workout${items.length === 1 ? '' : 's'}`}>{Number(d.slice(8))}</button>
                  <span className="month-dots" aria-hidden="true">{items.slice(0, 4).map((p) => <i key={p.id} />)}</span>
                  <span className="month-chips">
                    {items.slice(0, 3).map((p) => <a key={p.id} className="month-chip" href={`#/studio/past/${p.id}`} data-testid="month-chip">{p.snapshot.title}</a>)}
                    {items.length > 3 && <button className="month-more" onClick={() => setOpenDay(d)}>+{items.length - 3} more</button>}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {openDay && (
        <Sheet open onClose={() => setOpenDay(null)} title={`Published for ${dayLabel(openDay)}`}>
          <div className="day-list" data-testid="day-list">{(days.get(openDay) ?? []).map(card)}</div>
        </Sheet>
      )}
    </section>
  );
}
