import { useState } from 'react';
import { artStatus, reviewIsStale, type ArtStatus } from '../../shared/art-review';
import { ART, isBlockArt, versionOf } from '../../shared/art-registry';
import type { ArtReview, Exercise } from '../../shared/types';
import { saveArtReview, saveExercise, useStore } from '../store';
import { hasArt, MoveThumb, PoseArt, PoseLoop } from '../ui/Art';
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
/** Pictures for timer block items (Run, Farmer Carry): reviewed here too, stored on their own. */
const BLOCK_ART = [...ART.values()].filter((a) => isBlockArt(a.exerciseId)).sort((a, b) => a.label.localeCompare(b.label));

export function PicturesPage() {
  const bank = useStore((s) => s.bank.filter((e) => !e.oneOff));
  const missing = bank.filter((e) => !hasArt(e.id)).sort((a, b) => a.name.localeCompare(b.name));
  const drawn = bank.filter((e) => hasArt(e.id)).sort((a, b) => ORDER[statusOf(a)] - ORDER[statusOf(b)] || a.name.localeCompare(b.name));
  const blockReviews = useStore((s) => s.blockReviews);
  const statuses = [...drawn.map(statusOf), ...BLOCK_ART.map((a) => artStatus(blockReviews[a.exerciseId], versionOf(a.exerciseId)))];
  const count = (s: ArtStatus) => statuses.filter((x) => x === s).length;
  const visibility = useStore((s) => s.app.artVisibility);
  return (
    <div className="page">
      <header className="page-head"><div><a className="back-link" href="#/studio/exercises"><Icon name="back" size={16} /> Exercises</a><h1>Pictures</h1></div></header>
      <p className="hint">Each picture shows the main version of the move in one style: dark limbs are the side doing the work, light limbs the other side (from the side, the far side is light). When both sides do the same thing face-on, like jumping jacks, both are dark. Check the position, the grip, the stance and the depth you teach. If something’s off, tap <strong>Needs a change</strong> and say what.</p>
      <p className="hint" data-testid="art-visibility">{VISIBILITY_TEXT[visibility]} <a href="#/studio/settings">Change in Settings</a></p>

      <section className="block" aria-labelledby="review-h">
        <h2 id="review-h" className="section-title">Review each picture <span className="muted small" data-testid="review-counts">· {count('approved')} approved · {count('pending')} waiting · {count('changes-requested')} to change</span></h2>
        <div className="art-grid">
          {drawn.map((e) => <ReviewCard key={e.id} id={e.id} name={e.name} cue={e.cue} review={e.artReview} onSave={(r) => saveExercise({ ...e, artReview: r })} />)}
        </div>
      </section>

      {BLOCK_ART.length > 0 && (
        <section className="block" aria-labelledby="blocks-h">
          <h2 id="blocks-h" className="section-title">Timer items <span className="muted small">· between sets and to finish</span></h2>
          <p className="hint">These show in the timer for items like Run and Farmer Carry. The Plank at the end uses your Forearm Plank Hold picture. Cardio and the stretches have none: the cardio move changes each time, and the stretches wait for their names.</p>
          <div className="art-grid">
            {BLOCK_ART.map((a) => <ReviewCard key={a.exerciseId} id={a.exerciseId} name={a.label} review={blockReviews[a.exerciseId]} onSave={(r) => saveArtReview(a.exerciseId, r)} />)}
          </div>
        </section>
      )}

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

function ReviewCard({ id, name, cue, review, onSave }: { id: string; name: string; cue?: string; review?: ArtReview; onSave: (r: ArtReview) => void }) {
  const art = ART.get(id)!;
  const v = versionOf(id);
  const status = artStatus(review, v);
  const stale = reviewIsStale(review, v);
  const [note, setNote] = useState(review?.note ?? '');
  // The stored status for the picture as drawn now (a review of an older drawing counts as pending).
  const current = stale ? 'pending' : (review?.status ?? 'pending');
  const save = (s: 'pending' | 'mine' | 'change', n = note) =>
    onSave({ status: s, note: n.trim() || undefined, at: new Date().toISOString(), v });
  const mark = (s: 'mine' | 'change') => save(current === s ? 'pending' : s);
  return (
    <article className={'art-card ' + status} data-testid={`review-${id}`} data-status={status}>
      <h2>{name}</h2>
      <div className="art-frames">
        <figure className="art-live"><PoseLoop id={id} size={140} /><figcaption>Moving</figcaption></figure>
        <div className="art-keys">
          {art.keys.map((k, i) => (
            <figure key={i}><PoseArt id={id} frame={i} size={68} title={`${name}: ${k.label}`} /><figcaption>{k.label}</figcaption></figure>
          ))}
        </div>
      </div>
      <p className="small">{art.note}</p>
      {cue && <p className="small muted">Your cue: {cue}</p>}
      {art.reviewNotes && <p className="small muted">Note: {art.reviewNotes}</p>}
      <div className="art-review" role="group" aria-label={`Review the ${name} picture`}>
        <button className={'chip-btn' + (current === 'mine' ? ' on' : '')} aria-pressed={current === 'mine'} onClick={() => mark('mine')} data-testid="mine"><Icon name="check" size={14} /> That’s my version</button>
        <button className={'chip-btn' + (current === 'change' ? ' on warn' : '')} aria-pressed={current === 'change'} onClick={() => mark('change')} data-testid="change">Needs a change</button>
      </div>
      <label className="review-note-label">
        <span className="small muted">What should change?</span>
        <input className="review-note" value={note} maxLength={300} onChange={(ev) => setNote(ev.target.value)}
          onBlur={() => { if (note.trim() !== (review?.note ?? '')) save(current, note); }}
          placeholder="Grip, stance, depth…" aria-label="What should change?" data-testid="review-note" />
      </label>
      <p className={'review-state ' + status} data-testid="review-state">
        {stale ? 'Redrawn since your last review: have another look' : STATUS_TEXT[status]}
      </p>
    </article>
  );
}
