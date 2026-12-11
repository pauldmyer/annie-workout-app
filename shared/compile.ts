import type { Equipment, Exercise, Group, Publication, Section, Step, Workout } from './types';

// The single source of truth for "what the timer will run". Preview, Today's duration,
// TV and phone all read the output of compile(); nothing else expands a workout.
// Rules: docs/timing-rules.md.

export const KIND_LABEL: Record<Section['kind'], string> = {
  circuit: 'Circuit',
  straight: 'Straight sets',
  once: 'One pass',
};
export const KIND_HINT: Record<Section['kind'], string> = {
  circuit: 'A B A B',
  straight: 'A A B B',
  once: 'A B',
};

export function fmt(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}
export function fmtLong(seconds: number): string {
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

/** Work intervals of one section in run order: [moveIndex, round]. */
export function order(section: Section): [number, number][] {
  const n = section.moves.length;
  const rounds = section.kind === 'once' ? 1 : section.rounds;
  const out: [number, number][] = [];
  if (section.kind === 'straight') {
    for (let m = 0; m < n; m++) for (let r = 1; r <= rounds; r++) out.push([m, r]);
  } else {
    for (let r = 1; r <= rounds; r++) for (let m = 0; m < n; m++) out.push([m, r]);
  }
  return out;
}

function sideNote(e: Exercise | undefined, work: number, round: number): string | undefined {
  if (!e?.sides) return undefined;
  if (e.sides === 'alternating') return 'Alternate sides';
  if (e.sides === 'switch-each-round') return round % 2 ? 'Right side this round' : 'Left side this round';
  return `Switch sides at ${fmt(Math.floor(work / 2))}`;
}

/** "Show animation in the timer": the move's own setting, else the exercise's default, else on. */
export function showArtFor(mv: { showArt?: boolean } | undefined, e: Exercise | undefined): boolean {
  return mv?.showArt ?? e?.showArt ?? true;
}

/** "Dumbbells or Bodyweight" / "Dumbbells + Bench" (the spreadsheet's "/" and "+"). */
export function equipmentText(e: Pick<Exercise, 'equipment' | 'equipmentEither'>): string {
  return e.equipment.join(e.equipmentEither ? ' or ' : ' + ');
}

/** Work/rest for one move in one round: move → round → section → workout (most specific wins). */
export function timingFor(w: Workout, s: Section, mi: number, round: number): { work: number; rest: number } {
  const mv = s.moves[mi];
  const rt = s.roundTiming?.[round - 1];
  return { work: mv?.work ?? rt?.work ?? s.work ?? w.work, rest: mv?.rest ?? rt?.rest ?? s.rest ?? w.rest };
}

export function compile(w: Workout, byId: Map<string, Exercise>): Step[] {
  const steps: Step[] = [];
  const sections = w.sections.filter((s) => s.moves.length > 0);
  const blockSteps = (b: NonNullable<Section['after']>, si: number, round: number, rounds: number) => {
    for (const it of b.items) {
      if (it.seconds > 0) steps.push({ kind: it.kind, name: it.name, cue: it.cue ?? '', seconds: it.seconds, section: si, sectionName: b.name, round, rounds, block: b.name, ...(it.exerciseId ? { exerciseId: it.exerciseId } : {}), ...(it.halfway ? { halfway: true } : {}) });
    }
  };
  // The warm-up runs first, right after the lead-in (Dec 8 2026): a block, so no "That's halfway".
  if (w.warmup && sections.length) {
    for (const it of w.warmup.items) {
      if (it.seconds > 0) steps.push({ kind: it.kind, name: it.name, cue: it.cue ?? '', seconds: it.seconds, section: -1, sectionName: w.warmup.name, round: 1, rounds: 1, block: w.warmup.name, warmup: true, ...(it.exerciseId ? { exerciseId: it.exerciseId } : {}), ...(it.halfway ? { halfway: true } : {}) });
    }
  }
  sections.forEach((s, si) => {
    const rounds = s.kind === 'once' ? 1 : s.rounds;
    const seq = order(s);
    // Between rounds: circuits only (A B A B), after every round except the last.
    const between = s.kind === 'circuit' && s.betweenRounds?.items.length ? s.betweenRounds : null;
    const restName = s.stations ? 'Switch' : 'Rest';
    seq.forEach(([mi, round], k) => {
      const mv = s.moves[mi]!;
      const e = byId.get(mv.exerciseId);
      const or = mv.or ? byId.get(mv.or) : undefined;
      const { work, rest } = timingFor(w, s, mi, round);
      const roundLabel = s.roundTiming?.[round - 1]?.label;
      steps.push({
        kind: 'work',
        name: moveName(mv, byId),
        cue: or ? [e?.cue, or.cue && `Or ${or.name}: ${or.cue}`].filter(Boolean).join(' ') : e?.cue ?? '',
        ...(or ? { orExerciseId: or.id } : {}),
        seconds: work,
        section: si,
        sectionName: s.name,
        round,
        rounds,
        exerciseId: mv.exerciseId,
        sideNote: sideNote(e, work, round),
        showArt: showArtFor(mv, e),
        ...(s.stations ? { station: mi + 1, stations: s.moves.length } : {}),
        ...(roundLabel ? { roundLabel } : {}),
      });
      const lastInSection = k === seq.length - 1;
      const lastSection = si === sections.length - 1;
      const endOfRound = mi === s.moves.length - 1 && round < rounds;
      if (!lastInSection) {
        if (between && endOfRound) blockSteps(between, si, round, rounds);
        else if (rest > 0) steps.push({ kind: 'rest', name: restName, cue: '', seconds: rest, section: si, sectionName: s.name, round, rounds });
      } else if (!lastSection) {
        if (s.after && s.after.items.length) blockSteps(s.after, si, round, rounds);
        else if (rest > 0) steps.push({ kind: 'rest', name: restName, cue: '', seconds: rest, section: si, sectionName: s.name, round, rounds });
      }
    });
  });
  if (w.closing && sections.length) {
    for (const it of w.closing.items) {
      if (it.seconds > 0) steps.push({ kind: it.kind, name: it.name, cue: it.cue ?? '', seconds: it.seconds, section: -1, sectionName: w.closing.name, round: 1, rounds: 1, block: w.closing.name, ...(it.exerciseId ? { exerciseId: it.exerciseId } : {}), ...(it.halfway ? { halfway: true } : {}) });
    }
  }
  // A program never ends on a rest: drop trailing rests.
  while (steps.length && steps[steps.length - 1]!.kind === 'rest') steps.pop();
  return steps;
}

/** "Bike or Run": a move's name, with its "or" choice if it has one. */
export function moveName(mv: { exerciseId: string; or?: string }, byId: Map<string, Exercise>, fallback = 'Unknown move'): string {
  const a = byId.get(mv.exerciseId)?.name ?? fallback;
  const b = mv.or ? byId.get(mv.or)?.name : undefined;
  return b ? `${a} or ${b}` : a;
}

export const total = (steps: Step[]) => steps.reduce((t, s) => t + s.seconds, 0);
/** How many different moves a workout has (exercises, block items and stretches; repeats count once): "27 moves". */
export const moveCount = (steps: Step[]) => new Set(steps.filter((s) => s.kind === 'work').map((s) => s.exerciseId ?? s.name)).size;
/** "27 moves", "1 move". */
export const movesText = (steps: Step[]) => { const n = moveCount(steps); return `${n} ${n === 1 ? 'move' : 'moves'}`; };

/** One set's own time, including its between-rounds block, excluding what runs after it. */
export function sectionSeconds(w: Workout, si: number, byId: Map<string, Exercise>): number {
  const s = w.sections.filter((x) => x.moves.length > 0)[si];
  return total(compile(w, byId).filter((st) => st.section === si && (!st.block || st.block === s?.betweenRounds?.name)));
}

export function equipmentOf(w: Workout, byId: Map<string, Exercise>): Equipment[] {
  const set = new Set<Equipment>();
  for (const s of w.sections) for (const m of s.moves) for (const id of m.or ? [m.exerciseId, m.or] : [m.exerciseId]) {
    const e = byId.get(id);
    // "Either works" counts as its first option; "needs both" counts every item. An "or" choice's too.
    for (const q of e?.equipmentEither ? e.equipment.slice(0, 1) : e?.equipment ?? []) set.add(q);
  }
  const order: Equipment[] = ['Dumbbells', 'Kettlebell', 'Med Ball', 'TRX', 'Bench', 'Battle Rope', 'Jump Rope', 'Bike', 'Mat', 'Wall', 'Bodyweight'];
  return order.filter((q) => set.has(q));
}

export function groupsOf(w: Workout, byId: Map<string, Exercise>): Group[] {
  if (w.focus.length) return w.focus;
  const count = new Map<Group, number>();
  for (const s of w.sections) for (const m of s.moves) for (const g of byId.get(m.exerciseId)?.groups ?? []) count.set(g, (count.get(g) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g);
}

/** Workout → immutable snapshot used by every running session. */
export function snapshotOf(w: Workout, byId: Map<string, Exercise>): Publication['snapshot'] {
  const steps = compile(w, byId);
  const snap: Publication['snapshot'] = {
    title: w.title,
    template: w.template,
    kicker: w.kicker,
    focus: groupsOf(w, byId),
    equipment: equipmentOf(w, byId),
    totalSeconds: total(steps),
    sections: w.sections
      .filter((s) => s.moves.length)
      .map((s) => ({
        name: s.name,
        label: s.label,
        kind: s.kind,
        rounds: s.kind === 'once' ? 1 : s.rounds,
        stations: s.stations,
        moves: s.moves.map((m) => {
          const e = byId.get(m.exerciseId);
          const or = m.or ? byId.get(m.or) : undefined;
          // An "or" move: what it needs is either choice's ("Up next — weights optional").
          const equipment = or ? [...new Set([...(e?.equipment ?? []), ...or.equipment])] : e?.equipment ?? [];
          return {
            name: moveName(m, byId, '?'), cue: e?.cue ?? '', focus: e?.focus ?? '', exerciseId: m.exerciseId, demoUrl: e?.demoUrl, easier: e?.easier, harder: e?.harder,
            ...(e?.video ? { video: { url: e.video.url, contentType: e.video.contentType } } : {}),
            showArt: showArtFor(m, e),
            ...(e?.groups.length ? { groups: e.groups } : {}),
            ...(equipment.length ? { equipment } : {}),
            ...(e?.equipmentEither || or ? { equipmentEither: true } : {}),
            ...(or ? { or: {
              exerciseId: or.id, name: or.name, cue: or.cue, focus: or.focus, demoUrl: or.demoUrl, easier: or.easier, harder: or.harder,
              ...(or.video ? { video: { url: or.video.url, contentType: or.video.contentType } } : {}),
              showArt: showArtFor({}, or),
              ...(or.groups.length ? { groups: or.groups } : {}),
            } } : {}),
          };
        }),
      })),
    steps,
  };
  return deepFreeze(snap);
}

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

/** "Round 2 of 3 · Lightning round" (or "" for a single round). */
export function roundText(s: Pick<Step, 'round' | 'rounds' | 'roundLabel'>): string {
  return s.rounds > 1 ? `Round ${s.round} of ${s.rounds}${s.roundLabel ? ` · ${s.roundLabel}` : ''}` : s.roundLabel ?? '';
}
/** Where a step sits, for the timer header: "Round 2 of 3 · Station 5 of 13" or "Set 2 of 4 · Round 1 of 2". */
export function whereText(s: Step, setCount: number): string {
  if (s.block) return s.block;
  if (s.station) return [roundText(s), `Station ${s.station} of ${s.stations}`].filter(Boolean).join(' · ');
  return `${s.sectionName} of ${setCount}${s.rounds > 1 ? ` · ${roundText(s)}` : ''}`;
}
