import { useState } from 'react';
import type { Exercise } from '../../shared/types';
import { saveExercise, useStore } from '../store';
import { ART, hasArt, MoveThumb, PoseArt } from '../ui/Art';
import { Icon } from '../ui/icons';

// Studio → Exercises → Pictures. Every picture is a data file (shared/art/<exercise-id>.json).
// Annie reviews each one here ("That's my version" / "Needs a change"); moves without a picture
// are listed so Paul can ask Claude to draw them, and keep their muscle-group monogram meanwhile.

export function PicturesPage() {
  const bank = useStore((s) => s.bank.filter((e) => !e.oneOff));
  const missing = bank.filter((e) => !hasArt(e.id)).sort((a, b) => a.name.localeCompare(b.name));
  const drawn = bank.filter((e) => hasArt(e.id)).sort((a, b) => a.name.localeCompare(b.name));
  const reviewed = drawn.filter((e) => e.artReview).length;
  return (
    <div className="page">
      <header className="page-head"><div><a className="back-link" href="#/studio/exercises"><Icon name="back" size={16} /> Exercises</a><h1>Pictures</h1></div></header>
      <p className="hint">Each picture shows the move from the side, start → end, on one grid: dark near-side limbs, sage far-side limbs. Check that each one shows the movement and the variant you teach (grip, stance, depth).</p>

      <section className="block" aria-labelledby="review-h">
        <h2 id="review-h" className="section-title">Review each picture <span className="muted small">· {reviewed} of {drawn.length} reviewed</span></h2>
        <div className="art-grid">
          {drawn.map((e) => <ReviewCard key={e.id} e={e} />)}
        </div>
      </section>

      <section className="block" aria-labelledby="missing-h">
        <h2 id="missing-h" className="section-title">No picture yet <span className="muted small">· {missing.length}</span></h2>
        <p className="hint">These show a muscle-group letter for now. To add pictures, Paul asks Claude: “Annie added new exercises without pictures, add pictures.”</p>
        <ul className="pic-grid" data-testid="needs-picture">
          {missing.map((e) => (
            <li key={e.id} className="pic-missing"><MoveThumb e={e} size={36} /><span>{e.name}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ReviewCard({ e }: { e: Exercise }) {
  const art = ART.get(e.id)!;
  const status = e.artReview?.status;
  const [note, setNote] = useState(e.artReview?.note ?? '');
  const mark = (s: 'mine' | 'change') =>
    saveExercise({ ...e, artReview: status === s ? undefined : { status: s, note: s === 'change' ? note.trim() || undefined : undefined, at: new Date().toISOString() } });
  return (
    <article className="art-card" data-testid={`review-${e.id}`}>
      <h2>{e.name}</h2>
      <div className="art-frames">
        <figure><PoseArt id={e.id} phase="start" size={130} title={`${e.name}, start position`} /><figcaption>Start</figcaption></figure>
        <Icon name="chevron" size={18} className="muted" />
        <figure><PoseArt id={e.id} phase="end" size={130} title={`${e.name}, end position`} /><figcaption>End</figcaption></figure>
      </div>
      <p className="small">{art.note}</p>
      <div className="art-review" role="group" aria-label={`Review the ${e.name} picture`}>
        <button className={'chip-btn' + (status === 'mine' ? ' on' : '')} aria-pressed={status === 'mine'} onClick={() => mark('mine')} data-testid="mine"><Icon name="check" size={14} /> That’s my version</button>
        <button className={'chip-btn' + (status === 'change' ? ' on warn' : '')} aria-pressed={status === 'change'} onClick={() => mark('change')} data-testid="change">Needs a change</button>
      </div>
      {status === 'change' && (
        <input className="review-note" value={note} onChange={(ev) => setNote(ev.target.value)} onBlur={() => saveExercise({ ...e, artReview: { status: 'change', note: note.trim() || undefined, at: new Date().toISOString() } })} placeholder="What should change? (grip, stance, depth…)" aria-label="What should change" />
      )}
      {status && <p className={'review-state ' + status}>{status === 'mine' ? 'Approved by Annie' : 'Annie asked for a change'}</p>}
    </article>
  );
}
