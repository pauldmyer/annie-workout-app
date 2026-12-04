import { useMemo, useState } from 'react';
import { go } from '../App';
import { fmtLong } from '../../shared/compile';
import { TEMPLATES, type TemplateId } from '../../shared/template-defaults';
import { blankFrom, exampleFrom, TEMPLATE_IDS, templateSeconds } from '../../shared/templates';
import type { Workout } from '../../shared/types';
import { createWorkout, dayLabel, localDate, unpublish, useStore, type Pub } from '../store';
import { Icon } from '../ui/icons';

function start(w: Workout) {
  const id = createWorkout(w);
  go(`/studio/w/${id}`);
}

/** "Oct 2", or "~ mid-October 2026" when the date is only known roughly. */
export const pubDate = (p: Pub) => (p.dateNote ? `~ ${p.dateNote}` : dayLabel(p.date));
const templateTitle = (id?: TemplateId) => (id ? TEMPLATES[id].title : 'Custom');

export function StudioHome() {
  const pubs = useStore((s) => s.publications);
  const workouts = useStore((s) => s.workouts);
  const clients = useStore((s) => s.clients);
  const today = localDate();
  const live = pubs.filter((p) => p.status === 'live' && p.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.publishedAt.localeCompare(b.publishedAt));
  const drafts = workouts.filter((w) => w.dirty);
  const who = (p: Pub) => (p.audience.type === 'class' ? 'Whole class' : clients.find((c) => c.id === (p.audience as { clientId: string }).clientId)?.name ?? 'One person');

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Annie’s Studio</p>
          <h1>Workouts</h1>
        </div>
      </header>

      <section aria-labelledby="start-h" className="block">
        <h2 id="start-h" className="section-title">Start a workout</h2>
        <div className="template-grid">
          {TEMPLATE_IDS.map((id) => {
            const t = TEMPLATES[id];
            const example = exampleFrom(id);
            const secs = id === 'blank' ? 0 : templateSeconds(id);
            return (
              <article key={id} className="template-card" data-testid={`template-${id}`}>
                <h3 className="template-title">{t.title}</h3>
                <p className="template-meta">{t.summary}</p>
                {secs > 0 && <p className="template-time"><Icon name="clock" size={14} /> {fmtLong(secs)}</p>}
                <div className="template-actions">
                  <button className="btn primary small" onClick={() => start(blankFrom(id))} data-testid={`start-${id}`}>Start blank</button>
                  {example && <button className="btn small" onClick={() => start(example)} data-testid={`example-${id}`}>Use example</button>}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <PastWorkouts pubs={pubs} />

      <section aria-labelledby="live-h" className="block">
        <h2 id="live-h" className="section-title">Published</h2>
        {live.length === 0 && <p className="hint">Nothing published for today or later.</p>}
        <ul className="list-card">
          {live.map((p) => (
            <li key={p.id} className="pub-row">
              <div className="pub-main">
                <span className={'aud-chip ' + p.audience.type}>{p.audience.type === 'class' ? <Icon name="users" size={14} /> : <Icon name="user" size={14} />}{who(p)}</span>
                <strong>{p.snapshot.title}</strong>
                <span className="muted">{dayLabel(p.date)} · {fmtLong(p.snapshot.totalSeconds)} · v{p.version}</span>
              </div>
              <div className="pub-actions">
                <a className="btn small" href={`#/tv/${p.id}`}><Icon name="tv" size={16} /> Run on TV</a>
                {workouts.some((w) => w.id === p.workoutId)
                  ? <a className="btn small ghost" href={`#/studio/w/${p.workoutId}`}>Edit</a>
                  : <a className="btn small ghost" href={`#/studio/past/${p.id}`}>Open</a>}
                <button className="btn small ghost danger" onClick={() => { if (confirm(`Unpublish “${p.snapshot.title}” for ${who(p)}? Anyone already running it keeps going.`)) unpublish(p.id); }}>Unpublish</button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="drafts-h" className="block">
        <h2 id="drafts-h" className="section-title">Drafts</h2>
        {drafts.length === 0 && <p className="hint">No drafts. Drafts sync to Annie’s other devices.</p>}
        <ul className="list-card">
          {drafts.map((w) => (
            <li key={w.id}>
              <a className="row-link" href={`#/studio/w/${w.id}`}>
                <div>
                  <strong>{w.title}</strong>
                  <span className="muted">{w.publishedVersion ? `Published v${w.publishedVersion} · edited since` : 'Not published'} · {w.origin}</span>
                </div>
                <Icon name="chevron" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const FILTERS: (TemplateId | 'all' | 'custom')[] = ['all', '4x2', '3x3', 'friday', 'blank', 'custom'];
const SHOW = 6;

/**
 * Every workout ever published, newest first. A workout published more than once
 * (same workout and version, e.g. "Publish again") is one row.
 */
function PastWorkouts({ pubs }: { pubs: Pub[] }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [all, setAll] = useState(false);
  const rows = useMemo(() => {
    const groups = new Map<string, { latest: Pub; times: number }>();
    for (const p of pubs) {
      const key = `${p.workoutId ?? p.id}:${p.version}`;
      const g = groups.get(key);
      if (!g) groups.set(key, { latest: p, times: 1 });
      else { g.times++; if (p.date > g.latest.date) g.latest = p; }
    }
    return [...groups.values()].sort((a, b) => b.latest.date.localeCompare(a.latest.date) || b.latest.publishedAt.localeCompare(a.latest.publishedAt));
  }, [pubs]);
  const words = norm(q).split(' ').filter(Boolean);
  const matches = rows.filter(({ latest: p }) => {
    const t = p.snapshot.template;
    if (filter === 'custom' ? !!t : filter !== 'all' && t !== filter) return false;
    if (!words.length) return true;
    const hay = norm([p.snapshot.title, ...p.snapshot.focus, ...p.snapshot.sections.flatMap((s) => s.moves.map((m) => m.name)), templateTitle(t)].join(' '));
    return words.every((w) => hay.includes(w) || (w.endsWith('s') && hay.includes(w.slice(0, -1))));
  });
  const shown = all || words.length || filter !== 'all' ? matches : matches.slice(0, SHOW);
  return (
    <section aria-labelledby="past-h" className="block">
      <h2 id="past-h" className="section-title">Past workouts</h2>
      <p className="hint">Everything you’ve published. Open one to publish it again or edit a copy.</p>
      <div className="search">
        <Icon name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, muscle group or exercise" aria-label="Search past workouts" data-testid="past-search" />
      </div>
      <div className="filter-row" role="group" aria-label="Template">
        {FILTERS.map((f) => (
          <button key={f} className={'chip-btn small' + (filter === f ? ' on' : '')} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'custom' ? 'Other' : TEMPLATES[f].title}
          </button>
        ))}
      </div>
      {matches.length === 0 && <p className="hint">No past workouts match.</p>}
      <ul className="list-card">
        {shown.map(({ latest: p, times }) => (
          <li key={p.id}>
            <a className="row-link" href={`#/studio/past/${p.id}`} data-testid="past-row">
              <div>
                <strong>{p.snapshot.title}</strong>
                <span className="muted">{pubDate(p)} · {fmtLong(p.snapshot.totalSeconds)} · {templateTitle(p.snapshot.template)}{times > 1 ? ` · published ${times}×` : ''}</span>
              </div>
              <Icon name="chevron" />
            </a>
          </li>
        ))}
      </ul>
      {!all && !words.length && filter === 'all' && matches.length > SHOW && (
        <button className="btn ghost wide-btn" onClick={() => setAll(true)}>Show all {matches.length}</button>
      )}
    </section>
  );
}
