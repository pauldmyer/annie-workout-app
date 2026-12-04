import { go } from '../App';
import { fmtLong } from '../../shared/compile';
import { blankWorkout, CIRCUITS, formatA, formatB } from '../../shared/templates';
import { createWorkout, dayLabel, localDate, unpublish, useStore } from '../store';
import { Icon } from '../ui/icons';
import type { Workout } from '../../shared/types';

function start(w: Workout) {
  const id = createWorkout(w);
  go(`/studio/w/${id}`);
}

export function StudioHome() {
  const pubs = useStore((s) => s.publications);
  const workouts = useStore((s) => s.workouts);
  const clients = useStore((s) => s.clients);
  const today = localDate();
  const live = pubs.filter((p) => p.status === 'live' && p.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.publishedAt.localeCompare(b.publishedAt));
  const drafts = workouts.filter((w) => w.dirty);
  const who = (p: (typeof pubs)[number]) => (p.audience.type === 'class' ? 'Whole class' : clients.find((c) => c.id === (p.audience as { clientId: string }).clientId)?.name ?? 'One person');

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
        <p className="hint">Copy a circuit, swap a few moves, preview, publish.</p>
        <div className="circuit-grid">
          {CIRCUITS.map((c) => (
            <button key={c.key} className="circuit-card" onClick={() => start(c.build())} data-testid={`copy-${c.key}`}>
              <span className="circuit-num">{c.number ? `#${c.number}` : c.date}</span>
              <span className="circuit-title">{c.title}</span>
              <span className="circuit-meta">{c.shape}</span>
              <span className="circuit-cta"><Icon name="copy" size={16} /> Copy &amp; edit</span>
            </button>
          ))}
        </div>
        <div className="start-row">
          <button className="btn" onClick={() => start(formatA())}><strong>Format A</strong><span>4 × 4 · 2× through</span></button>
          <button className="btn" onClick={() => start(formatB())}><strong>Format B</strong><span>4 × 3 · 3× through, core 2×</span></button>
          <button className="btn ghost" onClick={() => start(blankWorkout())}><Icon name="plus" size={18} /> Blank</button>
        </div>
      </section>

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
                <a className="btn small ghost" href={`#/studio/w/${p.workoutId}`}>Edit</a>
                <button className="btn small ghost danger" onClick={() => { if (confirm(`Unpublish “${p.snapshot.title}” for ${who(p)}? Anyone already running it keeps going.`)) unpublish(p.id); }}>Unpublish</button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="drafts-h" className="block">
        <h2 id="drafts-h" className="section-title">Drafts</h2>
        {drafts.length === 0 && <p className="hint">No drafts. Drafts sync to Annie’s other devices in the real app.</p>}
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
