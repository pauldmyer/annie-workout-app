import { useEffect, useMemo, useState } from 'react';
import { go } from '../App';
import { StudioFooter } from './StudioFrame';
import { compile, equipmentOf, fmt, fmtLong, groupsOf, movesText, roundText, total } from '../../shared/compile';
import { uid } from '../../shared/templates';
import { TIMER_DEFAULTS } from '../../shared/template-defaults';
import type { Publication, Step } from '../../shared/types';
import { dayLabel, publish, setViewer, useStore } from '../store';
import { audienceOf, PublishChoice, readyToSend, sendLabel, shortDay, usePublishChoice } from './PublishChoice';
import { loadManifest } from '../timer/voice';
import { clipIdFor, LEAD_IN_ID, withBuiltins, type ClipManifest } from '../timer/voice-clips';
import { Icon } from '../ui/icons';
import { hasStations } from '../player/stations';
import { classLabel } from '../../shared/classes';
import { missingMoves } from '../../shared/claude-link';
import { clearSendPlan, sendPlanFor } from './FromClaude';

export function PublishPage({ id }: { id: string }) {
  const w = useStore((s) => s.workouts.find((x) => x.id === id));
  const bank = useStore((s) => s.bank);
  const clients = useStore((s) => s.clients);
  const classes = useStore((s) => s.admin?.settings.classes);
  const byId = useMemo(() => new Map(bank.map((e) => [e.id, e])), [bank]);
  // A workout from Claude's link starts with the class (or person) and day it asked for; she can change both.
  const [plan] = useState(() => sendPlanFor(id));
  const [choice, setChoice] = usePublishChoice(plan?.date, plan?.audience);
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
  const unnamed = work.filter((s) => !clipIdFor(s, manifest)).map((s) => s.name);
  const missing = missingMoves(w, byId);

  if (done) {
    return (
      <main className="center-page">
        <div className="done-card" role="status">
          <span className="done-icon"><Icon name="check" size={28} /></span>
          <h1>Sent</h1>
          <p><strong>{done.snapshot.title}</strong></p>
          <p className="muted">{done.audience.type === 'class' ? (classes && classes.length > 1 ? classLabel(classes, done.audience) : 'Whole class') : personName} · {dayLabel(done.date)} · {fmtLong(done.snapshot.totalSeconds)}</p>
          <p className="hint">It now appears in the app under {done.audience.type === 'class' ? 'Today' : '“Just for you”'}. No email or push notification is sent.</p>
          <div className="stack">
            <a className="btn primary" href={`#/tv/${done.id}`}><Icon name="tv" size={18} /> Run on TV</a>
            <a className="btn" href={`#/play/${done.id}`} data-testid="sent-do"><Icon name="play" size={18} /> Do this workout</a>
            <a className="btn" href={`#/studio/schedule/${done.date}`} data-testid="see-schedule"><Icon name="calendar" size={18} /> See it in Schedule</a>
            {hasStations(done.snapshot) && <a className="btn" href={`#/studio/signs/${done.id}`} data-testid="sent-print-signs"><Icon name="list" size={18} /> Print station signs</a>}
            {import.meta.env.DEV && <button className="btn" onClick={() => { const cid = done.audience.type === 'person' ? done.audience.clientId : 'c_jordan'; void setViewer({ role: 'client', clientId: cid }).then(() => go('/today')); }}><Icon name="eye" size={18} /> See it as a client (dev)</button>}
            <a className="btn ghost" href="#/studio">Back to Build</a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="publish">
      <header className="editor-bar">
        <button className="icon-btn" onClick={() => go(`/studio/w/${w.id}`)} aria-label="Back to editing"><Icon name="back" /></button>
        <div className="editor-title"><strong className="title-text">Preview &amp; send</strong><span className="muted small">{w.title}</span></div>
      </header>
      <div className="publish-grid">
        <section className="publish-side" aria-label="Send">
          <div className="card">
            <p className="kicker">{w.kicker ?? 'Workout'}</p>
            <h1 className="serif">{w.title}</h1>
            <p className="meta-line"><span><strong>{fmt(secs)}</strong> total · {movesText(steps)} · {equipmentOf(w, byId).join(', ')}</span></p>
            <p className="muted small">{groupsOf(w, byId).join(' · ')}</p>
          </div>

          <div className="card">
            <PublishChoice c={choice} set={setChoice} title={w.title} workoutId={w.id} />
            {error && <p className="warn-text" role="alert">{error}</p>}
            {missing.length > 0 && (
              <p className="warn-text" role="alert" data-testid="publish-missing">
                {missing.length === 1 ? `“${missing[0]!.name}” isn’t in your exercises.` : `${missing.length} moves aren’t in your exercises.`} <a href={`#/studio/w/${w.id}`}>Pick {missing.length === 1 ? 'a move' : 'moves'} for {missing.length === 1 ? 'it' : 'them'}</a> before you send.
              </p>
            )}
            <button className="btn primary block-btn big" disabled={!readyToSend(choice) || busy || missing.length > 0} onClick={async () => {
              setBusy(true); setError('');
              try { const p = await publish(w.id, audience!, date, idemKey, note.trim() || undefined); clearSendPlan(w.id); setDone(p); } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t send it. Try again.'); } finally { setBusy(false); }
            }} data-testid="publish">
              {busy ? 'Sending…' : <>{sendLabel(audType, personName, choice.classIds)}{date ? ` · ${shortDay(date)}` : ''}</>}
            </button>
            <p className="hint">Changes after you send it won’t affect anyone mid-workout.</p>
          </div>

          {/* Only when a move has no recorded name (the voice check page lists them for whoever records them). */}
          {unnamed.length > 0 && <p className="hint voice-missing" data-testid="voice-summary" title={unnamed.join(', ')}>{unnamed.length} {unnamed.length === 1 ? 'move' : 'moves'} will say just “Start”.</p>}
          {import.meta.env.DEV && !manifest.clips[LEAD_IN_ID] && <p className="hint" data-testid="lead-in-missing">Dev: “Starting in ten seconds.” isn’t recorded yet.</p>}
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
