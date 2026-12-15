import { useEffect, useMemo, useRef, useState } from 'react';
import { go } from '../App';
import { addMonths, monthLabel, weekLabel } from '../../shared/calendar';
import { fmtLong } from '../../shared/compile';
import { addDays } from '../../shared/dates';
import { classTime, monthAgenda, weekAgenda, type AgendaDay, type ScheduleFilter } from '../../shared/schedule';
import { TEMPLATES } from '../../shared/template-defaults';
import { blankFrom, TEMPLATE_IDS } from '../../shared/templates';
import { createWorkout, dayLabel, editCopyOf, getState, routines, localDate, movePublication, setPublishDay, unpublish, useStore, type Pub } from '../store';
import { Icon } from '../ui/icons';
import { RefreshButton } from '../ui/RefreshButton';
import { Sheet } from '../ui/Sheet';
import { cantSaveTemplate, SaveTemplateSheet, sourceOf } from './SaveTemplate';
import { EmptyState } from '../ui/EmptyState';
import { templateTitle } from './PastWorkouts';
import { hasStations } from '../player/stations';
import { classLabel } from '../../shared/classes';

// Studio → Schedule: what runs on which day. A week agenda (Sunday → Saturday; the default on
// phones) or a month grid (the default from 960 px), filtered to everything, the class, or one
// client. Tap a workout for its actions (move, copy, edit a copy, unpublish, preview, Run on TV);
// on a desktop, drag it to another day (with Undo). "+ Schedule" on any day from today on.
// Day grouping, filters and the class-day flags are in shared/schedule.ts.

type View = 'week' | 'month';
interface Saved { view?: View; filter?: ScheduleFilter }
const KEY = 'studio-schedule';
const loadSaved = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved; } catch { return {}; } };
const save = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify({ ...loadSaved(), ...s })); } catch { /* private mode */ } };
const wide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 960px)').matches;
/** A mouse or trackpad: dragging cards to another day is offered (keyboard and touch use "Move to…"). */
const finePointer = () => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
const weekday = (d: string, style: 'short' | 'long' = 'short') => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: style });

export function SchedulePage({ day }: { day?: string }) {
  const pubs = useStore((s) => s.publications);
  const clients = useStore((s) => s.clients);
  const classSchedule = useStore((s) => s.admin?.settings.classSchedule);
  const today = localDate();
  const [view, setViewState] = useState<View>(() => (day ? 'week' : loadSaved().view ?? (wide() ? 'month' : 'week')));
  const [filter, setFilterState] = useState<ScheduleFilter>(() => loadSaved().filter ?? { kind: 'all' });
  const [anchor, setAnchor] = useState(day ?? today);
  const [focus, setFocus] = useState<string | null>(day ?? null);
  const [open, setOpen] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const setView = (v: View) => { setViewState(v); save({ view: v }); };
  const setFilter = (f: ScheduleFilter) => { setFilterState(f); save({ filter: f }); };
  // A client filter for someone no longer on the roster falls back to everything.
  // So does a class filter for a class that's gone (or with only one class left).
  const classList = useStore((s) => s.admin?.settings.classes);
  const several = classList && classList.length > 1 ? classList : null;
  const activeFilter: ScheduleFilter =
    filter.kind === 'client' && !clients.some((c) => c.id === filter.clientId) ? { kind: 'all' }
    : filter.kind === 'class' && filter.classId && !several?.some((k) => k.id === filter.classId) ? { kind: 'all' }
    : filter;
  const classes = useStore((s) => s.admin?.settings.classes);
  const who = (p: Pub) => (p.audience.type === 'class' ? classLabel(classes, p.audience) : clients.find((c) => c.id === (p.audience as { clientId: string }).clientId)?.name ?? 'One person');

  const week = useMemo(() => weekAgenda(pubs, anchor, today, activeFilter, classSchedule, classList), [pubs, anchor, today, activeFilter, classSchedule, classList]);
  const month = useMemo(() => monthAgenda(pubs, anchor, today, activeFilter, classSchedule, classList), [pubs, anchor, today, activeFilter, classSchedule, classList]);

  useEffect(() => {
    if (!focus || view !== 'week') return;
    document.querySelector(`[data-testid="day-${focus}"]`)?.scrollIntoView({ block: 'start' });
  }, [focus, view, anchor]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 8000); return () => clearTimeout(t); }, [toast]);

  /** Drag on a desktop, then "Undo" puts it back (only cards from today on can be dragged, so Undo never goes into the past). */
  const dropOn = async (date: string, id: string) => {
    const p = pubs.find((x) => x.id === id);
    if (!p || p.date === date || date < today) return;
    const from = p.date;
    try {
      await movePublication(id, date);
      setToast({ text: `Moved “${p.snapshot.title}” to ${dayLabel(date)}.`, undo: () => { setToast(null); movePublication(id, from).catch((e) => setToast({ text: msg(e) })); } });
    } catch (e) { setToast({ text: msg(e) }); }
  };
  const dropProps = (date: string) => (date < today ? {} : {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('text/x-annie-pub')) { e.preventDefault(); setDragOver(date); } },
    onDragLeave: () => setDragOver((d) => (d === date ? null : d)),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setDragOver(null); const id = e.dataTransfer.getData('text/x-annie-pub'); if (id) void dropOn(date, id); },
  });

  const card = (p: Pub, compact = false) => {
    const drag = finePointer() && p.status === 'live' && p.date >= today;
    return (
      <button key={p.id} type="button" className={'sched-card' + (compact ? ' compact' : '') + (p.status !== 'live' ? ' off' : '') + (p.audience.type === 'class' ? ' class' : ' person')}
        onClick={() => setOpen(p.id)} draggable={drag || undefined}
        onDragStart={drag ? (e) => { e.dataTransfer.setData('text/x-annie-pub', p.id); e.dataTransfer.effectAllowed = 'move'; } : undefined}
        data-testid="sched-card" data-pub={p.id} aria-label={`${p.snapshot.title}, ${who(p)}, ${dayLabel(p.date)}${p.status !== 'live' ? ', taken down' : ''}. Actions`}>
        <strong>{p.snapshot.title}</strong>
        {!compact && (
          <span className="sched-meta">
            <span className="sched-who">{p.audience.type === 'class' ? <Icon name="users" size={14} /> : <Icon name="user" size={14} />}{who(p)} · {fmtLong(p.snapshot.totalSeconds)}</span>
            {p.status !== 'live' && <span className="status expired">Taken down</span>}
          </span>
        )}
      </button>
    );
  };
  const flag = (d: AgendaDay<Pub>) => d.noClassYet && (
    <p className="sched-flag" data-testid="class-flag">
      <span>{weekday(d.date)}: {d.missing.length ? `nothing yet for the ${d.missing.map((k) => k.name).join(' & ')}` : 'no class workout yet'}</span>
      <button type="button" className="btn small" onClick={() => setScheduling(d.date)}><Icon name="plus" size={14} /> Schedule</button>
    </p>
  );

  return (
    <div className="page schedule">
      <header className="page-head">
        <div><p className="kicker">Your studio</p><h1>Schedule</h1></div>
        <RefreshButton />
        <div className="seg view-switch" role="radiogroup" aria-label="View">
          {(['week', 'month'] as const).map((v) => (
            <button key={v} role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)} data-testid={`view-${v}`}>{v === 'week' ? 'Week' : 'Month'}</button>
          ))}
        </div>
      </header>

      <div className="sched-filters" role="group" aria-label="Show">
        <button className={'chip-btn small' + (activeFilter.kind === 'all' ? ' on' : '')} aria-pressed={activeFilter.kind === 'all'} onClick={() => setFilter({ kind: 'all' })} data-testid="filter-all">All</button>
        <button className={'chip-btn small' + (activeFilter.kind === 'class' && !activeFilter.classId ? ' on' : '')} aria-pressed={activeFilter.kind === 'class' && !activeFilter.classId} onClick={() => setFilter({ kind: 'class' })} data-testid="filter-class">{several ? 'All classes' : 'Class'}</button>
        {several?.map((k) => {
          const on = activeFilter.kind === 'class' && activeFilter.classId === k.id;
          return <button key={k.id} className={'chip-btn small' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setFilter({ kind: 'class', classId: k.id })} data-testid="filter-one-class">{k.name}</button>;
        })}
        <select className={'chip-select' + (activeFilter.kind === 'client' ? ' on' : '')} aria-label="One client" value={activeFilter.kind === 'client' ? activeFilter.clientId : ''}
          onChange={(e) => setFilter(e.target.value ? { kind: 'client', clientId: e.target.value } : { kind: 'all' })} data-testid="filter-client">
          <option value="">One client…</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="cal-nav">
        <button className="btn small ghost" onClick={() => setAnchor(view === 'week' ? addDays(anchor, -7) : addMonths(anchor, -1))} aria-label={view === 'week' ? 'Previous week' : 'Previous month'}><Icon name="back" size={16} /></button>
        <button className="btn small" onClick={() => { setAnchor(today); setFocus(today); }} data-testid="sched-today">Today</button>
        <button className="btn small ghost" onClick={() => setAnchor(view === 'week' ? addDays(anchor, 7) : addMonths(anchor, 1))} aria-label={view === 'week' ? 'Next week' : 'Next month'}><Icon name="chevron" size={16} /></button>
        <h2 className="cal-title" data-testid="cal-title">{view === 'week' ? weekLabel(anchor) : monthLabel(anchor)}</h2>
      </div>
      {!classSchedule?.days.length && <p className="hint">Tip: set the class days in <a href="#/studio/settings/admin/class">Settings → Class days</a>, and days without a class workout are flagged here.</p>}

      {view === 'week' && week.every((d) => d.items.length === 0) && (
        <EmptyState figure="forearm-plank-hold" title="Nothing scheduled this week." testId="sched-empty">
          <p>Tap <strong>+ Schedule</strong> on a day to plan it, or make one in Build.</p>
        </EmptyState>
      )}
      {view === 'week' ? (
        <ol className="sched-week" data-testid="sched-week">
          {week.map((d) => (
            <li key={d.date} className={'sched-day' + (d.past ? ' past' : '') + (d.today ? ' today' : '') + (d.date === focus ? ' focus' : '') + (dragOver === d.date ? ' drop' : '')} data-testid={`day-${d.date}`} {...dropProps(d.date)}>
              <div className="sched-day-head">
                <span className="day-head">{d.today ? 'Today · ' : ''}{new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                {d.classDay && (classList && classList.length > 1
                  ? classList.map((k) => <span key={k.id} className="class-chip">{k.name}{k.time ? ` · ${classTime(k.time)}` : ''}</span>)
                  : <span className="class-chip">Class{(classList?.[0]?.time ?? classSchedule?.time) ? ` · ${classTime(classList?.[0]?.time ?? classSchedule?.time)}` : ''}</span>)}
              </div>
              {d.items.map((p) => card(p))}
              {flag(d)}
              {!d.past && !d.noClassYet && <button type="button" className="sched-add" onClick={() => setScheduling(d.date)} data-testid="sched-add"><Icon name="plus" size={14} /> Schedule</button>}
            </li>
          ))}
        </ol>
      ) : (
        <div className="month-grid sched-month" role="grid" aria-label={monthLabel(anchor)} data-testid="sched-month">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d} className="month-dow" role="columnheader">{d}</span>)}
          {month.flat().map((d) => (
            <div key={d.date} role="gridcell" className={'month-day' + (d.date.slice(0, 7) === anchor.slice(0, 7) ? '' : ' other') + (d.today ? ' today' : '') + (d.past ? ' past' : '') + (d.noClassYet ? ' missing' : '') + (dragOver === d.date ? ' drop' : '')} data-testid={`mday-${d.date}`} {...dropProps(d.date)}>
              <button type="button" className="month-num" onClick={() => { setAnchor(d.date); setFocus(d.date); setView('week'); }} aria-label={`${dayLabel(d.date)}: ${d.items.length} workout${d.items.length === 1 ? '' : 's'}${d.noClassYet ? ', no class workout yet' : ''}. Open the week`}>
                {Number(d.date.slice(8))}{d.items.length > 0 && <span className="month-count" aria-hidden="true">{d.items.length}</span>}
              </button>
              <span className="month-dots" aria-hidden="true">{d.items.slice(0, 3).map((p) => <i key={p.id} className={p.audience.type} />)}{d.noClassYet && <i className="missing" />}</span>
              <span className="month-chips">{d.items.slice(0, 3).map((p) => card(p, true))}{d.noClassYet && <span className="month-missing" data-testid="month-missing">No class yet</span>}{d.items.length > 3 && <button type="button" className="month-more" onClick={() => { setAnchor(d.date); setFocus(d.date); setView('week'); }}>+{d.items.length - 3} more</button>}</span>
            </div>
          ))}
        </div>
      )}

      {open && <Actions id={open} who={who} onClose={() => setOpen(null)} onMoved={(text) => setToast({ text })} />}
      {scheduling && <ScheduleDay day={scheduling} onClose={() => setScheduling(null)} />}
      {toast && (
        <div className="toast" role="status" data-testid="toast">
          <span>{toast.text}</span>
          {toast.undo && <button className="btn small" onClick={toast.undo} data-testid="undo">Undo</button>}
        </div>
      )}
    </div>
  );
}

const msg = (e: unknown) => (e instanceof Error ? e.message : 'That didn’t work. Try again.');

/** The actions on one scheduled workout: a bottom sheet on a phone, a dialog on a computer. */
function Actions({ id, who, onClose, onMoved }: { id: string; who: (p: Pub) => string; onClose: () => void; onMoved: (text: string) => void }) {
  const p = useStore((s) => s.publications.find((x) => x.id === id));
  const today = localDate();
  const [day, setDay] = useState(() => (p && p.date >= today ? addDays(p.date, 1) : addDays(today, 1)));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dayInput = useRef<HTMLInputElement>(null);
  const [saveTpl, setSaveTpl] = useState(false);
  const forEveryone = useStore((s) => s.admin?.settings.classWorkouts !== 'their-classes');
  if (!p) return null;
  // Save as template takes this sheet's place (one sheet at a time).
  if (saveTpl && sourceOf(p)) return <SaveTemplateSheet from={{ ...sourceOf(p)!, title: p.snapshot.title }} onClose={onClose} />;
  const live = p.status === 'live';
  const runs = p.runs ?? 0;
  return (
    <Sheet open onClose={onClose} title={p.snapshot.title}>
      <div className="sched-actions" data-testid="sched-actions">
        <p className="sched-what">
          <strong>{dayLabel(p.date)}</strong>{p.movedFrom && p.movedFrom !== p.date ? <span className="muted small"> (moved from {dayLabel(p.movedFrom)})</span> : null}
          <br /><span className="muted">{who(p)} · {fmtLong(p.snapshot.totalSeconds)} · {templateTitle(p.snapshot.template)} · {live ? 'Live' : 'Taken down'}</span>
        </p>
        {confirming ? (
          <div className="stack" data-testid="unpublish-confirm">
            <p><strong>Take it down?</strong> It disappears from {p.audience.type === 'class' ? (forEveryone || ['Class', 'All classes'].includes(who(p)) ? 'everyone’s Today' : `Today for the ${who(p)}`) : `${who(p)}’s Today`}.</p>
            <p data-testid="runs-note">{runs === 0 ? 'Nobody has started it yet.' : `${runs} ${runs === 1 ? 'person has' : 'people have'} already started it. Anyone in the middle of it keeps going.`}</p>
            <button className="btn danger" onClick={() => { unpublish(p.id); onClose(); }} data-testid="unpublish-yes">Take it down</button>
            <button className="btn" onClick={() => setConfirming(false)}>Keep it</button>
          </div>
        ) : (
          <>
            <div className="sched-action-grid">
              <a className="btn" href={`#/studio/past/${p.id}`} data-testid="act-preview"><Icon name="eye" size={18} /> Preview</a>
              <a className="btn" href={`#/tv/${p.id}`} data-testid="act-tv"><Icon name="tv" size={18} /> Run on TV</a>
              <a className="btn" href={`#/play/${p.id}`} data-testid="act-do"><Icon name="play" size={18} /> Do this workout</a>
              <button className="btn" disabled={!!cantSaveTemplate(p)} onClick={() => setSaveTpl(true)} data-testid="act-save-template"><Icon name="copy" size={18} /> Save as template</button>
              {hasStations(p.snapshot) && <a className="btn" href={`#/studio/signs/${p.id}`} data-testid="act-signs"><Icon name="list" size={18} /> Print station signs</a>}
            </div>
            <div className="sched-move">
              <label className="field"><span>Another day</span>
                <input ref={dayInput} type="date" value={day} min={today} onChange={(e) => e.target.value && setDay(e.target.value)} data-testid="act-day" />
              </label>
              <div className="sched-action-grid">
                {live && <button className="btn primary" disabled={busy || day < today || day === p.date} data-testid="act-move" onClick={async () => {
                  setBusy(true); setError('');
                  try { await movePublication(p.id, day); onMoved(`Moved “${p.snapshot.title}” to ${dayLabel(day)}.`); onClose(); } catch (e) { setError(msg(e)); } finally { setBusy(false); }
                }}><Icon name="calendar" size={18} /> Move to {dayLabel(day).replace(/^(Today|Tomorrow) · .*/, '$1')}</button>}
                <button className="btn" disabled={day < today} onClick={() => go(`/studio/past/${p.id}/again/${day}`)} data-testid="act-copy"><Icon name="copy" size={18} /> Copy to that day</button>
              </div>
              <p className="hint">{live ? 'Moving keeps it exactly as sent; anyone already running it carries on. No email is sent.' : 'Taken down: copy it to send it again.'}</p>
            </div>
            {cantSaveTemplate(p) && <p className="hint" data-testid="save-template-why">{cantSaveTemplate(p)}</p>}
            {error && <p className="warn-text" role="alert">{error}</p>}
            <div className="sched-action-grid">
              <button className="btn" onClick={() => { const nid = editCopyOf(p); if (nid) go(`/studio/w/${nid}`); else setError('This one can’t be copied.'); }} data-testid="act-edit"><Icon name="swap" size={18} /> Edit as a new workout</button>
              {live && <button className="btn danger" onClick={() => setConfirming(true)} data-testid="act-unpublish"><Icon name="trash" size={18} /> Take it down</button>}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** "+ Schedule" on a day: pick a draft, a past workout or a template; the publish flow then has the day filled in. */
function ScheduleDay({ day, onClose }: { day: string; onClose: () => void }) {
  const workouts = useStore((s) => s.workouts);
  const pubs = useStore((s) => s.publications);
  const [q, setQ] = useState('');
  const norm = (x: string) => x.toLowerCase();
  const drafts = [...workouts].filter((w) => w.sections.some((s) => s.moves.length)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  // Past workouts: one per workout and version, newest first.
  const past = [...new Map([...pubs].sort((a, b) => b.date.localeCompare(a.date)).map((p) => [`${p.workoutId ?? p.id}:${p.version}`, p] as const)).values()];
  const hit = (t: string) => !q || norm(t).includes(norm(q));
  return (
    <Sheet open onClose={onClose} title={`Schedule for ${dayLabel(day)}`}>
      <div className="sched-pick" data-testid="sched-pick">
        <div className="search"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" aria-label="Search workouts" /></div>
        <h3 className="section-title">Drafts</h3>
        {drafts.filter((w) => hit(w.title)).length === 0 && <p className="hint">No drafts with moves.</p>}
        <ul className="list-card">
          {drafts.filter((w) => hit(w.title)).slice(0, 8).map((w) => (
            <li key={w.id}><button className="row-link pick-row-btn" onClick={() => { setPublishDay(day); go(`/studio/w/${w.id}/publish`); }} data-testid="pick-draft">
              <div><strong>{w.title}</strong><span className="muted">{w.publishedVersion ? (w.dirty ? 'Changed since you sent it' : 'Sent before') : 'Not sent yet'}</span></div><Icon name="chevron" />
            </button></li>
          ))}
        </ul>
        <h3 className="section-title">Past workouts</h3>
        <ul className="list-card">
          {past.filter((p) => hit(p.snapshot.title)).slice(0, 8).map((p) => (
            <li key={p.id}><button className="row-link pick-row-btn" onClick={() => go(`/studio/past/${p.id}/again/${day}`)} data-testid="pick-past">
              <div><strong>{p.snapshot.title}</strong><span className="muted">{templateTitle(p.snapshot.template)} · {fmtLong(p.snapshot.totalSeconds)} · last {dayLabel(p.date)}</span></div><Icon name="chevron" />
            </button></li>
          ))}
        </ul>
        <h3 className="section-title">Start from a template</h3>
        <div className="filter-row wrap">
          {TEMPLATE_IDS.map((t) => (
            <button key={t} className="chip-btn" data-testid={`pick-template-${t}`} onClick={() => {
              const d = getState().admin?.settings.workoutDefaults;
              let w = blankFrom(t, routines());
              if (t === 'blank' && d) w = { ...w, work: d.work, rest: d.rest };
              setPublishDay(day);
              go(`/studio/w/${createWorkout(w)}`);
            }}>{TEMPLATES[t].title}</button>
          ))}
        </div>
        <p className="hint">A template opens in the builder to add moves; when you send it, {dayLabel(day)} is already chosen.</p>
      </div>
    </Sheet>
  );
}
