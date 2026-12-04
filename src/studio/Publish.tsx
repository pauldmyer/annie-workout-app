import { useMemo, useState } from 'react';
import { go, StudioFooter } from '../App';
import { compile, equipmentOf, fmt, fmtLong, groupsOf, roundText, total } from '../../shared/compile';
import { uid } from '../../shared/templates';
import type { Audience, Publication, Step } from '../../shared/types';
import { dayLabel, localDate, nextClassDay, publish, setViewer, useStore } from '../store';
import { hasNamedClip, recordedNames } from '../timer/voice';
import { Icon } from '../ui/icons';

export function PublishPage({ id }: { id: string }) {
  const w = useStore((s) => s.workouts.find((x) => x.id === id));
  const bank = useStore((s) => s.bank);
  const clients = useStore((s) => s.clients);
  const pubs = useStore((s) => s.publications);
  const byId = useMemo(() => new Map(bank.map((e) => [e.id, e])), [bank]);
  const today = localDate();
  const [audType, setAudType] = useState<'class' | 'person'>('class');
  const [person, setPerson] = useState('');
  const [date, setDate] = useState(nextClassDay(today));
  const [note, setNote] = useState('');
  // One key per visit to this page: a double tap or a retry publishes once.
  const [idemKey] = useState(() => uid('idem'));
  const [done, setDone] = useState<Publication | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!w) return null;

  const steps = compile(w, byId);
  const secs = total(steps);
  const joined = clients.filter((c) => c.status !== 'expired');
  const audience: Audience | null = audType === 'class' ? { type: 'class' } : person ? { type: 'person', clientId: person } : null;
  const personName = clients.find((c) => c.id === person)?.name;
  const who = audType === 'class' ? 'Whole class' : personName ?? 'one person';
  const sameDay = pubs.find((p) => p.status === 'live' && p.audience.type === 'class' && p.date === date && p.workoutId !== w.id);
  const workNames = [...new Set(steps.filter((s) => s.kind === 'work').map((s) => s.name))];
  const named = workNames.filter(hasNamedClip);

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
            <h2 className="card-title">Who gets it</h2>
            <div className="seg two" role="radiogroup" aria-label="Audience">
              <button role="radio" aria-checked={audType === 'class'} className={audType === 'class' ? 'on' : ''} onClick={() => setAudType('class')}><Icon name="users" size={18} /><span>Whole class</span><small>{joined.length} people</small></button>
              <button role="radio" aria-checked={audType === 'person'} className={audType === 'person' ? 'on' : ''} onClick={() => setAudType('person')}><Icon name="user" size={18} /><span>One person</span><small>Private</small></button>
            </div>
            {audType === 'person' && (
              <label className="field"><span>Person</span>
                <select value={person} onChange={(e) => setPerson(e.target.value)} data-testid="person-select">
                  <option value="">Choose…</option>
                  {joined.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status === 'invited' ? ' (invited)' : ''}</option>)}
                </select>
              </label>
            )}
            {audType === 'person' && <p className="hint">Shows only to them, under “Just for you”. It doesn’t replace the class workout.</p>}

            <h2 className="card-title">Which day</h2>
            <div className="filter-row wrap">
              <button className={'chip-btn' + (date === today ? ' on' : '')} onClick={() => setDate(today)}>{dayLabel(today)}</button>
              <button className={'chip-btn' + (date === nextClassDay(today) ? ' on' : '')} onClick={() => setDate(nextClassDay(today))}>{dayLabel(nextClassDay(today))}</button>
              <label className="chip-btn date"><Icon name="calendar" size={14} /><input type="date" value={date} min={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Pick a date" /></label>
            </div>
            {audType === 'class' && sameDay && <p className="warn-text small">“{sameDay.snapshot.title}” is already the class workout for this day. Both will show; unpublish one from Workouts if needed.</p>}

            <label className="field"><span>Note to {audType === 'class' ? 'the class' : personName ?? 'them'} (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Grab a kettlebell today." /></label>

            <p className="confirm-line" data-testid="confirm-line"><strong>{who}</strong> will see <strong>{w.title}</strong> for <strong>{dayLabel(date)}</strong>.</p>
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
            <p className="small">{named.length} of {workNames.length} moves have their own recorded “Start …” cue{named.length ? ` (${named.join(', ')})` : ''}. The rest open with the approved recorded “Start.” — never a browser voice.</p>
            <p className="hint">Recorded names available: {recordedNames().join(', ') || '—'}. New names can be rendered in the same voice (docs/timing-rules.md §Voice).</p>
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

export function Timeline({ steps }: { steps: Step[] }) {
  let t = 0;
  let lastHeader = '';
  const rows: React.ReactNode[] = [];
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
