import { fmt } from '../../shared/compile';
import { uid } from '../../shared/templates';
import type { Block, BlockItem, Exercise } from '../../shared/types';
import { Icon } from '../ui/icons';

/**
 * The items of a timed block (warm-up, between sets, between rounds, stretches): rename, work/rest,
 * time, move up/down, delete, and add one of Annie's exercises or a plain item. Used by the builder's
 * block sheet and by Settings → Admin → Warm-up & stretches (the defaults for new workouts).
 */
export function RoutineItems({ block, bank, setItems, onDelete, addSeconds = 30, addMoves = false }: {
  block: Block;
  bank: Exercise[];
  setItems: (fn: (b: Block) => void) => void;
  onDelete?: (at: number, item: BlockItem) => void;
  /** Time for a newly added item (the warm-up's are 0:20). */
  addSeconds?: number;
  /** Offer "Add a move" from the exercise bank (warm-up and stretches). */
  addMoves?: boolean;
}) {
  const cardio = bank.filter((e) => e.category === 'Cardio');
  const n = block.items.length;
  const swap = (a: number, b: number) => setItems((d) => { const t = d.items[a]!; d.items[a] = d.items[b]!; d.items[b] = t; });
  return (
    <>
      <ol className="item-list" data-testid="routine-items">
        {block.items.map((it, k) => (
          <li key={it.id} className={it.kind}>
            <input aria-label="Item name" value={it.name} onChange={(e) => setItems((b) => { b.items[k]!.name = e.target.value; })} />
            <button className="chip-btn" onClick={() => setItems((b) => { b.items[k]!.kind = it.kind === 'work' ? 'rest' : 'work'; })}>{it.kind === 'work' ? 'Work' : 'Rest'}</button>
            <div className="stepper">
              <button aria-label="minus 5 seconds" onClick={() => setItems((b) => { b.items[k]!.seconds = Math.max(5, it.seconds - 5); })}><Icon name="minus" size={14} /></button>
              <span className="tnum" data-testid="item-time">{fmt(it.seconds)}</span>
              <button aria-label="plus 5 seconds" onClick={() => setItems((b) => { b.items[k]!.seconds = it.seconds + 5; })}><Icon name="plus" size={14} /></button>
            </div>
            <span className="item-order">
              <button className="icon-btn subtle" aria-label={`Move ${it.name} up`} disabled={k === 0} onClick={() => swap(k, k - 1)} data-testid="item-up"><Icon name="up" size={16} /></button>
              <button className="icon-btn subtle" aria-label={`Move ${it.name} down`} disabled={k === n - 1} onClick={() => swap(k, k + 1)} data-testid="item-down"><Icon name="down" size={16} /></button>
            </span>
            <button className="icon-btn subtle" aria-label={`Delete ${it.name}`} onClick={() => { setItems((b) => { b.items.splice(k, 1); }); onDelete?.(k, it); }} data-testid="item-delete"><Icon name="x" size={16} /></button>
            {it.kind === 'work' && (it.name === 'Cardio' || cardio.some((c) => c.id === it.exerciseId)) && cardio.length > 0 && !addMoves && (
              <label className="cardio-pick">
                <span className="muted small">Cardio move</span>
                <select value={it.exerciseId ?? ''} data-testid="cardio-pick" onChange={(ev) => setItems((b) => {
                  const item = b.items[k]!;
                  const pick = cardio.find((c) => c.id === ev.target.value);
                  if (pick) { item.exerciseId = pick.id; item.name = pick.name; item.cue = pick.cue; }
                  else { delete item.exerciseId; item.name = 'Cardio'; item.cue = 'Annie calls the cardio move.'; }
                })}>
                  <option value="">You call it (plain “Cardio”)</option>
                  {cardio.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
          </li>
        ))}
      </ol>
      <div className="item-add">
        {addMoves && (
          <label className="cardio-pick">
            <span className="muted small">Add one of your exercises</span>
            <select value="" data-testid="add-move" onChange={(ev) => {
              const e = bank.find((x) => x.id === ev.target.value);
              if (e) setItems((b) => { b.items.push({ id: uid('it'), name: e.name, kind: 'work', seconds: addSeconds, exerciseId: e.id }); });
            }}>
              <option value="">Choose an exercise…</option>
              {[...bank].sort((a, b) => a.name.localeCompare(b.name)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
        )}
        <button className="btn ghost" onClick={() => setItems((b) => { b.items.push({ id: uid('it'), name: 'New item', kind: 'work', seconds: addSeconds }); })} data-testid="item-add"><Icon name="plus" size={16} /> Add item</button>
      </div>
    </>
  );
}
