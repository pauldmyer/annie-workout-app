import { useState } from 'react';
import { ART_CLIENT_VISIBILITY, artStatus, reviewIsStale, type ArtStatus } from '../../shared/art-review';
import { versionOf } from '../../shared/art-registry';
import type { Exercise } from '../../shared/types';
import { saveExercise, useStore } from '../store';
import { ART, hasArt, MoveThumb, PoseArt, PoseLoop } from '../ui/Art';
import { Icon } from '../ui/icons';

// Studio → Exercises → Pictures. Every picture is a data file (shared/art/<exercise-id>.json) in one
// house style (docs/art-style.md). Annie reviews each one here: "That's my version" (approved) or
// "Needs a change" (changes requested), with a note saying what should change. Her review is saved
// with the picture's version: when Claude redraws it, it comes back here as pending.
// Moves without a picture are listed so Paul can ask Claude to draw them.

const STATUS_TEXT: Record<ArtStatus, string> = { pending: 'Waiting for your review', approved: 'Approved: that’s your version', 'changes-requested': 'You asked for a change' };
const ORDER: Record<ArtStatus, number> = { 'changes-requested': 0, pending: 1, approved: 2 };
const VISIBILITY_TEXT = {
  'all-except-changes-requested': 'Clients see every picture except the ones you marked “Needs a change”.',
  'approved-only': 'Clients see only the pictures you marked “That’s my version”.',
} as const;

const statusOf = (e: Exercise) => artStatus(e.artReview, versionOf(e.id));

export function PicturesPage() {
  const bank = useStore((s) => s.bank.filter((e) => !e.oneOff));
  const missing = bank.filter((e) => !hasArt(e.id)).sort((a, b) => a.name.localeCompare(b.name));
  const drawn = bank.filter((e) => hasArt(e.id)).sort((a, b) => ORDER[statusOf(a)] - ORDER[statusOf(b)] || a.name.localeCompare(b.name));
  const count = (s: ArtStatus) => drawn.filter((e) => statusOf(e) === s).length;
  return (
    <div className="page">
      <header className="page-head"><div><a className="back-link" href="#/studio/exercises"><Icon name="back" size={16} /> Exercises</a><h1>Pictures</h1></div></header>
      <p className="hint">Each picture shows the main version of the move in one style: dark limbs are the near side (or the side doing the work), light limbs the far side. Check the position, the grip, the stance and the depth you teach. If something’s off, tap <strong>Needs a change</strong> and say what.</p>
      <p className="hint" data-testid="art-visibility">{VISIBILITY_TEXT[ART_CLIENT_VISIBILITY]} <span className="flag">Unconfirmed</span></p>

      <section className="block" aria-labelledby="review-h">
        <h2 id="review-h" className="section-title">Review each picture <span className="muted small" data-testid="review-counts">· {count('approved')} approved · {count('pending')} waiting · {count('changes-requested')} to change</span></h2>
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
  const v = versionOf(e.id);
  const status = statusOf(e);
  const stale = reviewIsStale(e.artReview, v);
  const [note, setNote] = useState(e.artReview?.note ?? '');
  // The stored status for the picture as drawn now (a review of an older drawing counts as pending).
  const current = stale ? 'pending' : (e.artReview?.status ?? 'pending');
  const save = (s: 'pending' | 'mine' | 'change', n = note) =>
    saveExercise({ ...e, artReview: { status: s, note: n.trim() || undefined, at: new Date().toISOString(), v } });
  const mark = (s: 'mine' | 'change') => save(current === s ? 'pending' : s);
  return (
    <article className={'art-card ' + status} data-testid={`review-${e.id}`} data-status={status}>
      <h2>{e.name}</h2>
      <div className="art-frames">
        <figure className="art-live"><PoseLoop id={e.id} size={140} /><figcaption>Moving</figcaption></figure>
        <div className="art-keys">
          {art.keys.map((k, i) => (
            <figure key={i}><PoseArt id={e.id} frame={i} size={68} title={`${e.name}: ${k.label}`} /><figcaption>{k.label}</figcaption></figure>
          ))}
        </div>
      </div>
      <p className="small">{art.note}</p>
      {e.cue && <p className="small muted">Your cue: {e.cue}</p>}
      {art.reviewNotes && <p className="small muted">Note: {art.reviewNotes}</p>}
      <div className="art-review" role="group" aria-label={`Review the ${e.name} picture`}>
        <button className={'chip-btn' + (current === 'mine' ? ' on' : '')} aria-pressed={current === 'mine'} onClick={() => mark('mine')} data-testid="mine"><Icon name="check" size={14} /> That’s my version</button>
        <button className={'chip-btn' + (current === 'change' ? ' on warn' : '')} aria-pressed={current === 'change'} onClick={() => mark('change')} data-testid="change">Needs a change</button>
      </div>
      <label className="review-note-label">
        <span className="small muted">What should change?</span>
        <input className="review-note" value={note} maxLength={300} onChange={(ev) => setNote(ev.target.value)}
          onBlur={() => { if (note.trim() !== (e.artReview?.note ?? '')) save(current, note); }}
          placeholder="Grip, stance, depth…" aria-label="What should change?" data-testid="review-note" />
      </label>
      <p className={'review-state ' + status} data-testid="review-state">
        {stale ? 'Redrawn since your last review: have another look' : STATUS_TEXT[status]}
      </p>
    </article>
  );
}
