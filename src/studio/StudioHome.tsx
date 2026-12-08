import { useState } from 'react';
import { go } from '../App';
import { fmtLong } from '../../shared/compile';
import { TEMPLATES } from '../../shared/template-defaults';
import { PastWorkouts, pastGroups, pubDate, templateTitle } from './PastWorkouts';
import { blankFrom, exampleFrom, templateSeconds } from '../../shared/templates';
import type { TemplateId } from '../../shared/template-defaults';
import type { Workout } from '../../shared/types';
import { createWorkout, dayLabel, deleteWorkout, editCopyOf, getState, localDate, useStore, type Pub } from '../store';
import { nextClass } from '../../shared/schedule';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';
import { EmptyState } from '../ui/EmptyState';
import { originText } from './Editor';

// Studio → Workouts, in the order a trainer reaches for things (Dec 2026):
//   Next up (→ Schedule) · Pick up where you left off (drafts) · Reuse a past workout · Start from a template.
// Every past workout, with search and filters, is one tap further: #/studio/past.

function start(w: Workout) {
  // A new blank workout takes the Studio's defaults (Settings → Admin); templates keep their own.
  const d = getState().admin?.settings.workoutDefaults;
  if (w.template === 'blank' && d) w = { ...w, work: d.work, rest: d.rest };
  const id = createWorkout(w);
  go(`/studio/w/${id}`);
}

export { pubDate };
const RECENT = 3;
const CARD_TEMPLATES: TemplateId[] = ['4x2', '3x3', 'friday'];

export function StudioHome() {
  const pubs = useStore((s) => s.publications);
  const workouts = useStore((s) => s.workouts);
  const clients = useStore((s) => s.clients);
  const drafts = workouts.filter((w) => w.dirty).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const recent = pastGroups(pubs).slice(0, RECENT);
  const lastClass = [...pubs].filter((p) => p.audience.type === 'class' && p.date <= localDate()).sort((a, b) => b.date.localeCompare(a.date))[0];
  const [deleting, setDeleting] = useState<Workout | null>(null);
  const who = (p: Pub) => (p.audience.type === 'class' ? 'Class' : clients.find((c) => c.id === (p.audience as { clientId: string }).clientId)?.name ?? 'One person');

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Your studio</p>
          <h1>Workouts</h1>
        </div>
      </header>

      <NextUp />

      <section aria-labelledby="drafts-h" className="block" data-testid="home-drafts">
        {drafts.length > 0 ? (
          <>
            <h2 id="drafts-h" className="section-title">Pick up where you left off</h2>
            <ul className="list-card">
              {drafts.map((w) => (
                <li key={w.id} className="draft-row">
                  <a className="row-link" href={`#/studio/w/${w.id}`} data-testid="draft-row">
                    <div>
                      <strong className="row-title">{w.title}</strong>
                      <span className="muted">{w.publishedVersion ? 'Changed since you sent it' : 'Not sent yet'}{originText(w) ? ` · ${originText(w)}` : ''}</span>
                    </div>
                    <Icon name="chevron" />
                  </a>
                  <button className="icon-btn subtle" aria-label={`Delete the draft “${w.title}”`} onClick={() => setDeleting(w)} data-testid="draft-delete"><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h2 id="drafts-h" className="sr-only">Drafts</h2>
            <EmptyState figure="goblet-squat" title="No drafts yet." testId="drafts-empty">
              {lastClass ? (
                <>
                  <p>Start from last week’s class?</p>
                  <button className="btn small" onClick={() => { const id = editCopyOf(lastClass); if (id) go(`/studio/w/${id}`); }} data-testid="drafts-empty-copy">
                    <Icon name="copy" size={16} /> Copy last week’s class
                  </button>
                </>
              ) : <p>Start from a template below.</p>}
            </EmptyState>
          </>
        )}
      </section>

      <section aria-labelledby="reuse-h" className="block" data-testid="home-reuse">
        <h2 id="reuse-h" className="section-title">Reuse a past workout</h2>
        {recent.length === 0 ? <p className="hint">Workouts you send show up here, ready to use again.</p> : (
          <ul className="list-card">
            {recent.map((list) => {
              const p = list[0]!;
              return (
                <li key={p.id} className="reuse-row" data-testid="recent-row">
                  <a className="row-link" href={`#/studio/past/${p.id}`}>
                    <div>
                      <strong className="row-title">{p.snapshot.title}</strong>
                      <span className="muted">{pubDate(p)} · {who(p)} · {fmtLong(p.snapshot.totalSeconds)} · {templateTitle(p.snapshot.template)}</span>
                    </div>
                  </a>
                  <a className="btn small" href={`#/studio/past/${p.id}/again`} data-testid="use-again">Use again</a>
                </li>
              );
            })}
          </ul>
        )}
        <a className="btn ghost see-all" href="#/studio/past" data-testid="see-all-past">See all past workouts <Icon name="chevron" size={16} /></a>
      </section>

      <section aria-labelledby="start-h" className="block" data-testid="home-templates">
        <h2 id="start-h" className="section-title">Start from a template</h2>
        <div className="template-grid">
          {CARD_TEMPLATES.map((id) => {
            const t = TEMPLATES[id];
            const example = exampleFrom(id);
            return (
              <article key={id} className="template-card" data-testid={`template-${id}`}>
                <h3 className="template-title">{t.title}</h3>
                <p className="template-time"><Icon name="clock" size={14} /> {fmtLong(templateSeconds(id))}</p>
                <p className="template-meta">{t.summary}</p>
                <div className="template-actions">
                  {example && <button className="btn accent" onClick={() => start(example)} data-testid={`example-${id}`}>Start with an example</button>}
                  <button className={'btn' + (example ? '' : ' accent')} onClick={() => start(blankFrom(id))} data-testid={`start-${id}`}>Start empty</button>
                </div>
              </article>
            );
          })}
        </div>
        <button className="btn ghost wide-btn scratch" onClick={() => start(blankFrom('blank'))} data-testid="start-blank">
          <Icon name="plus" size={18} /> Start from scratch
        </button>
      </section>

      {deleting && (
        <Sheet open onClose={() => setDeleting(null)} title="Delete this draft?">
          <p><strong>{deleting.title}</strong> will be deleted.{deleting.publishedVersion ? ' What you already sent stays on the schedule, exactly as it was.' : ''} This can’t be undone.</p>
          <div className="stack">
            <button className="btn danger" onClick={() => { deleteWorkout(deleting.id); setDeleting(null); }} data-testid="draft-delete-confirm">Delete draft</button>
            <button className="btn" onClick={() => setDeleting(null)}>Keep it</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** Studio → Workouts → See all past workouts: everything sent, with search and filters. */
export function PastWorkoutsPage() {
  const pubs = useStore((s) => s.publications);
  return (
    <div className="page">
      <a className="back-link" href="#/studio"><Icon name="back" size={16} /> Workouts</a>
      <header className="page-head"><div><p className="kicker">Your studio</p><h1>Past workouts</h1></div></header>
      <PastWorkouts pubs={pubs} />
    </div>
  );
}

/** The next class workout (today or later), linking to Schedule, where everything scheduled lives. */
function NextUp() {
  const pubs = useStore((s) => s.publications);
  const next = nextClass(pubs, localDate());
  return (
    <a className="info-card next-up" href={next ? `#/studio/schedule/${next.date}` : '#/studio/schedule'} data-testid="next-up">
      <span>
        <span className="info-kicker">{next ? `Next up · ${dayLabel(next.date)}` : 'Next up'}</span>
        <strong>{next ? next.snapshot.title : 'No class workout scheduled yet'}</strong>
        <span className="muted">{next ? `Class · ${fmtLong(next.snapshot.totalSeconds)}` : 'Open Schedule to plan the week'}</span>
      </span>
      <span className="next-up-go"><Icon name="calendar" size={18} /> Schedule</span>
    </a>
  );
}
