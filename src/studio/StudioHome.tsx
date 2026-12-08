import { go } from '../App';
import { fmtLong } from '../../shared/compile';
import { TEMPLATES } from '../../shared/template-defaults';
import { PastWorkouts } from './PastWorkouts';
import { blankFrom, exampleFrom, TEMPLATE_IDS, templateSeconds } from '../../shared/templates';
import type { Workout } from '../../shared/types';
import { createWorkout, dayLabel, getState, localDate, unpublish, useStore, type Pub } from '../store';
import { Icon } from '../ui/icons';

function start(w: Workout) {
  // A new blank workout takes the Studio's defaults (Settings → Admin); templates keep their own.
  const d = getState().admin?.settings.workoutDefaults;
  if (w.template === 'blank' && d) w = { ...w, work: d.work, rest: d.rest };
  const id = createWorkout(w);
  go(`/studio/w/${id}`);
}

export { pubDate } from './PastWorkouts';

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
