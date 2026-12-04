import { useMemo, useState } from 'react';
import { go, StudioFooter } from '../App';
import { compile, equipmentOf, fmt, KIND_HINT, KIND_LABEL, total } from '../../shared/compile';
import { classTransition, newSection, plainRest, plankAndStretches, stretchesOnly, uid } from '../../shared/templates';
import type { Block, Exercise, MoveRef, Section, SectionKind, Workout } from '../../shared/types';
import { saveWorkout, useStore } from '../store';
import { MoveThumb } from '../ui/Art';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';
import { Picker } from './Picker';

type Patch = (w: Workout) => void;

export function Editor({ id }: { id: string }) {
  const stored = useStore((s) => s.workouts.find((w) => w.id === id));
  const saving = useStore((s) => s.saving);
  const bank = useStore((s) => s.bank);
  const byId = useMemo(() => new Map(bank.map((e) => [e.id, e])), [bank]);
  const [picker, setPicker] = useState<{ si: number; swap?: number } | null>(null);
  const [moveSheet, setMoveSheet] = useState<{ si: number; mi: number } | null>(null);
  const [timing, setTiming] = useState<{ si?: number; mi?: number } | null>(null);
  const [blockSheet, setBlockSheet] = useState<{ si?: number } | null>(null);

  if (!stored) return <main className="center-page"><div className="empty-card"><h1>Workout not found</h1><a className="btn" href="#/studio">Back to workouts</a></div></main>;
  const w = stored;
  const edit = (fn: Patch) => { const next = structuredClone(w); fn(next); saveWorkout(next); };
  const steps = compile(w, byId);
  const secs = total(steps);
  const equipment = equipmentOf(w, byId);
  const empty = w.sections.every((s) => s.moves.length === 0);

  const sectionTime = (si: number) => total(steps.filter((s) => s.section === si && !s.block));

  return (
    <div className="editor">
      <header className="editor-bar">
        <button className="icon-btn" onClick={() => go('/studio')} aria-label="Back to workouts"><Icon name="back" /></button>
        <div className="editor-title">
          <input aria-label="Workout title" value={w.title} onChange={(e) => edit((d) => { d.title = e.target.value; })} />
          <span className="muted small">{w.publishedVersion ? `Published v${w.publishedVersion}${w.dirty ? ' · draft changes' : ''}` : 'Draft'} · <span data-testid="save-status">{saving === 'saving' ? 'saving…' : saving === 'retrying' ? 'not saved yet, retrying' : 'saved'}</span></span>
        </div>
        <button className="btn primary" disabled={empty} onClick={() => go(`/studio/w/${w.id}/publish`)} data-testid="preview-publish">Preview &amp; publish</button>
      </header>

      <div className="summary-strip" aria-live="polite">
        <span className="sum-total"><Icon name="clock" size={16} /> <strong data-testid="total-time">{fmt(secs)}</strong> total</span>
        <span>{steps.filter((s) => s.kind === 'work').length} work intervals</span>
        <button className="chip-btn" onClick={() => setTiming({})} data-testid="default-timing">Work {w.work}s · Rest {w.rest}s</button>
        {equipment.length > 0 && <span className="muted">{equipment.join(' · ')}</span>}
      </div>

      <main className="editor-main">
        <p className="hint origin">{w.origin}</p>
        {w.sections.map((s, si) => (
          <div key={s.id}>
            <SectionCard
              s={s} si={si} w={w} byId={byId} seconds={sectionTime(si)}
              edit={edit}
              onAdd={() => setPicker({ si })}
              onMove={(mi) => setMoveSheet({ si, mi })}
              onTiming={() => setTiming({ si })}
            />
            {si < w.sections.length - 1 && (
              <BlockRow block={s.after} fallback={`Rest ${s.rest ?? w.rest}s, then ${w.sections[si + 1]!.name}`} onEdit={() => setBlockSheet({ si })} />
            )}
          </div>
        ))}
        <button className="btn ghost wide-btn" onClick={() => edit((d) => { d.sections.push(newSection(d.sections.length)); })}><Icon name="plus" size={18} /> Add a section</button>
        <BlockRow block={w.closing} fallback="No closing block" closing onEdit={() => setBlockSheet({})} />
        <StudioFooter />
      </main>

      {picker && (
        <Picker
          open
          swapFor={picker.swap !== undefined ? byId.get(w.sections[picker.si]!.moves[picker.swap]!.exerciseId) : undefined}
          already={w.sections[picker.si]!.moves.map((m) => m.exerciseId)}
          sectionName={w.sections[picker.si]!.name}
          onClose={() => setPicker(null)}
          onPick={(ids) => edit((d) => {
            const sec = d.sections[picker.si]!;
            if (picker.swap !== undefined) sec.moves[picker.swap] = { ...sec.moves[picker.swap]!, exerciseId: ids[0]!, work: undefined, rest: undefined };
            else sec.moves.push(...ids.map((exerciseId) => ({ id: uid('mv'), exerciseId })));
          })}
        />
      )}

      {moveSheet && (() => {
        const sec = w.sections[moveSheet.si]!;
        const mv = sec.moves[moveSheet.mi];
        if (!mv) return null;
        const e = byId.get(mv.exerciseId);
        const close = () => setMoveSheet(null);
        return (
          <Sheet open onClose={close} title={e?.name ?? 'Move'}>
            <MoveInfo e={e} />
            <div className="action-grid">
              <button className="btn primary" onClick={() => { close(); setPicker({ si: moveSheet.si, swap: moveSheet.mi }); }} data-testid="swap"><Icon name="swap" size={18} /> Swap</button>
              <button className="btn" onClick={() => { close(); setTiming({ si: moveSheet.si, mi: moveSheet.mi }); }}><Icon name="clock" size={18} /> Timing</button>
              <button className="btn" disabled={moveSheet.mi === 0} onClick={() => { edit((d) => { const m = d.sections[moveSheet.si]!.moves; [m[moveSheet.mi - 1], m[moveSheet.mi]] = [m[moveSheet.mi]!, m[moveSheet.mi - 1]!]; }); setMoveSheet({ ...moveSheet, mi: moveSheet.mi - 1 }); }}><Icon name="up" size={18} /> Move up</button>
              <button className="btn" disabled={moveSheet.mi === sec.moves.length - 1} onClick={() => { edit((d) => { const m = d.sections[moveSheet.si]!.moves; [m[moveSheet.mi + 1], m[moveSheet.mi]] = [m[moveSheet.mi]!, m[moveSheet.mi + 1]!]; }); setMoveSheet({ ...moveSheet, mi: moveSheet.mi + 1 }); }}><Icon name="down" size={18} /> Move down</button>
              <button className="btn danger" onClick={() => { edit((d) => { d.sections[moveSheet.si]!.moves.splice(moveSheet.mi, 1); }); close(); }}><Icon name="trash" size={18} /> Remove</button>
            </div>
          </Sheet>
        );
      })()}

      {timing && <TimingSheet w={w} at={timing} onClose={() => setTiming(null)} edit={edit} />}
      {blockSheet && <BlockSheet w={w} si={blockSheet.si} onClose={() => setBlockSheet(null)} edit={edit} />}
    </div>
  );
}

function SectionCard({ s, si, w, byId, seconds, edit, onAdd, onMove, onTiming }: { s: Section; si: number; w: Workout; byId: Map<string, Exercise>; seconds: number; edit: (fn: Patch) => void; onAdd: () => void; onMove: (mi: number) => void; onTiming: () => void }) {
  const set = (fn: (sec: Section) => void) => edit((d) => fn(d.sections[si]!));
  const rounds = s.kind === 'once' ? 1 : s.rounds;
  const overridden = s.work !== undefined || s.rest !== undefined;
  return (
    <section className="sec-card" aria-label={s.name} data-testid={`section-${si}`}>
      <div className="sec-head">
        <div className="sec-name">
          <input aria-label="Section name" value={s.name} onChange={(e) => set((x) => { x.name = e.target.value; })} />
          {s.label && <span className="sec-label">{s.label}</span>}
        </div>
        <span className="sec-time">{s.moves.length ? fmt(seconds) : '—'}</span>
        {w.sections.length > 1 && <button className="icon-btn subtle" aria-label={`Remove ${s.name}`} onClick={() => { if (confirm(`Remove ${s.name}?`)) edit((d) => { d.sections.splice(si, 1); }); }}><Icon name="trash" size={18} /></button>}
      </div>
      <div className="sec-controls">
        <div className="seg" role="radiogroup" aria-label="Section type">
          {(['circuit', 'straight', 'once'] as SectionKind[]).map((k) => (
            <button key={k} role="radio" aria-checked={s.kind === k} className={s.kind === k ? 'on' : ''} onClick={() => set((x) => { x.kind = k; })}>
              <span>{KIND_LABEL[k]}</span><small>{KIND_HINT[k]}</small>
            </button>
          ))}
        </div>
        <div className="sec-row2">
          {s.kind !== 'once' ? (
            <div className="stepper" aria-label="Rounds">
              <button aria-label="Fewer rounds" onClick={() => set((x) => { x.rounds = Math.max(1, x.rounds - 1); })}><Icon name="minus" size={16} /></button>
              <span><strong>{rounds}×</strong> through</span>
              <button aria-label="More rounds" onClick={() => set((x) => { x.rounds = Math.min(10, x.rounds + 1); })}><Icon name="plus" size={16} /></button>
            </div>
          ) : <span className="muted small">Each move once</span>}
          <button className={'chip-btn' + (overridden ? ' on' : '')} onClick={onTiming}>{s.work ?? w.work}s / {s.rest ?? w.rest}s{overridden ? ' · custom' : ''}</button>
        </div>
      </div>
      <ol className="move-list">
        {s.moves.map((m, mi) => <MoveRow key={m.id} m={m} n={mi + 1} e={byId.get(m.exerciseId)} w={w} s={s} onClick={() => onMove(mi)} />)}
      </ol>
      <button className="add-btn" onClick={onAdd} data-testid={`add-${si}`}><Icon name="plus" size={18} /> Add exercises</button>
    </section>
  );
}

function MoveRow({ m, n, e, w, s, onClick }: { m: MoveRef; n: number; e?: Exercise; w: Workout; s: Section; onClick: () => void }) {
  const custom = m.work !== undefined || m.rest !== undefined;
  return (
    <li>
      <button className="move-row" onClick={onClick} data-testid="move-row">
        <span className="move-n">{n}</span>
        <MoveThumb e={e} size={40} />
        <span className="move-text">
          <strong>{e?.name ?? 'Unknown move'}</strong>
          <span className="muted small">{e?.focus}{custom ? ` · ${m.work ?? s.work ?? w.work}s / ${m.rest ?? s.rest ?? w.rest}s` : ''}</span>
        </span>
        <Icon name="more" size={20} className="muted" />
      </button>
    </li>
  );
}

export function MoveInfo({ e }: { e?: Exercise }) {
  if (!e) return null;
  return (
    <div className="move-info">
      <p className="muted small">{e.focus} · {e.equipment.join(', ')}</p>
      {e.cue ? <p className="cue">“{e.cue}”</p> : <p className="warn-text">No coaching cue yet.</p>}
      {(e.easier || e.harder) && <p className="small">{e.easier && <>Easier: {e.easier}. </>}{e.harder && <>Harder: {e.harder}.</>}</p>}
      {e.demoUrl && <a className="small" href={e.demoUrl} target="_blank" rel="noreferrer"><Icon name="link" size={14} /> Form demo</a>}
    </div>
  );
}

function BlockRow({ block, fallback, closing, onEdit }: { block: Block | null; fallback: string; closing?: boolean; onEdit: () => void }) {
  const secs = block ? block.items.reduce((t, i) => t + i.seconds, 0) : 0;
  return (
    <button className={'block-row' + (closing ? ' closing' : '') + (block ? '' : ' none')} onClick={onEdit} data-testid={closing ? 'closing-block' : 'between-block'}>
      <span className="block-kicker">{closing ? 'Then, to finish' : 'Then'}</span>
      {block ? (
        <span className="block-main">
          <strong>{block.name} · {fmt(secs)}</strong>
          <span className="muted small">{summarizeItems(block)}</span>
          {block.unconfirmed && <span className="flag">Unconfirmed</span>}
        </span>
      ) : <span className="block-main"><span className="muted">{fallback}</span></span>}
      <Icon name="chevron" size={18} />
    </button>
  );
}

function summarizeItems(b: Block): string {
  const stretches = b.items.filter((i) => /^Stretch \d+$/.test(i.name));
  const others = b.items.filter((i) => !/^Stretch \d+$/.test(i.name)).map((i) => `${i.name} ${fmt(i.seconds)}`);
  if (stretches.length) others.push(`${stretches.length} stretches × ${fmt(stretches[0]!.seconds)}`);
  return others.join(' · ');
}

const WORK_PRESETS = [30, 40, 45, 60];
const REST_PRESETS = [0, 10, 15, 20, 30];

function TimeField({ label, value, presets, min, onChange }: { label: string; value: number; presets: number[]; min: number; onChange: (v: number) => void }) {
  return (
    <div className="time-field">
      <span className="tf-label">{label}</span>
      <div className="stepper big">
        <button aria-label={`${label} minus 5 seconds`} onClick={() => onChange(Math.max(min, value - 5))}><Icon name="minus" size={18} /></button>
        <span className="tnum"><strong>{fmt(value)}</strong></span>
        <button aria-label={`${label} plus 5 seconds`} onClick={() => onChange(Math.min(600, value + 5))}><Icon name="plus" size={18} /></button>
      </div>
      <div className="preset-row">
        {presets.map((p) => <button key={p} className={'chip-btn' + (p === value ? ' on' : '')} onClick={() => onChange(p)}>{p}s</button>)}
      </div>
    </div>
  );
}

function TimingSheet({ w, at, onClose, edit }: { w: Workout; at: { si?: number; mi?: number }; onClose: () => void; edit: (fn: Patch) => void }) {
  const s = at.si !== undefined ? w.sections[at.si] : undefined;
  const m = s && at.mi !== undefined ? s.moves[at.mi] : undefined;
  const work = m?.work ?? s?.work ?? w.work;
  const rest = m?.rest ?? s?.rest ?? w.rest;
  const scope = m ? 'this move' : s ? s.name : 'the whole workout';
  const apply = (k: 'work' | 'rest', v: number) => edit((d) => {
    if (at.si === undefined) d[k] = v;
    else if (at.mi === undefined) d.sections[at.si]![k] = v;
    else d.sections[at.si]!.moves[at.mi]![k] = v;
  });
  const reset = () => edit((d) => {
    if (at.si === undefined) return;
    const target = at.mi === undefined ? d.sections[at.si]! : d.sections[at.si]!.moves[at.mi]!;
    target.work = undefined; target.rest = undefined;
  });
  return (
    <Sheet open onClose={onClose} title={`Timing · ${scope}`} footer={<button className="btn primary block-btn" onClick={onClose}>Done</button>}>
      <TimeField label="Work" value={work} presets={WORK_PRESETS} min={5} onChange={(v) => apply('work', v)} />
      <TimeField label="Rest" value={rest} presets={REST_PRESETS} min={0} onChange={(v) => apply('rest', v)} />
      {at.si !== undefined && <button className="btn ghost" onClick={reset}>Use the workout’s {w.work}s / {w.rest}s</button>}
      <p className="hint">{at.si === undefined ? 'Default for every move unless a section or move says otherwise.' : 'Overrides apply only here.'}</p>
    </Sheet>
  );
}

function BlockSheet({ w, si, onClose, edit }: { w: Workout; si?: number; onClose: () => void; edit: (fn: Patch) => void }) {
  const closing = si === undefined;
  const block = closing ? w.closing : w.sections[si]!.after;
  const setBlock = (b: Block | null, all = false) => edit((d) => {
    if (closing) d.closing = b;
    else if (all) d.sections.forEach((s, i) => { if (i < d.sections.length - 1) s.after = b ? { ...structuredClone(b), id: uid('blk') } : null; });
    else d.sections[si]!.after = b;
  });
  const setItems = (fn: (b: Block) => void) => edit((d) => { const b = closing ? d.closing : d.sections[si]!.after; if (b) { fn(b); b.preset = 'custom'; } });
  const [applyAll, setApplyAll] = useState(true);
  const presets: { label: string; sub: string; make: () => Block | null }[] = closing
    ? [
        { label: 'Plank & stretch', sub: summarizeItems(plankAndStretches()), make: plankAndStretches },
        { label: 'Stretch', sub: summarizeItems(stretchesOnly()), make: stretchesOnly },
        { label: 'None', sub: 'End after the last set', make: () => null },
      ]
    : [
        { label: 'Between sets (4x2 / 3x3)', sub: summarizeItems(classTransition()), make: classTransition },
        { label: 'Rest 2:30', sub: 'As on Annie’s cards', make: () => plainRest(150) },
        { label: 'Rest 2:00', sub: '', make: () => plainRest(120) },
        { label: 'Rest 3:00', sub: '', make: () => plainRest(180) },
        { label: 'Normal rest', sub: `Just the ${w.sections[si ?? 0]?.rest ?? w.rest}s rest`, make: () => null },
      ];
  return (
    <Sheet open onClose={onClose} title={closing ? 'Closing' : `After ${w.sections[si!]!.name}`} footer={<button className="btn primary block-btn" onClick={onClose}>Done</button>}>
      <div className="preset-list">
        {presets.map((p) => (
          <button key={p.label} className={'preset-card' + ((block?.preset ?? null) === (p.make()?.preset ?? null) && (p.make()?.items.length ?? 0) === (block?.items.length ?? 0) && (block?.items[0]?.seconds ?? 0) === (p.make()?.items[0]?.seconds ?? 0) ? ' on' : '')} onClick={() => setBlock(p.make(), !closing && applyAll)}>
            <strong>{p.label}</strong>{p.sub && <span className="muted small">{p.sub}</span>}
          </button>
        ))}
      </div>
      {!closing && <label className="check"><input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} /> Apply a preset between every set</label>}
      {block?.unconfirmed && <p className="flag-note"><strong>Unconfirmed:</strong> {block.unconfirmed}</p>}
      {block && (
        <ol className="item-list">
          {block.items.map((it, k) => (
            <li key={it.id} className={it.kind}>
              <input aria-label="Item name" value={it.name} onChange={(e) => setItems((b) => { b.items[k]!.name = e.target.value; })} />
              <button className="chip-btn" onClick={() => setItems((b) => { b.items[k]!.kind = it.kind === 'work' ? 'rest' : 'work'; })}>{it.kind === 'work' ? 'Work' : 'Rest'}</button>
              <div className="stepper">
                <button aria-label="minus 5 seconds" onClick={() => setItems((b) => { b.items[k]!.seconds = Math.max(5, it.seconds - 5); })}><Icon name="minus" size={14} /></button>
                <span className="tnum">{fmt(it.seconds)}</span>
                <button aria-label="plus 5 seconds" onClick={() => setItems((b) => { b.items[k]!.seconds = it.seconds + 5; })}><Icon name="plus" size={14} /></button>
              </div>
              <button className="icon-btn subtle" aria-label={`Remove ${it.name}`} onClick={() => setItems((b) => { b.items.splice(k, 1); })}><Icon name="x" size={16} /></button>
            </li>
          ))}
        </ol>
      )}
      {block && <button className="btn ghost" onClick={() => setItems((b) => { b.items.push({ id: uid('it'), name: 'New item', kind: 'work', seconds: 30 }); })}><Icon name="plus" size={16} /> Add item</button>}
    </Sheet>
  );
}
