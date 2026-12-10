import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { go } from '../App';
import { StudioFooter } from './StudioFrame';
import { compile, equipmentOf, equipmentText, fmt, movesText, showArtFor, timingFor, total } from '../../shared/compile';
import { betweenRounds, classTransition, defaultWarmup, newSection, plainRest, plankAndStretches, stretchesOnly, uid } from '../../shared/templates';
import type { Block, BlockItem, Exercise, MoveRef, Section, SectionKind, Workout } from '../../shared/types';
import { deleteMyTemplate, getState, routines, saveMyTemplate, saveWorkout, useStore } from '../store';
import { cantDuplicate, duplicateSet, templateFrom, undoDuplicate } from '../../shared/builder-tools';
import { MAX_SETS } from '../../shared/schema';
import { RoutineItems } from './RoutineItems';
import { Toast, useToast } from '../ui/Toast';
import { STRETCHES, TEMPLATES } from '../../shared/template-defaults';
import { hasArt, MoveThumb, PoseLoop } from '../ui/Art';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';
import { NewMoveForm, Picker } from './Picker';
import { Timeline } from './Publish';
import { WatchHow } from '../client/Today';
import { ClaudeNote } from './FromClaude';
import { isFromClaude } from '../../shared/claude-link';

type Patch = (w: Workout) => void;

export function Editor({ id }: { id: string }) {
  const stored = useStore((s) => s.workouts.find((w) => w.id === id));
  const saving = useStore((s) => s.saving);
  const bank = useStore((s) => s.bank);
  const byId = useMemo(() => new Map(bank.map((e) => [e.id, e])), [bank]);
  const [picker, setPicker] = useState<{ si: number; swap?: number } | null>(null);
  const [moveSheet, setMoveSheet] = useState<{ si: number; mi: number } | null>(null);
  const [timing, setTiming] = useState<{ si?: number; mi?: number } | null>(null);
  const [blockSheet, setBlockSheet] = useState<{ si?: number; between?: boolean; warmup?: boolean } | null>(null);
  const [howSheet, setHowSheet] = useState<number | null>(null);
  const [editExercise, setEditExercise] = useState<string | null>(null);
  /** The builder's ⋯ menu; `name` while saving as her template. */
  const [menu, setMenu] = useState<{ name?: string } | null>(null);
  /** A set's ⋯ menu (Duplicate set, Delete set). */
  const [setSheet, setSetSheet] = useState<number | null>(null);
  const [openSets, setOpenSets] = useOpenSets(id, stored, byId);
  const [toast, setToast] = useToast();
  /** Edits the workout as it is now (for Undo, which runs after other edits may have happened). */
  const editNow = (fn: Patch) => { const cur = getState().workouts.find((x) => x.id === id); if (!cur) return; const next = structuredClone(cur); fn(next); saveWorkout(next); };

  if (!stored) return <main className="center-page"><div className="empty-card"><h1>Workout not found</h1><a className="btn" href="#/studio">Back to Build</a></div></main>;
  const w = stored;
  const edit = (fn: Patch) => { const next = structuredClone(w); fn(next); saveWorkout(next); };
  const steps = compile(w, byId);
  const secs = total(steps);
  const equipment = equipmentOf(w, byId);
  const empty = w.sections.every((s) => s.moves.length === 0);

  // compile() numbers only sets that have moves; map the builder's index onto that.
  const sectionTime = (si: number) => {
    const sec = w.sections[si]!;
    if (!sec.moves.length) return 0;
    const ci = w.sections.slice(0, si).filter((x) => x.moves.length).length;
    return total(steps.filter((st) => st.section === ci && (!st.block || st.block === sec.betweenRounds?.name)));
  };

  return (
    <div className="editor">
      {/* The title gets the whole bar (two lines if it needs them). The main button (and the ⋯ beside it)
          sits in the bar on a laptop, and in a bar of its own at the bottom of a phone, within thumb reach. */}
      <div className="editor-top">
        <header className="editor-bar">
          <button className="icon-btn" onClick={() => go('/studio')} aria-label="Back to Build"><Icon name="back" /></button>
          <div className="editor-title">
            <TitleField value={w.title} onChange={(v) => edit((d) => { d.title = v; })} />
            <span className="muted small">{w.publishedVersion ? (w.dirty ? 'Changed since you sent it' : 'Sent') : 'Draft'} · <span data-testid="save-status">{saving === 'saving' ? 'saving…' : saving === 'retrying' ? 'not saved yet, retrying' : 'saved'}</span></span>
          </div>
        </header>
        <div className="editor-cta" data-testid="editor-cta">
          <span className="cta-total tnum"><strong>{fmt(secs)}</strong> total</span>
          {/* The builder's ⋯ (Save as my template) sits by the main button, so the title keeps the whole bar. */}
          <button className="icon-btn cta-more" onClick={() => setMenu({})} aria-label="More for this workout" data-testid="editor-menu"><Icon name="more" size={22} /></button>
          <button className="btn primary" disabled={empty} onClick={() => go(`/studio/w/${w.id}/publish`)} data-testid="preview-publish">Preview &amp; send</button>
        </div>
      </div>

      <div className="summary-strip" aria-live="polite">
        <span className="sum-total"><Icon name="clock" size={16} /> <strong data-testid="total-time">{fmt(secs)}</strong> total</span>
        <span data-testid="move-count">{movesText(steps)}</span>
        <button className="chip-btn" onClick={() => setTiming({})} data-testid="default-timing">Work {w.work}s · Rest {w.rest}s</button>
        {equipment.length > 0 && <span className="muted">{equipment.join(' · ')}</span>}
      </div>

      <div className="editor-body">
      <main className="editor-main">
        {isFromClaude(w) && !w.publishedVersion
          ? <ClaudeNote w={w} byId={byId} onPick={(si, mi) => { const sid = w.sections[si]!.id; if (!openSets.includes(sid)) setOpenSets([...openSets, sid]); setPicker({ si, swap: mi }); }} />
          : originText(w) && <p className="hint origin">{originText(w)}</p>}
        {w.sections.length > 1 && (
          <p className="sets-tools">
            <button className="link tap" onClick={() => setOpenSets(w.sections.map((s) => s.id))} data-testid="expand-all">Expand all</button>
            <span aria-hidden="true">·</span>
            <button className="link tap" onClick={() => setOpenSets([])} data-testid="collapse-all">Collapse all</button>
          </p>
        )}
        <BlockRow block={w.warmup ?? null} fallback="No warm-up" kicker="To start" testId="warmup-block" onEdit={() => setBlockSheet({ warmup: true })} />
        {w.sections.map((s, si) => (
          <SectionCard
            key={s.id}
            s={s} si={si} w={w} byId={byId} seconds={sectionTime(si)}
            open={openSets.includes(s.id)}
            onToggle={() => setOpenSets(openSets.includes(s.id) ? openSets.filter((x) => x !== s.id) : [...openSets, s.id])}
            edit={edit}
            onAdd={() => setPicker({ si })}
            onMove={(mi) => setMoveSheet({ si, mi })}
            onTiming={() => setTiming({ si })}
            onHow={() => setHowSheet(si)}
            onBetween={() => setBlockSheet({ si, between: true })}
            onMenu={() => setSetSheet(si)}
            then={si < w.sections.length - 1
              ? <BlockRow block={s.after} fallback={`Rest ${s.rest ?? w.rest}s, then ${w.sections[si + 1]!.name}`} onEdit={() => setBlockSheet({ si })} inner />
              : null}
          />
        ))}
        <button className="btn ghost wide-btn" disabled={w.sections.length >= MAX_SETS} onClick={() => { const sec = newSection(w.sections.length); edit((d) => { d.sections.push(sec); }); setOpenSets([...openSets, sec.id]); }} data-testid="add-section"><Icon name="plus" size={18} /> Add a set</button>
        {w.sections.length >= MAX_SETS && <p className="hint">A workout can have up to {MAX_SETS} sets.</p>}
        <BlockRow block={w.closing} fallback="No closing block" closing onEdit={() => setBlockSheet({})} />
        <StudioFooter />
      </main>
      {/* Laptops (960 px and up): the timeline beside the sets, live as she edits. Phones: Preview. */}
      <aside className="editor-preview timeline" aria-label="Exactly what the timer runs" data-testid="editor-preview">
        <h2 className="card-title">Exactly what the timer runs <span className="muted tnum">· {fmt(secs)}</span></h2>
        <Timeline steps={steps} />
      </aside>
      </div>

      {picker && (
        <Picker
          open
          swapFor={picker.swap !== undefined ? byId.get(w.sections[picker.si]!.moves[picker.swap]!.exerciseId) : undefined}
          swapMissing={picker.swap !== undefined && !byId.has(w.sections[picker.si]!.moves[picker.swap]!.exerciseId) ? w.sections[picker.si]!.moves[picker.swap]!.missing ?? 'a move' : undefined}
          already={w.sections[picker.si]!.moves.map((m) => m.exerciseId)}
          sectionName={w.sections[picker.si]!.name}
          workoutId={w.id}
          onClose={() => setPicker(null)}
          onPick={(ids) => edit((d) => {
            const sec = d.sections[picker.si]!;
            if (picker.swap !== undefined) {
              // A move that wasn't found (from Claude's link) keeps the timing the link gave it.
              const { missing: _was, ...old } = sec.moves[picker.swap]!;
              sec.moves[picker.swap] = byId.has(old.exerciseId) ? { ...old, exerciseId: ids[0]!, work: undefined, rest: undefined } : { ...old, exerciseId: ids[0]! };
            }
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
          <Sheet open onClose={close} title={e?.name ?? (mv.missing ? `Not found: “${mv.missing}”` : 'Move not found')}>
            {!e && <p className="hint" data-testid="missing-hint">{mv.missing ? 'Claude named a move that isn’t in your exercises.' : 'This move isn’t in your exercises any more.'} Pick one of yours (or make it with + New move), or remove it.</p>}
            {e && hasArt(e.id) && (
              <div className="move-sheet-art">
                <PoseLoop id={e.id} size={150} />
                <label className="switch-row">
                  <input type="checkbox" role="switch" checked={showArtFor(mv, e)} data-testid="show-art"
                    onChange={(ev) => edit((d) => { d.sections[moveSheet.si]!.moves[moveSheet.mi]!.showArt = ev.target.checked; })} />
                  <span>Show animation in the timer<small className="muted"> · this move, in this workout</small></span>
                </label>
              </div>
            )}
            <MoveInfo e={e} />
            <div className="action-grid">
              <button className="btn primary" onClick={() => { close(); setPicker({ si: moveSheet.si, swap: moveSheet.mi }); }} data-testid="swap"><Icon name="swap" size={18} /> {e ? 'Swap' : 'Pick a move'}</button>
              <button className="btn" onClick={() => { close(); setTiming({ si: moveSheet.si, mi: moveSheet.mi }); }}><Icon name="clock" size={18} /> Timing</button>
              <button className="btn" disabled={moveSheet.mi === 0} onClick={() => { edit((d) => swapMoves(d, moveSheet.si, moveSheet.mi, moveSheet.mi - 1)); setMoveSheet({ ...moveSheet, mi: moveSheet.mi - 1 }); }}><Icon name="up" size={18} /> Move up</button>
              <button className="btn" disabled={moveSheet.mi === sec.moves.length - 1} onClick={() => { edit((d) => swapMoves(d, moveSheet.si, moveSheet.mi, moveSheet.mi + 1)); setMoveSheet({ ...moveSheet, mi: moveSheet.mi + 1 }); }}><Icon name="down" size={18} /> Move down</button>
              <button className="btn danger" onClick={() => {
                const secId = sec.id, at = moveSheet.mi;
                edit((d) => { d.sections[moveSheet.si]!.moves.splice(at, 1); });
                close();
                setToast({ text: `Deleted ${e?.name ?? 'the move'}`, undo: () => editNow((d) => { d.sections.find((x) => x.id === secId)?.moves.splice(at, 0, mv); }) });
              }} data-testid="move-remove"><Icon name="trash" size={18} /> Remove</button>
              {e && <button className="btn" onClick={() => { close(); setEditExercise(e.id); }} data-testid="edit-exercise"><Icon name="more" size={18} /> Edit exercise</button>}
            </div>
          </Sheet>
        );
      })()}

      {editExercise && byId.get(editExercise) && (
        <Sheet open onClose={() => setEditExercise(null)} title={`Edit ${byId.get(editExercise)!.name}`}>
          <p className="hint">Changes apply to this exercise everywhere, for future workouts.</p>
          <NewMoveForm existing={byId.get(editExercise)!} onCancel={() => setEditExercise(null)} onSaved={() => setEditExercise(null)} />
        </Sheet>
      )}
      {timing && <TimingSheet w={w} at={timing} onClose={() => setTiming(null)} edit={edit} />}
      {blockSheet && <BlockSheet w={w} si={blockSheet.si} between={blockSheet.between} warmup={blockSheet.warmup} bank={bank} onClose={() => setBlockSheet(null)} edit={edit}
        onItemDeleted={(blockId, at, item) => setToast({ text: `Deleted ${item.name}`, undo: () => editNow((d) => {
          const b = [d.warmup, d.closing, ...d.sections.flatMap((x) => [x.after, x.betweenRounds])].find((x) => x?.id === blockId);
          b?.items.splice(at, 0, item);
        }) })} />}
      {menu && (
        <Sheet open onClose={() => setMenu(null)} title={menu.name === undefined ? 'This workout' : 'Save as my template'}>
          {menu.name === undefined ? (
            <div className="menu-list">
              <button className="btn tall" onClick={() => setMenu({ name: w.title })} data-testid="save-as-template">
                <Icon name="copy" size={18} />
                <span><strong>Save as my template</strong><span className="muted">Start new workouts from this one, on Build</span></span>
              </button>
            </div>
          ) : (
            <form className="form" onSubmit={(ev) => {
              ev.preventDefault();
              const name = menu.name?.trim();
              if (!name) return;
              const t = templateFrom(w, name);
              saveMyTemplate(t);
              setMenu(null);
              setToast({ text: `Saved “${name}” to your templates`, undo: () => deleteMyTemplate(t.id) });
            }}>
              <label className="field"><span>Name</span>
                <input value={menu.name} onChange={(e) => setMenu({ name: e.target.value })} maxLength={80} autoFocus data-testid="template-name" />
              </label>
              <p className="hint">Saves the sets, moves, times, warm-up and stretches, not the day or who it goes to. It shows on Build under “Your templates”. Changing this workout later doesn’t change the template.</p>
              <div className="form-actions">
                <button type="button" className="btn ghost" onClick={() => setMenu({})}>Cancel</button>
                <button className="btn primary" disabled={!menu.name?.trim()} data-testid="template-save">Save template</button>
              </div>
            </form>
          )}
        </Sheet>
      )}

      {setSheet !== null && w.sections[setSheet] && (() => {
        const si = setSheet;
        const s = w.sections[si]!;
        const why = cantDuplicate(w, si);
        const close = () => setSetSheet(null);
        return (
          <Sheet open onClose={close} title={s.name}>
            <div className="menu-list">
              <button className="btn" disabled={!!why} onClick={() => {
                const made: { id: string | null } = { id: null };
                edit((d) => { made.id = duplicateSet(d, si); });
                close();
                const id = made.id;
                if (!id) return;
                setOpenSets([...openSets, id]);
                setToast({ text: `Duplicated ${s.name}`, undo: () => editNow((d) => undoDuplicate(d, id)) });
              }} data-testid="set-duplicate"><Icon name="copy" size={18} /> Duplicate set</button>
              {why && <p className="hint menu-why" data-testid="set-duplicate-why">{why}</p>}
              {w.sections.length > 1 && (
                <button className="btn danger" onClick={() => {
                  edit((d) => { d.sections.splice(si, 1); });
                  close();
                  setToast({ text: `Deleted ${s.name}`, undo: () => editNow((d) => { d.sections.splice(Math.min(si, d.sections.length), 0, s); }) });
                }} data-testid="set-delete"><Icon name="trash" size={18} /> Delete set</button>
              )}
            </div>
          </Sheet>
        );
      })()}
      <Toast toast={toast} onDone={() => setToast(null)} />
      {howSheet !== null && w.sections[howSheet] && <HowSheet s={w.sections[howSheet]!} onClose={() => setHowSheet(null)} set={(fn) => edit((d) => fn(d.sections[howSheet]!))} />}
    </div>
  );
}

/**
 * Where a draft came from, in plain words. The examples' notes (card numbers, "the card says 2:30…")
 * are for Paul and the docs, not for the trainer: they read "Started from the 4x2 example".
 */
export function originText(w: Workout): string {
  if (/^Example:/.test(w.origin)) return w.template ? `Started from the ${TEMPLATES[w.template].title} example` : '';
  if (isFromClaude(w)) return 'Made from Claude’s link';
  return w.origin;
}

/** "Circuit · 2× through" */
export function howLabel(s: Section): string {
  if (s.stations) return `Circuit · ${s.rounds} rounds`;
  if (s.kind === 'once') return 'One pass';
  return s.kind === 'circuit' ? `Circuit · ${s.rounds}× through` : `Straight sets · ${s.rounds}× each`;
}
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** "Goes through these 4 moves 2 times" — what the set does, at a glance. */
export function howSentence(s: Section): string {
  const n = s.moves.length || s.slots || 0;
  const moves = n ? `these ${plural(n, s.stations ? 'station' : 'move')}` : `its ${s.stations ? 'stations' : 'moves'}`;
  if (s.kind === 'once') return `Does each move once, in order (A B).`;
  if (s.kind === 'straight') return `Does each move ${plural(s.rounds, 'time')} in a row before the next (A A B B).`;
  return `Goes through ${moves} ${plural(s.rounds, 'time')}${s.stations ? ', same order each round' : ''} (A B A B).`;
}
/** The timing chip on a set: "45s / 15s", or per round. */
function timingLabel(w: Workout, s: Section): string {
  const rest = s.stations ? 'switch' : 'rest';
  if (s.roundTiming?.length) return s.roundTiming.slice(0, s.rounds).map((r) => `${fmt(r.work)}/${fmt(r.rest)}`).join(' · ') + ` ${rest}`;
  return `${s.work ?? w.work}s / ${s.rest ?? w.rest}s${s.work !== undefined || s.rest !== undefined ? ' · custom' : ''}`;
}

/** The usual rest between rounds when there's no block: "15s", or "15s / 10s" when the rounds differ. */
export function normalRestText(w: Workout, s: Section): string {
  const last = Math.max(0, s.moves.length - 1);
  const rounds = Math.max(2, s.rounds);
  const rests = [...new Set(Array.from({ length: rounds - 1 }, (_, r) => timingFor(w, s, last, r + 1).rest))];
  return rests.every((r) => r === 0) ? '' : rests.map((r) => `${r}s`).join(' / ');
}

/** Swap two moves in a set (Move up / Move down, in the list or the move's sheet). */
function swapMoves(d: Workout, si: number, a: number, b: number) {
  const m = d.sections[si]!.moves;
  if (a < 0 || b < 0 || a >= m.length || b >= m.length) return;
  [m[a], m[b]] = [m[b]!, m[a]!];
}

/** The workout's name: wraps to a second line instead of cutting off. Return finishes editing. */
function TitleField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea ref={ref} rows={1} aria-label="Workout title" value={value} maxLength={120} enterKeyHint="done"
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
  );
}

/**
 * Which sets are open in the builder, remembered on this device per workout. The first time: only the
 * set being worked on (the first with room for more moves, else the first). A new set opens.
 */
function useOpenSets(id: string, w: Workout | undefined, byId: Map<string, Exercise>): [string[], (ids: string[]) => void] {
  const key = `builder-open:${id}`;
  const [open, setOpen] = useState<string[]>(() => {
    // A set with a move still to pick (Claude's link named one she doesn't have) always opens, so it's seen.
    const toPick = w?.sections.filter((s) => s.moves.some((m) => m.missing && !byId.has(m.exerciseId))).map((s) => s.id) ?? [];
    try {
      const v: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (Array.isArray(v)) { const saved = v.filter((x): x is string => typeof x === 'string'); return [...saved, ...toPick.filter((x) => !saved.includes(x))]; }
    } catch { /* private mode */ }
    const first = w?.sections.find((s) => !s.moves.length || (s.slots ?? 0) > s.moves.length) ?? w?.sections[0];
    return [...(first && !toPick.includes(first.id) ? [first.id] : []), ...toPick];
  });
  const set = (ids: string[]) => { setOpen(ids); try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* private mode */ } };
  return [open, set];
}

/** "Circuit 2×", "Straight sets 3×", "One pass", "3 rounds": the short form for a closed set. */
function howShort(s: Section): string {
  if (s.stations) return `${s.rounds} rounds`;
  if (s.kind === 'once') return 'One pass';
  return `${s.kind === 'circuit' ? 'Circuit' : 'Straight sets'} ${s.rounds}×`;
}

const THUMBS = 6;

function SectionCard({ s, si, w, byId, seconds, open, onToggle, edit, onAdd, onMove, onTiming, onHow, onBetween, onMenu, then }: { s: Section; si: number; w: Workout; byId: Map<string, Exercise>; seconds: number; open: boolean; onToggle: () => void; edit: (fn: Patch) => void; onAdd: () => void; onMove: (mi: number) => void; onTiming: () => void; onHow: () => void; onBetween: () => void; onMenu: () => void; then: React.ReactNode }) {
  const set = (fn: (sec: Section) => void) => edit((d) => fn(d.sections[si]!));
  const overridden = s.work !== undefined || s.rest !== undefined || !!s.roundTiming?.length;
  const unit = s.stations ? 'station' : 'move';
  const count = s.moves.length ? plural(s.moves.length, unit) : `No ${unit}s yet`;
  const toPick = s.moves.filter((m) => !byId.has(m.exerciseId)).length;
  // Reorder (Luke, Dec 8): ↑ / ↓ on every row, so you watch the move change places. Done goes back.
  const [reorder, setReorder] = useState(false);
  const reordering = reorder && s.moves.length > 1;
  if (!open) {
    return (
      <section className="sec-card collapsed" aria-label={s.name} data-testid={`section-${si}`}>
        <button className="sec-summary" onClick={onToggle} aria-expanded={false} data-testid={`set-toggle-${si}`}>
          <span className="sec-summary-text">
            <span className="sec-summary-name">{s.name}</span>
            <span className="sec-summary-line" data-testid={`set-summary-${si}`}>{[howShort(s), count, s.moves.length ? fmt(seconds) : null].filter(Boolean).join(' · ')}</span>
            {toPick > 0 && <span className="sec-to-pick" data-testid={`set-to-pick-${si}`}>{plural(toPick, 'move')} to pick</span>}
            {s.moves.length > 0 && (
              <span className="sec-thumbs" aria-hidden="true">
                {s.moves.slice(0, THUMBS).map((m) => <MoveThumb key={m.id} e={byId.get(m.exerciseId)} missing={!byId.has(m.exerciseId)} size={30} />)}
                {s.moves.length > THUMBS && <span className="sec-more">+{s.moves.length - THUMBS}</span>}
              </span>
            )}
          </span>
          <Icon name="down" size={20} className="sec-chevron" />
        </button>
      </section>
    );
  }
  return (
    <section className="sec-card" aria-label={s.name} data-testid={`section-${si}`}>
      <div className="sec-head">
        <div className="sec-name">
          <input aria-label="Section name" value={s.name} onChange={(e) => set((x) => { x.name = e.target.value; })} />
          {s.label && <span className="sec-label">{s.label}</span>}
        </div>
        <span className="sec-time">{s.moves.length ? fmt(seconds) : '—'}</span>
        <button className="icon-btn subtle" onClick={onToggle} aria-expanded={true} aria-label={`Collapse ${s.name}`} data-testid={`set-toggle-${si}`}><Icon name="up" size={18} /></button>
        <button className="icon-btn subtle" aria-label={`More for ${s.name}`} onClick={onMenu} data-testid={`set-menu-${si}`}><Icon name="more" size={20} /></button>
      </div>
      <div className="sec-controls">
        <button className="how-runs" onClick={onHow} data-testid={`how-${si}`}>
          <span className="how-kicker">How it runs</span>
          <strong data-testid={`how-label-${si}`}>{howLabel(s)}</strong>
          <span className="how-sentence" data-testid={`how-sentence-${si}`}>{howSentence(s)}</span>
        </button>
        <div className="sec-chips">
        <button className={'chip-btn' + (overridden ? ' on' : '')} onClick={onTiming} data-testid={`timing-${si}`}>{timingLabel(w, s)}</button>
        {s.moves.length > 1 && (
          <button className={'chip-btn reorder-btn' + (reordering ? ' on' : '')} aria-pressed={reordering} onClick={() => setReorder(!reordering)} data-testid={`reorder-${si}`}>
            {reordering ? <><Icon name="check" size={16} /> Done</> : <><Icon name="swap" size={16} /> Reorder</>}
          </button>
        )}
        </div>
      </div>
      <ol className={'move-list' + (reordering ? ' reordering' : '')}>
        {s.moves.map((m, mi) => (
          <MoveRow key={m.id} m={m} n={mi + 1} e={byId.get(m.exerciseId)} w={w} s={s} onClick={() => onMove(mi)}
            reorder={reordering ? { up: mi > 0 ? () => edit((d) => swapMoves(d, si, mi, mi - 1)) : undefined, down: mi < s.moves.length - 1 ? () => edit((d) => swapMoves(d, si, mi, mi + 1)) : undefined } : undefined} />
        ))}
      </ol>
      <button className="add-btn" onClick={onAdd} data-testid={`add-${si}`}>
        <Icon name="plus" size={18} /> Add exercises
        {s.slots ? <span className="slots">{s.moves.length} of {plural(s.slots, unit)}</span> : null}
      </button>
      {s.kind === 'circuit' && s.rounds > 1 && (
        <BlockRow
          block={s.betweenRounds ?? null}
          kicker="Between rounds"
          fallback={normalRestText(w, s) ? `Normal ${s.stations ? 'switch' : 'rest'} · ${normalRestText(w, s)} between rounds` : 'No rest between rounds'}
          onEdit={onBetween}
          testId={`between-rounds-${si}`}
        />
      )}
      {then}
    </section>
  );
}

function MoveRow({ m, n, e, w, s, onClick, reorder }: { m: MoveRef; n: number; e?: Exercise; w: Workout; s: Section; onClick: () => void; reorder?: { up?: () => void; down?: () => void } }) {
  const custom = m.work !== undefined || m.rest !== undefined;
  // Not in the bank (Claude's link named a move she doesn't have): never guessed, she picks.
  const name = e?.name ?? (m.missing ? `Not found: “${m.missing}”` : 'Move not found');
  if (reorder) {
    return (
      <li>
        <div className="move-row" data-testid="move-row">
          <span className="move-n">{n}</span>
          <MoveThumb e={e} missing={!e} size={44} />
          <span className="move-text"><strong>{name}</strong></span>
          <span className="reorder-arrows">
            <button className="icon-btn" disabled={!reorder.up} onClick={reorder.up} aria-label={`Move ${name} up`} data-testid="move-up"><Icon name="up" size={20} /></button>
            <button className="icon-btn" disabled={!reorder.down} onClick={reorder.down} aria-label={`Move ${name} down`} data-testid="move-down"><Icon name="down" size={20} /></button>
          </span>
        </div>
      </li>
    );
  }
  return (
    <li>
      <button className={'move-row' + (e ? '' : ' missing')} onClick={onClick} data-testid="move-row">
        <span className="move-n" aria-label={s.stations ? `Station ${n}` : undefined}>{n}</span>
        <MoveThumb e={e} missing={!e} size={44} animate={showArtFor(m, e)} />
        <span className="move-text">
          <strong>{name}</strong>
          {e ? <span className="muted small">{s.stations ? `Station ${n} · ` : ''}{e.focus}{custom ? ` · ${m.work ?? s.work ?? w.work}s / ${m.rest ?? s.rest ?? w.rest}s` : ''}</span>
            : <span className="warn-text small">Pick a move</span>}
        </span>
        <Icon name="more" size={20} className="muted" />
      </button>
    </li>
  );
}

/** One control per set: how the moves run, with the number of rounds inline. */
function HowSheet({ s, onClose, set }: { s: Section; onClose: () => void; set: (fn: (x: Section) => void) => void }) {
  const setRounds = (n: number) => set((x) => {
    x.rounds = Math.max(1, Math.min(10, n));
    // Per-round timing follows the number of rounds: new rounds copy the last one.
    if (x.roundTiming?.length) {
      while (x.roundTiming.length < x.rounds) x.roundTiming.push({ ...x.roundTiming.at(-1)!, label: undefined });
      x.roundTiming.length = x.rounds;
    }
  });
  const Stepper = ({ word }: { word: string }) => (
    <span className="stepper inline" aria-label="Rounds">
      <button aria-label="Fewer rounds" onClick={(e) => { e.stopPropagation(); setRounds(s.rounds - 1); }}><Icon name="minus" size={16} /></button>
      <span className="tnum"><strong>{s.rounds}×</strong> {word}</span>
      <button aria-label="More rounds" onClick={(e) => { e.stopPropagation(); setRounds(s.rounds + 1); }}><Icon name="plus" size={16} /></button>
    </span>
  );
  const opts: { kind: SectionKind; title: string; pattern: string; word?: string }[] = [
    { kind: 'circuit', title: 'Circuit', pattern: 'A B A B', word: 'through' },
    { kind: 'straight', title: 'Straight sets', pattern: 'A A B B', word: 'each' },
    { kind: 'once', title: 'One pass', pattern: 'each move once' },
  ];
  return (
    <Sheet open onClose={onClose} title={`How ${s.name} runs`} footer={<button className="btn primary block-btn" onClick={onClose}>Done</button>}>
      <div className="how-options" role="radiogroup" aria-label="How it runs">
        {opts.map((o) => (
          <div key={o.kind} className={'how-opt' + (s.kind === o.kind ? ' on' : '')}>
            <button role="radio" aria-checked={s.kind === o.kind} className="how-pick" onClick={() => set((x) => { x.kind = o.kind; })} data-testid={`how-${o.kind}`}>
              <strong>{o.title}</strong><small>{o.pattern}</small>
            </button>
            {o.word && s.kind === o.kind && <Stepper word={o.word} />}
          </div>
        ))}
      </div>
      <p className="how-sentence big" role="status">{howSentence(s)}</p>
    </Sheet>
  );
}

export function MoveInfo({ e }: { e?: Exercise }) {
  if (!e) return null;
  return (
    <div className="move-info">
      <p className="muted small">{[e.category, e.focus, equipmentText(e)].filter(Boolean).join(' · ')}</p>
      {e.cue ? <p className="cue">“{e.cue}”</p> : <p className="warn-text">No coaching cue yet.</p>}
      {(e.easier || e.harder) && <p className="small">{e.easier && <>Easier: {e.easier}. </>}{e.harder && <>Harder: {e.harder}.</>}</p>}
      {e.demoUrl && <WatchHow url={e.demoUrl} name={e.name} />}
    </div>
  );
}

function BlockRow({ block, fallback, closing, kicker, onEdit, testId, inner }: { block: Block | null; fallback: string; closing?: boolean; kicker?: string; onEdit: () => void; testId?: string; inner?: boolean }) {
  const secs = block ? block.items.reduce((t, i) => t + i.seconds, 0) : 0;
  return (
    <button className={'block-row' + (closing ? ' closing' : '') + (block ? '' : ' none') + (kicker || inner ? ' inner' : '')} onClick={onEdit} data-testid={testId ?? (closing ? 'closing-block' : 'between-block')}>
      <span className="block-main">
        <span className="block-kicker">{kicker ?? (closing ? 'Then, to finish' : 'Then')}</span>
        {block ? (
          <>
            <strong>{block.name} · {fmt(secs)}</strong>
            <span className="muted small">{summarizeItems(block)}</span>
          </>
        ) : <span className="muted">{fallback}</span>}
      </span>
      <Icon name="chevron" size={18} />
    </button>
  );
}

/** A block in one short line: "Plank 1:00 · 14 stretches × 0:30" (each stretch is still listed in its sheet). */
function summarizeItems(b: Block): string {
  // The warm-up: "8 moves × 0:20 · Break 1:00".
  const moves = b.items.filter((i) => i.kind === 'work');
  if (b.preset === 'warm-up' && moves.length > 2 && moves.every((i) => i.seconds === moves[0]!.seconds)) {
    return [`${moves.length} moves × ${fmt(moves[0]!.seconds)}`, ...b.items.filter((i) => i.kind === 'rest').map((i) => `${i.name} ${fmt(i.seconds)}`)].join(' · ');
  }
  const isStretch = (i: Block['items'][number]) => /^Stretch \d+$/.test(i.name) || STRETCHES.names.includes(i.name);
  const stretches = b.items.filter(isStretch);
  const others = b.items.filter((i) => !isStretch(i)).map((i) => `${i.name} ${fmt(i.seconds)}`);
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

function RoundStepper({ label, value, min, onChange }: { label: string; value: number; min: number; onChange: (v: number) => void }) {
  return (
    <span className="round-field">
      <span className="tf-label">{label}</span>
      <span className="stepper">
        <button aria-label={`${label} minus 5 seconds`} onClick={() => onChange(Math.max(min, value - 5))}><Icon name="minus" size={14} /></button>
        <span className="tnum"><strong>{fmt(value)}</strong></span>
        <button aria-label={`${label} plus 5 seconds`} onClick={() => onChange(Math.min(600, value + 5))}><Icon name="plus" size={14} /></button>
      </span>
    </span>
  );
}

function TimingSheet({ w, at, onClose, edit }: { w: Workout; at: { si?: number; mi?: number }; onClose: () => void; edit: (fn: Patch) => void }) {
  const s = at.si !== undefined ? w.sections[at.si] : undefined;
  const m = s && at.mi !== undefined ? s.moves[at.mi] : undefined;
  const work = m?.work ?? s?.work ?? w.work;
  const rest = m?.rest ?? s?.rest ?? w.rest;
  const restLabel = s?.stations ? 'Switch' : 'Rest';
  const scope = m ? 'this move' : s ? s.name : 'the whole workout';
  const perRound = !m && !!s?.roundTiming?.length;
  const canPerRound = !m && !!s && s.kind !== 'once' && s.rounds > 1;
  const apply = (k: 'work' | 'rest', v: number) => edit((d) => {
    if (at.si === undefined) d[k] = v;
    else if (at.mi === undefined) d.sections[at.si]![k] = v;
    else d.sections[at.si]!.moves[at.mi]![k] = v;
  });
  const reset = () => edit((d) => {
    if (at.si === undefined) return;
    const target = at.mi === undefined ? d.sections[at.si]! : d.sections[at.si]!.moves[at.mi]!;
    target.work = undefined; target.rest = undefined;
    if (at.mi === undefined) delete (target as Section).roundTiming;
  });
  const setPerRound = (on: boolean) => edit((d) => {
    const x = d.sections[at.si!]!;
    if (on) x.roundTiming = Array.from({ length: x.rounds }, () => ({ work: x.work ?? d.work, rest: x.rest ?? d.rest }));
    else delete x.roundTiming;
  });
  const setRound = (r: number, k: 'work' | 'rest', v: number) => edit((d) => { d.sections[at.si!]!.roundTiming![r]![k] = v; });
  return (
    <Sheet open onClose={onClose} title={`Timing · ${scope}`} footer={<button className="btn primary block-btn" onClick={onClose}>Done</button>}>
      {canPerRound && (
        <div className="seg two" role="radiogroup" aria-label="Timing by round">
          <button role="radio" aria-checked={!perRound} className={!perRound ? 'on' : ''} onClick={() => setPerRound(false)}>Same every round</button>
          <button role="radio" aria-checked={perRound} className={perRound ? 'on' : ''} onClick={() => setPerRound(true)} data-testid="per-round">Different each round</button>
        </div>
      )}
      {perRound ? (
        <ol className="round-list" data-testid="round-list">
          {s!.roundTiming!.slice(0, s!.rounds).map((r, i) => (
            <li key={i}>
              <span className="round-name">Round {i + 1}{r.label ? <small> · {r.label}</small> : null}</span>
              <RoundStepper label="Work" value={r.work} min={5} onChange={(v) => setRound(i, 'work', v)} />
              <RoundStepper label={restLabel} value={r.rest} min={0} onChange={(v) => setRound(i, 'rest', v)} />
            </li>
          ))}
        </ol>
      ) : (
        <>
          <TimeField label="Work" value={work} presets={WORK_PRESETS} min={5} onChange={(v) => apply('work', v)} />
          <TimeField label={restLabel} value={rest} presets={REST_PRESETS} min={0} onChange={(v) => apply('rest', v)} />
        </>
      )}
      {at.si !== undefined && <button className="btn ghost" onClick={reset}>Use the workout’s {w.work}s / {w.rest}s</button>}
      <p className="hint">
        {at.si === undefined ? 'Default for every move unless a set, round or move says otherwise.'
          : m ? `Applies to this move only${s?.roundTiming?.length ? ', in every round' : ''}.`
          : perRound ? 'Each round can have its own work and switch times. A move’s own timing still wins.'
          : 'Applies to every move in this set unless a move says otherwise.'}
      </p>
    </Sheet>
  );
}

/** The warm-up (`warmup`), between sets (`si`), between rounds (`si` + `between`), or the closing (neither). */
function BlockSheet({ w, si, between, warmup, bank, onClose, edit, onItemDeleted }: { w: Workout; si?: number; between?: boolean; warmup?: boolean; bank: Exercise[]; onClose: () => void; edit: (fn: Patch) => void; onItemDeleted: (blockId: string, at: number, item: BlockItem) => void }) {
  const closing = si === undefined && !warmup;
  const sec = si !== undefined ? w.sections[si] : undefined;
  const block = warmup ? w.warmup ?? null : closing ? w.closing : between ? sec!.betweenRounds ?? null : sec!.after;
  const target = (d: Workout) => (warmup ? d.warmup ?? null : closing ? d.closing : between ? d.sections[si!]!.betweenRounds ?? null : d.sections[si!]!.after);
  const setBlock = (b: Block | null, all = false) => edit((d) => {
    if (warmup) d.warmup = b;
    else if (closing) d.closing = b;
    else if (between) d.sections[si!]!.betweenRounds = b;
    else if (all) d.sections.forEach((s, i) => { if (i < d.sections.length - 1) s.after = b ? { ...structuredClone(b), id: uid('blk') } : null; });
    else d.sections[si!]!.after = b;
  });
  // An edited warm-up stays the warm-up (its name and its place); the other blocks become custom.
  const setItems = (fn: (b: Block) => void) => edit((d) => { const b = target(d); if (b) { fn(b); if (!warmup) b.preset = 'custom'; } });
  const [applyAll, setApplyAll] = useState(true);
  const roundRest = (sec?.stations ? 'switch' : 'rest');
  const named = (b: Block, name: string) => ({ ...b, name });
  // Annie's own warm-up and stretches (Settings → Admin → Warm-up & stretches), else the built-in ones.
  const r = routines();
  const yourWarmup = () => (r?.warmup ? { ...structuredClone(r.warmup), id: uid('blk'), items: r.warmup.items.map((it) => ({ ...it, id: uid('it') })) } : defaultWarmup());
  const presets: { label: string; sub: string; make: () => Block | null }[] = warmup
    ? [
        { label: 'Your warm-up', sub: summarizeItems(yourWarmup()), make: yourWarmup },
        { label: 'None', sub: 'Start straight into the first set', make: () => null },
      ]
    : closing
    ? [
        { label: 'Plank & stretch', sub: summarizeItems(plankAndStretches(r)), make: () => plankAndStretches(r) },
        { label: 'Stretch', sub: summarizeItems(stretchesOnly(r)), make: () => stretchesOnly(r) },
        { label: 'None', sub: 'End after the last set', make: () => null },
      ]
    : between
      ? [
          { label: 'Run & break (Friday Circuit)', sub: summarizeItems(betweenRounds()), make: betweenRounds },
          { label: 'Rest 1:00', sub: '', make: () => named(plainRest(60), 'Between rounds') },
          { label: 'Rest 2:00', sub: '', make: () => named(plainRest(120), 'Between rounds') },
          { label: `Normal ${roundRest}`, sub: sec && normalRestText(w, sec) ? `Just the usual ${normalRestText(w, sec)} ${roundRest} between rounds` : `No ${roundRest} between rounds`, make: () => null },
        ]
      : [
          { label: 'Between sets (4x2 / 3x3)', sub: summarizeItems(classTransition()), make: classTransition },
          { label: 'Rest 2:30', sub: 'As on your cards', make: () => plainRest(150) },
          { label: 'Rest 2:00', sub: '', make: () => plainRest(120) },
          { label: 'Rest 3:00', sub: '', make: () => plainRest(180) },
          { label: 'Normal rest', sub: `Just the ${sec?.rest ?? w.rest}s rest`, make: () => null },
        ];
  const title = warmup ? 'Warm-up' : closing ? 'Closing' : between ? `Between rounds · ${sec!.name}` : `After ${sec!.name}`;
  return (
    <Sheet open onClose={onClose} title={title} footer={<button className="btn primary block-btn" onClick={onClose}>Done</button>}>
      <div className="preset-list">
        {presets.map((p) => {
          const made = p.make();
          const on = (block?.preset ?? null) === (made?.preset ?? null) && (made?.items.length ?? 0) === (block?.items.length ?? 0) && (block?.items[0]?.seconds ?? 0) === (made?.items[0]?.seconds ?? 0);
          return (
            <button key={p.label} className={'preset-card' + (on ? ' on' : '')} onClick={() => setBlock(p.make(), !closing && !between && !warmup && applyAll)}>
              <strong>{p.label}</strong>{p.sub && <span className="muted small">{p.sub}</span>}
            </button>
          );
        })}
      </div>
      {!closing && !between && !warmup && <label className="check"><input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} /> Apply a preset between every set</label>}
      {between && <p className="hint">Runs after every round except the last, in place of that round’s last {roundRest}.</p>}
      {warmup && <p className="hint">Plays right after “Starting in 10 seconds”. Change the warm-up for every new workout in Settings → Admin → Warm-up &amp; stretches.</p>}
      {closing && <p className="hint">Change the stretches for every new workout in Settings → Admin → Warm-up &amp; stretches.</p>}
      {block && <RoutineItems block={block} bank={bank} setItems={setItems} addMoves={warmup || closing} addSeconds={warmup ? 20 : 30}
        onDelete={(at, item) => onItemDeleted(block.id, at, item)} />}
    </Sheet>
  );
}
