import { useState } from 'react';
import { CATEGORIES, searchBank } from '../../shared/bank';
import { equipmentText } from '../../shared/compile';
import type { Category, Exercise } from '../../shared/types';
import { saveExercise, useStore } from '../store';
import { hasArt, MoveThumb, PoseLoop } from '../ui/Art';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';
import { FavStar, NewMoveForm } from './Picker';
import type { LinkExercise } from '../../shared/claude-link';

/** "Biceps · Dumbbells": the category, the main muscle unless it only repeats the category, and the equipment. */
export function bankLine(e: Exercise): string {
  const parts = [e.category, e.primaryMuscle ?? e.focus, equipmentText(e)].filter((x): x is string => !!x);
  return parts.filter((x, i) => parts.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).join(' · ');
}

/** `fromClaude`: an "Open in app" link for a new exercise (src/studio/FromClaude.tsx) opens the new-move form filled in. */
export function BankPage({ fromClaude }: { fromClaude?: { prefill: LinkExercise; same?: Exercise } } = {}) {
  const bank = useStore((s) => s.bank.filter((e) => !e.oneOff));
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Category | 'all'>('all');
  const [open, setOpen] = useState<Exercise | null>(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(!!fromClaude);
  // Saved or closed: back to the plain Exercises address, so reopening the page doesn't reopen the form.
  const doneCreating = () => { setCreating(false); if (fromClaude) location.replace('#/studio/exercises'); };
  const list = searchBank(bank.filter((e) => q.trim() || group === 'all' || e.category === group), q);
  const missingCue = bank.filter((e) => !e.cue).length;
  return (
    <div className="page">
      <header className="page-head">
        <div><p className="kicker">Your studio</p><h1>Exercises</h1></div>
        <button className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> New move</button>
      </header>
      <a className="info-card" href="#/studio/art" data-testid="pictures-card">
        <span><span className="info-kicker">Pictures</span><span className="muted">{bank.filter((e) => hasArt(e.id)).length} moves have a picture{bank.some((e) => !hasArt(e.id)) ? ` · ${bank.filter((e) => !hasArt(e.id)).length} still need one` : ''} · review each one</span></span>
        <Icon name="chevron" />
      </a>
      <p className="hint">{bank.length} of your moves{missingCue ? ` · ${missingCue} still need a coaching cue` : ''}. Star your favourites to find them first when you add moves.</p>
      <div className="search">
        <Icon name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, alias, muscle, equipment" aria-label="Search exercises" />
      </div>
      <div className="filter-row">
        <button className={'chip-btn' + (group === 'all' ? ' on' : '')} onClick={() => setGroup('all')}>All</button>
        {CATEGORIES.map((g) => <button key={g} className={'chip-btn' + (group === g ? ' on' : '')} aria-pressed={group === g} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      <ul className="list-card">
        {list.map((e) => (
          <li key={e.id} className="pick-item">
            <button className="pick-row" onClick={() => { setOpen(e); setEditing(false); }} data-testid="bank-row">
              <MoveThumb e={e} size={40} />
              <span className="move-text"><strong>{e.name}</strong><span className="muted small">{bankLine(e)}</span></span>
              {e.flag && <span className="tag warn" title={e.flag}>Not in spreadsheet</span>}
              {!e.cue && <span className="tag warn">Cue needed</span>}
              {e.custom && <span className="tag">Yours</span>}
            </button>
            <FavStar e={e} />
          </li>
        ))}
      </ul>
      {open && (
        <Sheet open onClose={() => setOpen(null)} title={editing ? `Edit ${open.name}` : open.name}>
          {editing ? (
            <NewMoveForm existing={open} onCancel={() => setEditing(false)} onSaved={(e) => { setOpen(e); setEditing(false); }} />
          ) : (
            <div className="ex-detail">
              {hasArt(open.id) && (
                <div className="ex-art">
                  <PoseLoop id={open.id} size={150} />
                  <label className="switch-row">
                    <input type="checkbox" role="switch" checked={open.showArt !== false} data-testid="bank-show-art"
                      onChange={(ev) => { const next = { ...open, showArt: ev.target.checked }; saveExercise(next); setOpen(next); }} />
                    <span>Show this picture in workouts<small className="muted"> · new workouts start with this</small></span>
                  </label>
                </div>
              )}
              <p className="muted small">{open.focus}</p>
              {open.cue ? <p className="cue">“{open.cue}”</p> : <p className="warn-text">No coaching cue yet.</p>}
              <dl className="facts">
                {open.flag && <><dt>Note</dt><dd className="warn-text">{open.flag}</dd></>}
                <dt>Category</dt><dd>{open.category ?? <span className="muted">—</span>}</dd>
                <dt>Muscles</dt><dd>{[open.primaryMuscle, ...(open.secondaryMuscles ?? [])].filter(Boolean).join(', ') || open.groups.join(', ')}</dd>
                <dt>Equipment</dt><dd>{equipmentText(open)}</dd>
                {open.aliases.length > 0 && <><dt>Also called</dt><dd>{open.aliases.join(', ')}</dd></>}
                <dt>Easier</dt><dd>{open.easier ?? <span className="muted">—</span>}</dd>
                <dt>Harder</dt><dd>{open.harder ?? <span className="muted">—</span>}</dd>
                <dt>Demo video</dt><dd>{open.demoUrl ? <a href={open.demoUrl} target="_blank" rel="noreferrer">{open.demoUrl}</a> : <span className="muted">—</span>}</dd>
                {open.switchNote && <><dt>Sides</dt><dd>{open.switchNote}</dd></>}
              </dl>
              <button className="btn" onClick={() => setEditing(true)}>Edit</button>
            </div>
          )}
        </Sheet>
      )}
      {creating && (
        <Sheet open onClose={doneCreating} title={fromClaude ? 'New move from Claude' : 'New move'}>
          <NewMoveForm prefill={fromClaude?.prefill} same={fromClaude?.same} onCancel={doneCreating} onSaved={doneCreating} />
        </Sheet>
      )}
    </div>
  );
}
