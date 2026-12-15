import { useState } from 'react';
import { go } from '../App';
import { StudioFooter } from './StudioFrame';
import { fmt, fmtLong, KIND_LABEL, movesText } from '../../shared/compile';
import { TEMPLATES } from '../../shared/template-defaults';
import { uid } from '../../shared/templates';
import type { Publication } from '../../shared/types';
import { dayLabel, editCopyOf, republishPublication, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';
import { Timeline } from './Publish';
import { audienceOf, PublishChoice, readyToSend, sendLabel, shortDay, usePublishChoice } from './PublishChoice';
import { pubDate } from './PastWorkouts';
import { hasStations } from '../player/stations';
import { classLabel } from '../../shared/classes';
import { cantSaveTemplate, SaveTemplateSheet, sourceOf } from './SaveTemplate';

/** Past workouts → one workout, read-only, with "Publish again" and "Edit a copy". */
export function PastWorkout({ id, again: againDay }: { id: string; again?: string }) {
  const p = useStore((s) => s.publications.find((x) => x.id === id));
  const all = useStore((s) => s.publications);
  // Every time this same workout was published (Publish again keeps the workout and version).
  const siblings = p ? all.filter((x) => (x.workoutId ?? x.id) === (p.workoutId ?? p.id) && x.version === p.version).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const clients = useStore((s) => s.clients);
  const classes = useStore((s) => s.admin?.settings.classes);
  const [again, setAgain] = useState(againDay !== undefined);
  const [choice, setChoice] = usePublishChoice(againDay, p?.audience);
  const [idemKey] = useState(() => uid('idem'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Publication | null>(null);
  const [saveTpl, setSaveTpl] = useState(false);
  if (!p) return <main className="center-page"><div className="empty-card"><h1>Workout not found</h1><a className="btn" href="#/studio">Back to Build</a></div></main>;
  const s = p.snapshot;
  const audience = audienceOf(choice);
  const personName = clients.find((c) => c.id === choice.person)?.name;

  if (done) {
    return (
      <main className="center-page">
        <div className="done-card" role="status">
          <span className="done-icon"><Icon name="check" size={28} /></span>
          <h1>Sent again</h1>
          <p><strong>{done.snapshot.title}</strong></p>
          <p className="muted">{done.audience.type === 'class' ? (classes && classes.length > 1 ? classLabel(classes, done.audience) : 'Whole class') : personName} · {dayLabel(done.date)} · {fmtLong(done.snapshot.totalSeconds)}</p>
          <div className="stack">
            <a className="btn primary" href={`#/tv/${done.id}`}><Icon name="tv" size={18} /> Run on TV</a>
            <a className="btn" href={`#/play/${done.id}`} data-testid="sent-do"><Icon name="play" size={18} /> Do this workout</a>
            <a className="btn" href={`#/studio/schedule/${done.date}`} data-testid="see-schedule"><Icon name="calendar" size={18} /> See it in Schedule</a>
            {hasStations(done.snapshot) && <a className="btn" href={`#/studio/signs/${done.id}`} data-testid="sent-print-signs"><Icon name="list" size={18} /> Print station signs</a>}
            <a className="btn ghost" href="#/studio">Back to Build</a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="publish">
      <header className="editor-bar">
        <button className="icon-btn" onClick={() => (history.length > 1 ? history.back() : go('/studio'))} aria-label="Back"><Icon name="back" /></button>
        <div className="editor-title"><strong className="title-text">Past workout</strong><span className="muted small">{pubDate(p)}</span></div>
      </header>
      <div className="publish-grid">
        <section className="publish-side" aria-label="Workout">
          <div className="card">
            <p className="kicker">{s.template ? TEMPLATES[s.template].title : s.kicker ?? 'Workout'}</p>
            <h1 className="serif">{s.title}</h1>
            <p className="meta-line"><span><strong>{fmt(s.totalSeconds)}</strong> total · {movesText(s.steps)} · {s.equipment.join(', ')}</span></p>
            <p className="muted small">{s.focus.join(' · ')}{p.status === 'unpublished' ? ' · taken down' : ''}</p>
            <ul className="pub-dates" data-testid="pub-dates">
              {siblings.map((x) => <li key={x.id}>Sent for <strong>{pubDate(x)}</strong> · {x.audience.type === 'class' ? classLabel(classes, x.audience) : clients.find((c) => c.id === (x.audience as { clientId: string }).clientId)?.name ?? 'One person'}{x.status === 'unpublished' ? ' (taken down)' : ''}</li>)}
            </ul>
            <div className="stack">
              <button className="btn primary" onClick={() => setAgain(true)} data-testid="publish-again"><Icon name="calendar" size={18} /> Send again</button>
              <button className="btn" onClick={() => { const nid = editCopyOf(p); if (nid) go(`/studio/w/${nid}`); else setError('This one can’t be copied.'); }} data-testid="edit-copy"><Icon name="copy" size={18} /> Edit a copy</button>
              <button className="btn" disabled={!!cantSaveTemplate(p)} onClick={() => setSaveTpl(true)} data-testid="save-as-template"><Icon name="copy" size={18} /> Save as template</button>
              {cantSaveTemplate(p) && <p className="hint" data-testid="save-template-why">{cantSaveTemplate(p)}</p>}
              <a className="btn" href={`#/tv/${p.id}`} data-testid="run-on-tv"><Icon name="tv" size={18} /> Run on TV</a>
              <a className="btn" href={`#/play/${p.id}`} data-testid="past-do"><Icon name="play" size={18} /> Do this workout</a>
              {hasStations(s) && <a className="btn" href={`#/studio/signs/${p.id}`} data-testid="print-signs-link"><Icon name="list" size={18} /> Print station signs</a>}
            </div>
            {error && !again && <p className="warn-text" role="alert">{error}</p>}
          </div>
          <div className="card">
            {s.sections.map((sec, i) => (
              <div key={i} className="past-sec">
                <h2 className="card-title">{sec.name}<small className="muted"> · {sec.stations ? `${sec.moves.length} stations · ${sec.rounds} rounds` : `${KIND_LABEL[sec.kind]}${sec.rounds > 1 ? ` · ${sec.rounds}×` : ''}`}</small></h2>
                <ol className="past-moves">{sec.moves.map((m, k) => <li key={k}>{m.name}</li>)}</ol>
              </div>
            ))}
          </div>
        </section>
        <section className="timeline" aria-label="Exactly what the timer runs">
          <h2 className="card-title">Exactly what the timer runs</h2>
          <Timeline steps={s.steps} />
        </section>
      </div>
      <StudioFooter />

      {saveTpl && sourceOf(p) && <SaveTemplateSheet from={{ ...sourceOf(p)!, title: s.title }} onClose={() => setSaveTpl(false)} />}

      {again && (
        <Sheet open onClose={() => setAgain(false)} title="Send again">
          <PublishChoice c={choice} set={setChoice} title={s.title} />
          {error && <p className="warn-text" role="alert">{error}</p>}
          <button className="btn primary block-btn big" disabled={!readyToSend(choice) || busy} data-testid="publish-again-confirm" onClick={async () => {
            setBusy(true); setError('');
            try { setDone(await republishPublication(p.id, audience!, choice.date, idemKey, choice.note.trim() || undefined)); }
            catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t send it. Try again.'); }
            finally { setBusy(false); }
          }}>
            {busy ? 'Sending…' : <>{sendLabel(choice.audType, personName, choice.classIds)}{choice.date ? ` · ${shortDay(choice.date)}` : ''}</>}
          </button>
          <p className="hint">The same workout exactly as it ran before. To change anything, use Edit a copy.</p>
        </Sheet>
      )}
    </div>
  );
}
