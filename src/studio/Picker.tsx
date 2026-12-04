import { useMemo, useState } from 'react';
import { CATEGORIES, EQUIPMENT, GROUPS, searchBank } from '../../shared/bank';
import { uid } from '../../shared/templates';
import type { Category, Equipment, Exercise, Group } from '../../shared/types';
import { saveExercise, useStore } from '../store';
import { MoveThumb } from '../ui/Art';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';
import { VideoUpload } from './VideoUpload';

// Interaction model borrowed from Setwise's ExercisePicker: tap moves to select them,
// numbered in tap order, one "Add N" button; swap mode is single-tap; search falls
// through to "Create “…”" inline. Bank content is Annie's only.

export function Picker({ open, onClose, onPick, swapFor, already, sectionName }: { open: boolean; onClose: () => void; onPick: (ids: string[]) => void; swapFor?: Exercise; already: string[]; sectionName: string }) {
  const bank = useStore((s) => s.bank.filter((e) => !e.oneOff));
  const [q, setQ] = useState('');
  // Swap opens on the swapped move's category; search still looks through everything.
  const [group, setGroup] = useState<Category | 'all'>(swapFor?.category ?? 'all');
  const [equip, setEquip] = useState<Equipment | 'all'>('all');
  const [picked, setPicked] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const swapping = !!swapFor;

  const results = useMemo(() => {
    // A search looks through everything; the suggested group only frames browsing (as in Setwise).
    const scoped = bank.filter((e) => (q.trim() || group === 'all' || e.category === group) && (equip === 'all' || e.equipment.includes(equip)));
    return searchBank(scoped, q);
  }, [bank, q, group, equip]);

  const choose = (e: Exercise) => {
    if (swapping) { onPick([e.id]); onClose(); return; }
    setPicked((p) => (p.includes(e.id) ? p.filter((x) => x !== e.id) : [...p, e.id]));
  };
  const byId = new Map(bank.map((e) => [e.id, e]));

  if (creating) {
    return (
      <Sheet open={open} onClose={onClose} title="New move" back={() => setCreating(false)}>
        <NewMoveForm initialName={q} onCancel={() => setCreating(false)} onSaved={(e) => {
          setCreating(false);
          if (swapping) { onPick([e.id]); onClose(); } else setPicked((p) => [...p, e.id]);
        }} />
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title={swapping ? `Swap ${swapFor!.name}` : `Add to ${sectionName}`}
      footer={!swapping && picked.length > 0 ? (
        <div className="picker-foot">
          <div className="picked-strip" aria-label="Selected, in order">
            {picked.map((id, i) => (
              <button key={id} className="picked-chip" onClick={() => setPicked((p) => p.filter((x) => x !== id))} aria-label={`Remove ${byId.get(id)?.name}`}>
                <span className="n">{i + 1}</span>{byId.get(id)?.name}<Icon name="x" size={12} />
              </button>
            ))}
          </div>
          <button className="btn primary block-btn" onClick={() => { onPick(picked); onClose(); }} data-testid="add-picked">Add {picked.length} {picked.length === 1 ? 'exercise' : 'exercises'}</button>
        </div>
      ) : undefined}
    >
      <div className="search">
        <Icon name="search" size={18} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Annie’s moves, muscles, equipment" aria-label="Search exercises" />
        {q && <button className="icon-btn subtle" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={16} /></button>}
      </div>
      <div className="filter-row" role="group" aria-label="Category">
        <button className={'chip-btn' + (group === 'all' ? ' on' : '')} onClick={() => setGroup('all')}>All</button>
        {CATEGORIES.filter((c) => bank.some((e) => e.category === c)).map((g) => <button key={g} className={'chip-btn' + (group === g ? ' on' : '')} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      <div className="filter-row" role="group" aria-label="Equipment">
        <button className={'chip-btn small' + (equip === 'all' ? ' on' : '')} onClick={() => setEquip('all')}>Any equipment</button>
        {EQUIPMENT.filter((q) => bank.some((e) => e.equipment.includes(q))).map((g) => <button key={g} className={'chip-btn small' + (equip === g ? ' on' : '')} onClick={() => setEquip(g)}>{g}</button>)}
        <button className="chip-btn small accent" onClick={() => setCreating(true)}><Icon name="plus" size={14} /> New move</button>
      </div>
      {!swapping && <p className="hint">Tap moves to select them — they’re added in the order you tap.</p>}
      {swapping && group !== 'all' && !q && <p className="hint">Showing {group} moves. Search looks through everything.</p>}
      <ul className="pick-list">
        {results.map((e) => {
          const order = picked.indexOf(e.id);
          const isIn = already.includes(e.id) && e.id !== swapFor?.id;
          return (
            <li key={e.id}>
              <button className={'pick-row' + (order >= 0 ? ' on' : '')} onClick={() => choose(e)} aria-pressed={swapping ? undefined : order >= 0} data-testid="pick-row">
                <MoveThumb e={e} size={40} />
                <span className="move-text">
                  <strong>{e.name}</strong>
                  <span className="muted small">{e.focus}{e.aliases.length ? ` · aka ${e.aliases.join(', ')}` : ''}</span>
                </span>
                {isIn && <span className="tag">In set</span>}
                {e.id === swapFor?.id && <span className="tag">Current</span>}
                {e.custom && <span className="tag">Yours</span>}
                {!swapping && <span className={'order-dot' + (order >= 0 ? ' on' : '')} aria-hidden="true">{order >= 0 ? order + 1 : ''}</span>}
              </button>
            </li>
          );
        })}
        {results.length === 0 && (
          <li className="empty-row">No moves match. <button className="link" onClick={() => setCreating(true)}>Create “{q.trim() || 'a new move'}”</button></li>
        )}
      </ul>
    </Sheet>
  );
}

export function NewMoveForm({ initialName = '', onSaved, onCancel, existing }: { initialName?: string; onSaved: (e: Exercise) => void; onCancel: () => void; existing?: Exercise }) {
  const [name, setName] = useState(existing?.name ?? initialName);
  const [groups, setGroups] = useState<Group[]>(existing?.groups ?? []);
  const [category, setCategory] = useState<Category | undefined>(existing?.category);
  const [equipment, setEquipment] = useState<Equipment[]>(existing?.equipment ?? ['Dumbbells']);
  const [cue, setCue] = useState(existing?.cue ?? '');
  const [aliases, setAliases] = useState(existing?.aliases.join(', ') ?? '');
  const [easier, setEasier] = useState(existing?.easier ?? '');
  const [harder, setHarder] = useState(existing?.harder ?? '');
  const [demo, setDemo] = useState(existing?.demoUrl ?? '');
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
      const e: Exercise = {
        ...existing, ...(liveExisting ? { video: liveExisting.video } : {}), id: existing?.id ?? uid('ex'), name: name.trim(), aliases: aliases.split(',').map((a) => a.trim()).filter(Boolean), groups, category, focus: existing?.focus ?? groups.join(' + '), equipment,
        cue: cue.trim(), easier: easier.trim() || undefined, harder: harder.trim() || undefined, demoUrl: demo.trim() || undefined,
        source: existing?.source ?? 'Added by Annie in the app', custom: existing ? existing.custom : true, oneOff: existing ? existing.oneOff : !toBank, artReview: existing?.artReview, sides: existing?.sides, switchNote: existing?.switchNote,
      };
      saveExercise(e);
      onSaved(e);
    }}>
      <label className="field"><span>Name (Annie’s name for it)</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Plank Row" autoFocus /></label>
      <label className="field"><span>Other names people search for</span><input value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="e.g. Renegade Row" /></label>
      <fieldset className="field"><legend>Category</legend><div className="filter-row wrap" role="radiogroup" aria-label="Category">{CATEGORIES.map((c) => <button type="button" role="radio" aria-checked={category === c} key={c} className={'chip-btn' + (category === c ? ' on' : '')} onClick={() => setCategory(c)}>{c}</button>)}</div></fieldset>
      <fieldset className="field"><legend>Muscle groups</legend><div className="filter-row wrap">{GROUPS.map((g) => <button type="button" key={g} className={'chip-btn' + (groups.includes(g) ? ' on' : '')} onClick={() => setGroups(toggle(groups, g))}>{g}</button>)}</div></fieldset>
      <fieldset className="field"><legend>Equipment</legend><div className="filter-row wrap">{EQUIPMENT.map((g) => <button type="button" key={g} className={'chip-btn' + (equipment.includes(g) ? ' on' : '')} onClick={() => setEquipment(toggle(equipment, g))}>{g}</button>)}</div></fieldset>
      <label className="field"><span>Coaching cue (one line)</span><input value={cue} onChange={(e) => setCue(e.target.value)} placeholder="e.g. Plank on the dumbbells, row without rocking." /></label>
      <div className="field-pair">
        <label className="field"><span>Easier (optional)</span><input value={easier} onChange={(e) => setEasier(e.target.value)} /></label>
        <label className="field"><span>Harder (optional)</span><input value={harder} onChange={(e) => setHarder(e.target.value)} /></label>
      </div>
      <label className="field"><span>Demo video link (optional): YouTube or any https video, including one of you doing it</span><input value={demo} onChange={(e) => setDemo(e.target.value)} inputMode="url" placeholder="https://youtu.be/…" aria-invalid={!demoOk} data-testid="demo-link" />{!demoOk && <small className="warn-text">Links must start with https://</small>}</label>
      {existing && !existing.oneOff
        ? <VideoUpload exercise={liveExisting ?? existing} />
        : <p className="hint">Save the move first, then you can add your own form video from your phone.</p>}
      {!existing && <label className="check"><input type="checkbox" checked={toBank} onChange={(e) => setToBank(e.target.checked)} /> Save to my exercise bank</label>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={!ok}>{existing ? 'Save' : 'Add move'}</button>
      </div>
    </form>
  );
}
