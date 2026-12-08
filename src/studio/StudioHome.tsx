import { go } from '../App';
import { fmtLong } from '../../shared/compile';
import { TEMPLATES } from '../../shared/template-defaults';
import { PastWorkouts } from './PastWorkouts';
import { blankFrom, exampleFrom, TEMPLATE_IDS, templateSeconds } from '../../shared/templates';
import type { Workout } from '../../shared/types';
import { createWorkout, dayLabel, getState, localDate, useStore } from '../store';
import { nextClass } from '../../shared/schedule';
import { Icon } from '../ui/icons';
import { originText } from './Editor';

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
  const drafts = workouts.filter((w) => w.dirty);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Your studio</p>
          <h1>Workouts</h1>
        </div>
      </header>

      <NextUp />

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

      <section aria-labelledby="drafts-h" className="block">
        <h2 id="drafts-h" className="section-title">Drafts</h2>
        {drafts.length === 0 && <p className="hint">No drafts. Drafts sync to your other devices.</p>}
        <ul className="list-card">
          {drafts.map((w) => (
            <li key={w.id}>
              <a className="row-link" href={`#/studio/w/${w.id}`}>
                <div>
                  <strong>{w.title}</strong>
                  <span className="muted">{w.publishedVersion ? 'Changed since you sent it' : 'Not sent yet'}{originText(w) ? ` · ${originText(w)}` : ''}</span>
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

/** The next class workout (today or later), linking to Schedule, where everything scheduled lives. */
function NextUp() {
  const pubs = useStore((s) => s.publications);
  const next = nextClass(pubs, localDate());
  return (
    <a className="banner next-up" href={next ? `#/studio/schedule/${next.date}` : '#/studio/schedule'} data-testid="next-up">
      <span>
        <span className="muted small">{next ? `Next up · ${dayLabel(next.date)}` : 'Next up'}</span>
        <strong>{next ? next.snapshot.title : 'No class workout scheduled yet'}</strong>
        <span className="muted small">{next ? `Class · ${fmtLong(next.snapshot.totalSeconds)}` : 'Open Schedule to plan the week'}</span>
      </span>
      <span className="next-up-go"><Icon name="calendar" size={18} /> Schedule</span>
    </a>
  );
}
