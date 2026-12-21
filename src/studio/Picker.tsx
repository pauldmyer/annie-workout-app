import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, EQUIPMENT, GROUPS, searchBank } from '../../shared/bank';
import { uid } from '../../shared/templates';
import type { Category, Equipment, Exercise, Group } from '../../shared/types';
import { saveExercise, setFavorite, useStore } from '../store';
import { recentMoves } from '../../shared/builder-tools';
import { MoveThumb } from '../ui/Art';
import { Icon } from '../ui/icons';
import { isTouch, Sheet } from '../ui/Sheet';
import { VideoUpload } from './VideoUpload';
import type { LinkExercise } from '../../shared/claude-link';

// Interaction model borrowed from Setwise's ExercisePicker: tap moves to select them,
// numbered in tap order, one "Add N" button; swap mode is single-tap; search falls
// through to "Create “…”" inline. Bank content is Annie's only.

/**
 * The star on a move (picker and Exercises): a favorite shows at the top of the picker. Kept on the
 * server with the move, so it's the same on her phone and laptop.
 */
export function FavStar({ e }: { e: Exercise }) {
  const on = !!e.favorite;
  return (
    <button type="button" className={'icon-btn star-btn' + (on ? ' on' : '')} aria-pressed={on} aria-label={`Favorite: ${e.name}`}
      onClick={() => setFavorite(e, !on)} data-testid="fav-star">
      <Icon name="star" size={22} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

/**
 * `swapMissing`: picking for a move Claude's link named that isn't in the bank (its name, shown, never searched for her).
 * `workoutId`: the workout being built (Recent leaves its own moves out: they're already in front of her).
 * `orFor`: picking a move's "or" choice ("Bike or …"): one move, any move but that one.
 *
 * Browsing (no search): Favorites, then Recent (Dec 10 2026), then every move. The category and
 * equipment chips narrow all three; a search looks through everything, in one list.
 */
/** What the picker hands back: a move, with its "or" choice if two were joined in the selected strip. */
export interface Pick { exerciseId: string; or?: string }

export function Picker({ open, onClose, onPick, swapFor, swapMissing, orFor, already, sectionName, workoutId }: { open: boolean; onClose: () => void; onPick: (picks: Pick[]) => void; swapFor?: Exercise; swapMissing?: string; orFor?: Exercise; already: string[]; sectionName: string; workoutId?: string }) {
  const bank = useStore((s) => s.bank.filter((e) => !e.oneOff && e.id !== orFor?.id));
  const workouts = useStore((s) => s.workouts);
  const sent = useStore((s) => s.publications);
  const [q, setQ] = useState('');
  // Swap opens on the swapped move's category; search still looks through everything.
  const [group, setGroup] = useState<Category | 'all'>(swapFor?.category ?? 'all');
  const [equip, setEquip] = useState<Equipment | 'all'>('all');
  // In tap order. Two neighbors joined with "or" in the selected strip become one "Bike or Run" move (Luke, Dec 11 2026).
  const [picked, setPicked] = useState<Pick[]>([]);
  const orderOf = (id: string) => picked.findIndex((p) => p.exerciseId === id || p.or === id);
  // An "or" choice is confirmed with a button, not picked on the tap (Luke, Dec 11 2026: closing on the
  // tap felt abrupt, and he'd reach for a confirm button and hit Preview & send instead).
  const [chosen, setChosen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  // A move just made here: said in a line at the top, so it's clear it's picked (Luke, Dec 21 2026).
  const [made, setMade] = useState<string | null>(null);
  const swapping = !!swapFor || swapMissing !== undefined || !!orFor;

  const results = useMemo(() => {
    // A search looks through everything; the suggested group only frames browsing (as in Setwise).
    const scoped = bank.filter((e) => (q.trim() || group === 'all' || e.category === group) && (equip === 'all' || e.equipment.includes(equip)));
    return searchBank(scoped, q);
  }, [bank, q, group, equip]);
  const browsing = !q.trim();
  const fits = (e: Exercise) => (group === 'all' || e.category === group) && (equip === 'all' || e.equipment.includes(equip));
  const favorites = browsing ? bank.filter((e) => e.favorite && fits(e)).sort((a, b) => a.name.localeCompare(b.name)) : [];
  const anyFavorite = bank.some((e) => e.favorite);
  const recent = useMemo(() => {
    if (!browsing) return [];
    const ok = new Map(bank.map((e) => [e.id, e]));
    // A favorite is already just above, so Recent shows other moves.
    return recentMoves(workouts, sent, (id) => { const e = ok.get(id); return !!e && !e.favorite && fits(e); }, { exclude: workoutId }).map((id) => ok.get(id)!);
  }, [bank, workouts, sent, workoutId, browsing, group, equip]);

  const choose = (e: Exercise) => {
    if (orFor) { setChosen((c) => (c === e.id ? null : e.id)); return; }
    if (swapping) { onPick([{ exerciseId: e.id }]); onClose(); return; }
    setPicked((p) => {
      const at = p.findIndex((x) => x.exerciseId === e.id || x.or === e.id);
      if (at < 0) return [...p, { exerciseId: e.id }];
      // Untapping half of an "or" pair leaves the other half picked on its own.
      const x = p[at]!;
      const rest = x.or ? [{ exerciseId: x.exerciseId === e.id ? x.or : x.exerciseId }] : [];
      return [...p.slice(0, at), ...rest, ...p.slice(at + 1)];
    });
  };
  const byId = new Map(bank.map((e) => [e.id, e]));

  if (creating) {
    return (
      <Sheet open={open} onClose={onClose} title="New move" back={() => setCreating(false)}>
        <NewMoveForm initialName={q} onCancel={() => setCreating(false)} onSaved={(e) => {
          setCreating(false);
          if (orFor) setChosen(e.id);
          else if (swapping) { onPick([{ exerciseId: e.id }]); onClose(); } else setPicked((p) => [...p, { exerciseId: e.id }]);
          if (!swapping || orFor) setMade(e.name);
        }} />
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title={swapFor ? `Swap ${swapFor.name}` : orFor ? `${orFor.name} or…` : swapping ? `Pick a move for “${swapMissing}”` : `Add to ${sectionName}`}
      footer={orFor ? (
        <div className="picker-foot">
          <button className="btn primary block-btn" disabled={!chosen} onClick={() => { if (chosen) { onPick([{ exerciseId: chosen }]); onClose(); } }} data-testid="confirm-or">
            {chosen ? `Use “${orFor.name} or ${byId.get(chosen)?.name}”` : 'Pick the other choice'}
          </button>
        </div>
      ) : !swapping && picked.length > 0 ? (
        <div className="picker-foot">
          <div className="picked-strip" aria-label="Selected, in order">
            {picked.map((p, i) => {
              const a = byId.get(p.exerciseId)?.name, b = p.or ? byId.get(p.or)?.name : undefined;
              const next = picked[i + 1];
              return (
                <Fragment key={p.exerciseId}>
                  <button className="picked-chip" onClick={() => setPicked((x) => x.filter((_, k) => k !== i))} aria-label={`Remove ${b ? `${a} or ${b}` : a}`} data-testid="picked-chip">
                    <span className="n">{i + 1}</span>{b ? `${a} or ${b}` : a}<Icon name="x" size={12} />
                  </button>
                  {/* Join two neighbors into one "or" move: either one, same time. */}
                  {!p.or && next && !next.or && (
                    <button className="picked-or" onClick={() => setPicked((x) => [...x.slice(0, i), { exerciseId: p.exerciseId, or: next.exerciseId }, ...x.slice(i + 2)])}
                      aria-label={`Make it ${a} or ${byId.get(next.exerciseId)?.name}`} data-testid="join-or">or</button>
                  )}
                </Fragment>
              );
            })}
          </div>
          {picked.filter((p) => !p.or).length > 1 && !picked.some((p) => p.or) && <p className="hint small picked-hint">Tap <strong>or</strong> between two to make one move with a choice (“Bike or Run”).</p>}
          <button className="btn primary block-btn" onClick={() => { onPick(picked); onClose(); }} data-testid="add-picked">Add {picked.length} {picked.length === 1 ? 'exercise' : 'exercises'}</button>
        </div>
      ) : undefined}
    >
      <div className="search">
        <Icon name="search" size={18} />
        {/* Straight into search on a laptop; not on a phone, where it would open the keyboard over the list (Luke, Dec 11 2026). */}
        <input autoFocus={!isTouch()} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search moves, muscles, equipment" aria-label="Search exercises" />
        {q && <button className="icon-btn subtle" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={16} /></button>}
      </div>
      {/* Not in her exercises yet? Make it right here and it's picked, without leaving the workout (Luke, Dec 21 2026). */}
      <button className="pick-create" onClick={() => setCreating(true)} data-testid="pick-create">
        <Icon name="plus" size={18} /> {q.trim() ? `Create “${q.trim()}”` : 'Create a new move'}
      </button>
      {made && (
        <p className="pick-made" role="status" data-testid="pick-made">
          <Icon name="check" size={16} /> “{made}” is saved to your exercises and {orFor ? 'chosen: tap Use below.' : 'picked: tap Add below to put it in the workout.'}
        </p>
      )}
      <div className="filter-row" role="group" aria-label="Category">
        <button className={'chip-btn' + (group === 'all' ? ' on' : '')} onClick={() => setGroup('all')}>All</button>
        {CATEGORIES.filter((c) => bank.some((e) => e.category === c)).map((g) => <button key={g} className={'chip-btn' + (group === g ? ' on' : '')} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      <div className="filter-row" role="group" aria-label="Equipment">
        <button className={'chip-btn small' + (equip === 'all' ? ' on' : '')} onClick={() => setEquip('all')}>Any equipment</button>
        {EQUIPMENT.filter((q) => bank.some((e) => e.equipment.includes(q))).map((g) => <button key={g} className={'chip-btn small' + (equip === g ? ' on' : '')} onClick={() => setEquip(g)}>{g}</button>)}
      </div>
      {!swapping && <p className="hint">Tap moves to select them — they’re added in the order you tap.</p>}
      {orFor && <p className="hint">Pick what clients can do instead of {orFor.name}, then tap Use below.</p>}
      {swapping && group !== 'all' && !q && <p className="hint">Showing {group} moves. Search looks through everything.</p>}
      {browsing && (favorites.length > 0 || !anyFavorite) && (
        <>
          <h3 className="pick-head" id="pick-fav-h">Favorites</h3>
          {favorites.length ? (
            <ul className="pick-list" aria-labelledby="pick-fav-h" data-testid="pick-favorites">
              {favorites.map((e) => <PickRow key={e.id} e={e} testId="pick-fav" order={orFor ? (chosen === e.id ? 0 : -1) : orderOf(e.id)} swapping={swapping && !orFor} check={!!orFor} swapFor={swapFor} already={already} onChoose={choose} />)}
            </ul>
          ) : <p className="hint" data-testid="no-favorites">Tap the <Icon name="star" size={14} /> on a move to keep it here, at the top.</p>}
        </>
      )}
      {recent.length > 0 && (
        <>
          <h3 className="pick-head" id="pick-recent-h">Recent</h3>
          <ul className="pick-list" aria-labelledby="pick-recent-h" data-testid="pick-recent">
            {recent.map((e) => <PickRow key={e.id} e={e} testId="pick-recent-row" order={orFor ? (chosen === e.id ? 0 : -1) : orderOf(e.id)} swapping={swapping && !orFor} check={!!orFor} swapFor={swapFor} already={already} onChoose={choose} />)}
          </ul>
        </>
      )}
      {browsing && (favorites.length > 0 || recent.length > 0 || !anyFavorite) && <h3 className="pick-head">{group === 'all' ? 'All moves' : `All ${group} moves`}</h3>}
      <ul className="pick-list" data-testid="pick-all">
        {results.map((e) => <PickRow key={e.id} e={e} testId="pick-row" order={orFor ? (chosen === e.id ? 0 : -1) : orderOf(e.id)} swapping={swapping && !orFor} check={!!orFor} swapFor={swapFor} already={already} onChoose={choose} />)}
        {results.length === 0 && (
          <li className="empty-row">No moves match. Tap <strong>{q.trim() ? `Create “${q.trim()}”` : 'Create a new move'}</strong> above to add it.</li>
        )}
      </ul>
    </Sheet>
  );
}

/** One move in the picker: tap to pick it (numbered in tap order), and its star. The same move can be in Favorites or Recent and in the full list: picking it in one picks it in all. */
function PickRow({ e, testId, order, swapping, swapFor, already, onChoose, check }: { e: Exercise; testId: string; order: number; swapping: boolean; swapFor?: Exercise; already: string[]; onChoose: (e: Exercise) => void; check?: boolean }) {
  const isIn = already.includes(e.id) && e.id !== swapFor?.id;
  return (
    <li className="pick-item">
      <button className={'pick-row' + (order >= 0 ? ' on' : '')} onClick={() => onChoose(e)} aria-pressed={swapping ? undefined : order >= 0} data-testid={testId}>
        <MoveThumb e={e} size={40} />
        <span className="move-text">
          <strong>{e.name}</strong>
          <span className="muted small">{e.focus}{e.aliases.length ? ` · aka ${e.aliases.join(', ')}` : ''}</span>
        </span>
        {isIn && <span className="tag">In set</span>}
        {e.id === swapFor?.id && <span className="tag">Current</span>}
        {e.custom && <span className="tag">Yours</span>}
        {!swapping && <span className={'order-dot' + (order >= 0 ? ' on' : '')} aria-hidden="true">{order >= 0 ? (check ? '✓' : order + 1) : ''}</span>}
      </button>
      <FavStar e={e} />
    </li>
  );
}

/**
 * `prefill`: a new move from Claude's "Open in app" link, in Annie's words. Nothing is saved until she
 * taps Save; fields the form doesn't show (sides, muscles…) are listed and saved with it. `same`: a
 * move she already has by that name (pointed out, never merged).
 */
export function NewMoveForm({ initialName = '', onSaved, onCancel, existing, prefill, same }: { initialName?: string; onSaved: (e: Exercise) => void; onCancel: () => void; existing?: Exercise; prefill?: LinkExercise; same?: Exercise }) {
  const start = existing ?? prefill;
  const [name, setName] = useState(start?.name ?? initialName);
  const [groups, setGroups] = useState<Group[]>(start?.groups ?? []);
  const [category, setCategory] = useState<Category | undefined>(start?.category);
  // Claude's move without equipment starts with none ticked: she says what it needs.
  const [equipment, setEquipment] = useState<Equipment[]>(start?.equipment ?? (prefill ? [] : ['Dumbbells']));
  const [cue, setCue] = useState(start?.cue ?? '');
  const [aliases, setAliases] = useState(start?.aliases?.join(', ') ?? '');
  const [easier, setEasier] = useState(start?.easier ?? '');
  const [harder, setHarder] = useState(start?.harder ?? '');
  const [demo, setDemo] = useState(start?.demoUrl ?? '');
  const [toBank, setToBank] = useState(true);
  // The live copy (a video upload updates it while this form is open).
  const liveExisting = useStore((s) => (existing ? s.bank.find((x) => x.id === existing.id) : undefined));
  const demoOk = !demo || /^https:\/\/\S+$/i.test(demo.trim());
  const ok = name.trim().length > 1 && !!category && groups.length > 0 && demoOk;
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <form className="form" onSubmit={(ev) => {
      ev.preventDefault();
      if (!ok) return;
      const fromLink = prefill && !existing ? {
        equipmentEither: prefill.equipmentEither, primaryMuscle: prefill.primaryMuscle, secondaryMuscles: prefill.secondaryMuscles,
        sides: prefill.sides, switchNote: prefill.switchNote, spoken: prefill.spoken,
      } : {};
      const e: Exercise = {
        ...existing, ...(liveExisting ? { video: liveExisting.video } : {}), id: existing?.id ?? uid('ex'), name: name.trim(), aliases: aliases.split(',').map((a) => a.trim()).filter(Boolean), groups, category, focus: existing?.focus ?? prefill?.focus ?? groups.join(' + '), equipment,
        cue: cue.trim(), easier: easier.trim() || undefined, harder: harder.trim() || undefined, demoUrl: demo.trim() || undefined,
        source: existing?.source ?? (prefill ? 'Written with Claude, checked and saved by Annie in the app' : 'Added by Annie in the app'), custom: existing ? existing.custom : true, oneOff: existing ? existing.oneOff : prefill ? false : !toBank, artReview: existing?.artReview, sides: existing?.sides, switchNote: existing?.switchNote,
        ...fromLink,
      };
      // Leave out what isn't set (the server stores exactly this).
      for (const k of Object.keys(e) as (keyof Exercise)[]) if (e[k] === undefined) delete e[k];
      saveExercise(e);
      onSaved(e);
    }}>
      {prefill && !existing && <p className="claude-note small" data-testid="claude-exercise-note"><strong>From Claude: check this move.</strong> Change anything you like. Nothing is saved until you tap Save.</p>}
      {same && !existing && <p className="warn-text small" data-testid="claude-same">You already have “{same.name}” in your exercises. Saving makes a second move; close this to keep just the one.</p>}
      <label className="field"><span>Name (what you call it)</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Plank Row" autoFocus={!isTouch()} autoComplete="off" autoCapitalize="words" data-testid="move-name" /></label>
      <label className="field"><span>Other names people search for</span><input value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="e.g. Renegade Row" /></label>
      <fieldset className="field"><legend>Category</legend><div className="filter-row wrap" role="radiogroup" aria-label="Category">{CATEGORIES.map((c) => <button type="button" role="radio" aria-checked={category === c} key={c} className={'chip-btn' + (category === c ? ' on' : '')} onClick={() => setCategory(c)}>{c}</button>)}</div></fieldset>
      <fieldset className="field"><legend>Muscle groups</legend><div className="filter-row wrap" role="group" aria-label="Muscle groups">{GROUPS.map((g) => <button type="button" key={g} aria-pressed={groups.includes(g)} className={'chip-btn' + (groups.includes(g) ? ' on' : '')} onClick={() => setGroups(toggle(groups, g))}>{g}</button>)}</div></fieldset>
      <fieldset className="field"><legend>Equipment</legend><div className="filter-row wrap" role="group" aria-label="Equipment">{EQUIPMENT.map((g) => <button type="button" key={g} aria-pressed={equipment.includes(g)} className={'chip-btn' + (equipment.includes(g) ? ' on' : '')} onClick={() => setEquipment(toggle(equipment, g))}>{g}</button>)}</div></fieldset>
      <label className="field"><span>Coaching cue (one line)</span><GrowingText value={cue} onChange={setCue} placeholder="e.g. Plank on the dumbbells, row without rocking." testId="cue" /></label>
      <div className="field-pair">
        <label className="field"><span>Easier (optional)</span><input value={easier} onChange={(e) => setEasier(e.target.value)} /></label>
        <label className="field"><span>Harder (optional)</span><input value={harder} onChange={(e) => setHarder(e.target.value)} /></label>
      </div>
      <label className="field"><span>Demo video link (optional): YouTube or any https video, including one of you doing it</span><input value={demo} onChange={(e) => setDemo(e.target.value)} inputMode="url" placeholder="https://youtu.be/…" aria-invalid={!demoOk} data-testid="demo-link" />{!demoOk && <small className="warn-text">Links must start with https://</small>}</label>
      {existing && !existing.oneOff
        ? <VideoUpload exercise={liveExisting ?? existing} />
        : <p className="hint">Save the move first, then you can add your own form video from your phone.</p>}
      {prefill && !existing && <ClaudeExtras p={prefill} />}
      {!existing && !prefill && <label className="check"><input type="checkbox" checked={toBank} onChange={(e) => setToBank(e.target.checked)} /> Save to my exercise bank</label>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={!ok} data-testid="new-move-save">{existing || prefill ? 'Save' : 'Add move'}</button>
      </div>
    </form>
  );
}

/** What Claude's move says that the form has no field for: saved with it as written. */
function ClaudeExtras({ p }: { p: LinkExercise }) {
  const SIDES = { alternating: 'Alternating', 'switch-each-round': 'Switch sides each round', 'switch-midway': 'Switch sides halfway' } as const;
  const rows: [string, string][] = [];
  if (p.focus) rows.push(['Label under the name', p.focus]);
  if (p.primaryMuscle || p.secondaryMuscles?.length) rows.push(['Muscles', [p.primaryMuscle, ...(p.secondaryMuscles ?? [])].filter(Boolean).join(', ')]);
  if (p.equipmentEither) rows.push(['Equipment', 'Any one of those ticked']);
  if (p.sides) rows.push(['Sides', SIDES[p.sides] + (p.switchNote ? ` (${p.switchNote})` : '')]);
  else if (p.switchNote) rows.push(['Sides', p.switchNote]);
  if (p.spoken) rows.push(['The timer says', `Start ${p.spoken}.`]);
  if (!rows.length) return null;
  return (
    <dl className="facts claude-extras" data-testid="claude-extras">
      {rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
    </dl>
  );
}

/**
 * One line of text that wraps instead of being cut off (the coaching cue): grows to fit, and Return
 * finishes rather than adding a line, so it stays one line of text, as before.
 */
function GrowingText({ value, onChange, placeholder, testId }: { value: string; onChange: (v: string) => void; placeholder?: string; testId?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea ref={ref} rows={1} className="grow-text" value={value} placeholder={placeholder} enterKeyHint="done" data-testid={testId}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
  );
}
