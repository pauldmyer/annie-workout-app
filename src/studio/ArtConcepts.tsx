import { useState } from 'react';
import type { ArtId } from '../../shared/types';
import { POSES, PoseArt } from '../ui/Art';
import { Icon } from '../ui/icons';

export function ArtConcepts() {
  const [ok, setOk] = useState<Record<string, 'yes' | 'change' | undefined>>(() => { try { return JSON.parse(localStorage.getItem('art-review') ?? '{}'); } catch { return {}; } });
  const mark = (id: string, v: 'yes' | 'change') => { const next = { ...ok, [id]: ok[id] === v ? undefined : v }; setOk(next); try { localStorage.setItem('art-review', JSON.stringify(next)); } catch { /* */ } };
  return (
    <div className="page">
      <header className="page-head"><div><a className="back-link" href="#/studio/exercises"><Icon name="back" size={16} /> Exercises</a><h1>Movement illustrations</h1></div></header>
      <p className="hint">Six original concepts, drawn for this app on one grid: side view, start → end, dark near-side limbs, sage far-side limbs. Before we draw the other {'~'}45 moves, Annie checks that each one shows the movement and the variant she teaches (grip, stance, depth).</p>
      <div className="art-grid">
        {(Object.keys(POSES) as ArtId[]).map((id) => (
          <article key={id} className="art-card">
            <h2>{POSES[id].label}</h2>
            <div className="art-frames">
              <figure><PoseArt id={id} phase="start" size={130} title={`${POSES[id].label}, start position`} /><figcaption>Start</figcaption></figure>
              <Icon name="chevron" size={18} className="muted" />
              <figure><PoseArt id={id} phase="end" size={130} title={`${POSES[id].label}, end position`} /><figcaption>End</figcaption></figure>
            </div>
            <p className="small">{POSES[id].note}</p>
            <div className="art-review">
              <button className={'chip-btn' + (ok[id] === 'yes' ? ' on' : '')} onClick={() => mark(id, 'yes')}><Icon name="check" size={14} /> That’s my version</button>
              <button className={'chip-btn' + (ok[id] === 'change' ? ' on warn' : '')} onClick={() => mark(id, 'change')}>Needs a change</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
