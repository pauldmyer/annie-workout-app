import { useEffect, useMemo, useState } from 'react';
import { go } from '../App';
import { StudioFooter } from './StudioFrame';
import { compile, equipmentOf, fmt, fmtLong, groupsOf, roundText, total } from '../../shared/compile';
import { uid } from '../../shared/templates';
import { TIMER_DEFAULTS } from '../../shared/template-defaults';
import type { Publication, Step } from '../../shared/types';
import { dayLabel, publish, setViewer, useStore } from '../store';
import { audienceOf, PublishChoice, usePublishChoice } from './PublishChoice';
import { loadManifest } from '../timer/voice';
import { clipIdFor, LEAD_IN_ID, withBuiltins, type ClipManifest } from '../timer/voice-clips';
import { Icon } from '../ui/icons';

export function PublishPage({ id }: { id: string }) {
  const w = useStore((s) => s.workouts.find((x) => x.id === id));
  const bank = useStore((s) => s.bank);
  const clients = useStore((s) => s.clients);
  const byId = useMemo(() => new Map(bank.map((e) => [e.id, e])), [bank]);
  const [choice, setChoice] = usePublishChoice();
  const { audType, person, date, note } = choice;
  // One key per visit to this page: a double tap or a retry publishes once.
  const [idemKey] = useState(() => uid('idem'));
  const [done, setDone] = useState<Publication | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!w) return null;

  const steps = compile(w, byId);
  const secs = total(steps);
  const audience = audienceOf(choice);
  const personName = clients.find((c) => c.id === person)?.name;
  const manifest = useClipManifest();
  const work = [...new Map(steps.filter((s) => s.kind === 'work').map((s) => [s.exerciseId ?? s.name, s])).values()];
  const named = work.filter((s) => clipIdFor(s, manifest));
  const unnamed = work.filter((s) => !clipIdFor(s, manifest)).map((s) => s.name);

  if (done) {
    return (
      <main className="center-page">
        <div className="done-card" role="status">
          <span className="done-icon"><Icon name="check" size={28} /></span>
          <h1>Published</h1>
          <p><strong>{done.snapshot.title}</strong> · v{done.version}</p>
          <p className="muted">{done.audience.type === 'class' ? 'Whole class' : personName} · {dayLabel(done.date)} · {fmtLong(done.snapshot.totalSeconds)}</p>
          <p className="hint">It now appears in the app under {done.audience.type === 'class' ? 'Today' : '“Just for you”'}. No email or push notification is sent.</p>
          <div className="stack">
            <a className="btn primary" href={`#/tv/${done.id}`}><Icon name="tv" size={18} /> Run on TV</a>
            <a className="btn" href={`#/studio/schedule/${done.date}`} data-testid="see-schedule"><Icon name="calendar" size={18} /> See it in Schedule</a>
            {import.meta.env.DEV && <button className="btn" onClick={() => { const cid = done.audience.type === 'person' ? done.audience.clientId : 'c_jordan'; void setViewer({ role: 'client', clientId: cid }).then(() => go('/today')); }}><Icon name="eye" size={18} /> See it as a client (dev)</button>}
            <a className="btn ghost" href="#/studio">Back to workouts</a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="publish">
      <header className="editor-bar">
        <button className="icon-btn" onClick={() => go(`/studio/w/${w.id}`)} aria-label="Back to editing"><Icon name="back" /></button>
        <div className="editor-title"><strong className="title-text">Preview &amp; publish</strong><span className="muted small">{w.title}</span></div>
      </header>
      <div className="publish-grid">
        <section className="publish-side" aria-label="Publish">
          <div className="card">
            <p className="kicker">{w.kicker ?? 'Workout'}</p>
            <h1 className="serif">{w.title}</h1>
            <p className="meta-line"><span><strong>{fmt(secs)}</strong> total · {steps.filter((s) => s.kind === 'work').length} intervals · {equipmentOf(w, byId).join(', ')}</span></p>
            <p className="muted small">{groupsOf(w, byId).join(' · ')}</p>
          </div>

          <div className="card">
            <PublishChoice c={choice} set={setChoice} title={w.title} workoutId={w.id} />
            {error && <p className="warn-text" role="alert">{error}</p>}
            <button className="btn primary block-btn big" disabled={!audience || busy} onClick={async () => {
              setBusy(true); setError('');
              try { setDone(await publish(w.id, audience!, date, idemKey, note.trim() || undefined)); } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t publish. Try again.'); } finally { setBusy(false); }
            }} data-testid="publish">
              {busy ? 'Publishing…' : <>Publish to {audType === 'class' ? 'whole class' : personName ?? '…'}</>}
            </button>
            <p className="hint">Publishing saves a frozen copy. Later edits become a new version; anyone mid-workout keeps the copy they started.</p>
          </div>

          <div className="card subtle">
            <h2 className="card-title">Voice</h2>
            <p className="small" data-testid="voice-summary">{named.length} of {work.length} moves say their own name (“Start goblet squat.”).{unnamed.length ? ` These open with the recorded “Start.”: ${unnamed.join(', ')}.` : ''} Never a browser voice.</p>
            {!manifest.clips[LEAD_IN_ID] && <p className="hint" data-testid="lead-in-missing">“Starting in ten seconds.” isn’t recorded yet: the lead-in counts down without it.</p>}
            <p className="hint">New names are recorded in the same voice with tools/render-names.py (docs/timing-rules.md §Voice).</p>
          </div>
        </section>

        <section className="timeline" aria-label="Exactly what the timer will run">
          <h2 className="card-title">Exactly what the timer runs</h2>
          <Timeline steps={steps} />
        </section>
      </div>
      <StudioFooter />
    </div>
  );
}

/** The name-clip manifest (with the built-in clips), loaded once. */
function useClipManifest(): ClipManifest {
  const [m, setM] = useState<ClipManifest>(() => withBuiltins(null));
  useEffect(() => { let live = true; void loadManifest().then((x) => { if (live) setM(x); }); return () => { live = false; }; }, []);
  return m;
}

export function Timeline({ steps }: { steps: Step[] }) {
  let t = 0;
  let lastHeader = '';
  const rows: React.ReactNode[] = [];
  // The lead-in runs before the workout and is not part of its time.
  if (TIMER_DEFAULTS.leadIn.enabled && steps.length) {
    rows.push(
      <li key="lead" className="tl-row lead" data-testid="tl-lead">
        <span className="tl-at tnum">—</span>
        <span className="tl-name">Get ready <small>· “Starting in {TIMER_DEFAULTS.leadIn.countSeconds} seconds” (not counted)</small></span>
        <span className="tl-len tnum">{fmt(TIMER_DEFAULTS.leadIn.countSeconds)}</span>
      </li>,
    );
  }
  steps.forEach((s, i) => {
    const header = s.block ?? `${s.sectionName}${s.rounds > 1 || s.roundLabel ? ` · ${roundText(s)}` : ''}`;
    if (header !== lastHeader && !(s.kind === 'rest' && !s.block)) {
      rows.push(<li key={'h' + i} className="tl-head">{header}</li>);
      lastHeader = header;
    }
    rows.push(
      <li key={i} className={'tl-row ' + s.kind + (s.block ? ' block' : '')}>
        <span className="tl-at tnum">{fmt(t)}</span>
        <span className="tl-name">{s.station ? <small className="tl-station">Station {s.station} · </small> : null}{s.name}{s.sideNote && <small> · {s.sideNote}</small>}</span>
        <span className="tl-len tnum">{fmt(s.seconds)}</span>
      </li>,
    );
    t += s.seconds;
  });
  rows.push(<li key="end" className="tl-row end"><span className="tl-at tnum">{fmt(t)}</span><span className="tl-name">Done · “You are all done.”</span><span /></li>);
  return <ol className="tl">{rows}</ol>;
}
