import { useEffect, useState } from 'react';
import { go } from '../App';
import { buildDraft, decodeLink, exerciseDraft, extractCode, isFromClaude, LINK_ROUTE, missingMoves, resolveSend, type Decoded, type SendPlan } from '../../shared/claude-link';
import { classLabel } from '../../shared/classes';
import type { Exercise, Workout } from '../../shared/types';
import { createWorkout, dayLabel, getState, localDate, routines, useStore } from '../store';
import { Icon } from '../ui/icons';
import { BankPage } from './Bank';
import { StudioFrame } from './StudioFrame';

// "Open in app" links and codes from Claude (docs/family-project-plan.md §7; shared/claude-link.ts).
// A workout link makes a NEW draft and opens the builder; an exercise link opens the new-move form.
// Nothing is sent or saved until the trainer taps Send or Save. Trainers only: src/App.tsx shows
// clients "This page isn't available" for every Studio address, this one included.

// ── This device's memory of a link (localStorage; nothing about it goes to the server) ──

const PLAN = (workoutId: string) => `claude-send:${workoutId}`;
const OPENED = (key: string) => `claude-link:${key}`;
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: the link still opened */ } };

/** Who and when the link asked for, for Preview & send to start with (she can change both). */
export const sendPlanFor = (workoutId: string): SendPlan | null => read<SendPlan>(PLAN(workoutId));
/** Sent: the plan has done its job. */
export const clearSendPlan = (workoutId: string) => write(PLAN(workoutId), null);

/** Opening the same link twice goes back to its draft (if it's still there and not sent) instead of making another. */
const opened = new Map<string, string>();
function draftFor(key: string): Workout | undefined {
  const id = opened.get(key) ?? read<string>(OPENED(key));
  return getState().workouts.find((w) => w.id === id && !w.publishedVersion);
}

/** `#/studio/from-claude/<code>` */
export function FromClaude({ code }: { code: string }) {
  const [r, setR] = useState<Decoded | null>(null);
  useEffect(() => {
    let live = true;
    void decodeLink(code).then((x) => { if (live) setR(x); });
    return () => { live = false; };
  }, [code]);
  if (!r) return <StudioFrame active="/studio"><div className="page" aria-busy="true"><p className="hint">Opening Claude’s link…</p></div></StudioFrame>;
  if (!r.ok) return <StudioFrame active="/studio"><LinkTrouble message={r.message} details={r.details} /></StudioFrame>;
  if (r.payload.kind === 'exercise') {
    const { prefill, same } = exerciseDraft(r.payload.exercise, getState().bank);
    return <StudioFrame active="/studio/exercises"><BankPage key={r.key} fromClaude={{ prefill, same }} /></StudioFrame>;
  }
  return <OpenWorkout key={r.key} r={r} />;
}

/** Makes the draft once, then goes to the builder (replacing this address, so Back doesn't come here). */
function OpenWorkout({ r }: { r: Extract<Decoded, { ok: true }> }) {
  const [trouble, setTrouble] = useState<string | null>(null);
  useEffect(() => {
    if (r.payload.kind !== 'workout') return;
    const again = draftFor(r.key);
    if (again) { location.replace(`#/studio/w/${again.id}`); return; }
    const s = getState();
    let built;
    try {
      built = buildDraft(r.payload.workout, s.bank, { routines: routines(), blankDefaults: s.admin?.settings.workoutDefaults });
    } catch {
      setTrouble('Claude’s workout doesn’t fit the builder. Ask Claude to make the link again.');
      return;
    }
    const plan = resolveSend(r.payload.send, { today: localDate(), classes: s.admin?.settings.classes, clients: s.clients });
    const id = createWorkout(built.workout);
    opened.set(r.key, id);
    write(OPENED(r.key), id);
    write(PLAN(id), { ...plan, notes: [...built.notes, ...plan.notes] });
    location.replace(`#/studio/w/${id}`);
  }, [r]);
  if (trouble) return <StudioFrame active="/studio"><LinkTrouble message={trouble} /></StudioFrame>;
  return <StudioFrame active="/studio"><div className="page" aria-busy="true"><p className="hint">Opening Claude’s workout…</p></div></StudioFrame>;
}

function LinkTrouble({ message, details }: { message: string; details?: string[] }) {
  return (
    <div className="page">
      <a className="back-link" href="#/studio"><Icon name="back" size={16} /> Build</a>
      <header className="page-head"><div><p className="kicker">From Claude</p><h1>This link didn’t open</h1></div></header>
      <div className="card" role="alert" data-testid="claude-link-trouble">
        <p>{message}</p>
        {details && <p className="hint small">Tell Claude: {details.join(' · ')}</p>}
        <p className="hint">Nothing was changed.</p>
      </div>
      <PasteFromClaude />
    </div>
  );
}

/**
 * Studio → Build → "Paste from Claude": the same code as the link, for when a link opens in a phone
 * browser that isn't signed in. Opens exactly what the link would.
 */
export function PasteFromClaude() {
  const [text, setText] = useState('');
  const code = extractCode(text);
  return (
    <section aria-labelledby="paste-h" className="block" data-testid="paste-from-claude">
      <h2 id="paste-h" className="section-title">Paste from Claude</h2>
      <form className="paste-claude" onSubmit={(e) => { e.preventDefault(); if (code) go(`${LINK_ROUTE}${code}`); }}>
        <label className="field"><span>A workout or a new exercise Claude made for you: paste its code or link here.</span>
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="aw1.…" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-testid="paste-code" />
        </label>
        <button className="btn" type="submit" disabled={!code} data-testid="paste-open"><Icon name="chevron" size={18} /> Open</button>
      </form>
      <p className="hint">It opens filled in for you to check. Nothing is sent or saved until you tap Send or Save.</p>
    </section>
  );
}

/** The builder's note on a draft from Claude, until it's sent: check it, what wasn't found, who and when. */
/** `onPick`: open the picker for a move still to pick (the first one). */
export function ClaudeNote({ w, byId, onPick }: { w: Workout; byId: Map<string, Exercise>; onPick: (si: number, mi: number) => void }) {
  const classes = useStore((s) => s.admin?.settings.classes);
  const clients = useStore((s) => s.clients);
  if (!isFromClaude(w) || w.publishedVersion) return null;
  const missing = missingMoves(w, byId);
  const plan = sendPlanFor(w.id);
  const who = plan?.audience ? (plan.audience.type === 'person' ? clients.find((c) => c.id === (plan.audience as { clientId: string }).clientId)?.name : classLabel(classes, plan.audience)) : null;
  const when = plan?.date && plan.date >= localDate() ? dayLabel(plan.date) : null;
  return (
    <div className="claude-note" role="status" data-testid="claude-note">
      <p><strong>From Claude: check this workout.</strong> Change anything you like. Nothing is sent until you tap Send.</p>
      {missing.length > 0 && (
        <div className="claude-missing" data-testid="claude-missing">
          <p className="warn-text">{missing.length === 1 ? `“${missing[0]!.name}” isn’t in your exercises.` : `${missing.length} moves aren’t in your exercises.`}</p>
          <button type="button" className="btn small claude-pick" onClick={() => onPick(missing[0]!.si, missing[0]!.mi)} data-testid="claude-pick">
            <Icon name="swap" size={16} /> Pick a move for “{missing[0]!.name}”
          </button>
        </div>
      )}
      {(who || when) && <p className="muted small" data-testid="claude-plan">Preview &amp; send starts with {[who, when].filter(Boolean).join(' · ')}.</p>}
      {plan?.notes.map((n) => <p key={n} className="muted small">{n}</p>)}
    </div>
  );
}
