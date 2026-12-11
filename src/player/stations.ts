import type { Snapshot, Step } from '../../shared/types';

// The Friday Circuit as the class runs it (Luke and Paul, Dec 8 2026): everyone starts at a different
// station and moves to the next number at each switch (13 → 1), in the same order every round,
// lightning round included. Never more people than stations. The clock is shared, so the steps keep
// their order and timing; only WHAT each person does at each step changes.
//
//   · the class TV shows a board of every station (`boardSteps`: no move name, so the voice says
//     just "Start", which is right for everyone);
//   · a phone follows one person from their starting station (`fromStation`).

/** The station sections of a workout: index → its moves, in station order. */
export function stationSections(snapshot: Pick<Snapshot, 'sections'>): Map<number, Snapshot['sections'][number]['moves']> {
  return new Map(snapshot.sections.flatMap((s, i) => (s.stations && s.moves.length > 1 ? [[i, s.moves] as const] : [])));
}

export const hasStations = (snapshot: Pick<Snapshot, 'sections'>) => stationSections(snapshot).size > 0;
/** How many stations (the first station section's). */
export const stationCount = (snapshot: Pick<Snapshot, 'sections'>) => [...stationSections(snapshot).values()][0]?.length ?? 0;

const isStationWork = (s: Step) => s.kind === 'work' && !s.block && !!s.station && !!s.stations;

/** The name a station step carries on the class TV. Not a move's name, so no clip matches: the voice says "Start". */
export const BOARD_STEP = 'Stations';

/** Class TV: every station step becomes "Stations" (the board shows each station's move). Timing unchanged. */
export function boardSteps(steps: readonly Step[]): Step[] {
  return steps.map((s) => {
    if (!isStationWork(s)) return s;
    const { exerciseId: _e, orExerciseId: _o, sideNote: _n, showArt: _a, ...rest } = s;
    return { ...rest, name: BOARD_STEP, cue: '' };
  });
}

/** The station someone starting at `start` is at, when the sequence is at station `at` (both 1-based). */
export const personalStation = (start: number, at: number, count: number) => ((start - 1 + at - 1) % count) + 1;

/**
 * One person's steps, starting at station `start` (1-based): at each station step they do the move of
 * the station they're at. Same order and timing as everyone else (the shared clock), so the phone
 * stays in step with the TV. Their move's own name, cue, side note and picture setting come with it.
 */
export function fromStation(steps: readonly Step[], start: number): Step[] {
  if (start <= 1) return [...steps];
  const at = new Map<string, Step>();
  for (const s of steps) if (isStationWork(s)) at.set(`${s.section}:${s.round}:${s.station}`, s);
  return steps.map((s) => {
    if (!isStationWork(s)) return s;
    const mine = personalStation(start, s.station!, s.stations!);
    const src = at.get(`${s.section}:${s.round}:${mine}`);
    if (!src) return s;
    const { exerciseId, orExerciseId, sideNote, showArt, name, cue } = src;
    const out: Step = { ...s, name, cue, station: mine };
    delete out.exerciseId; delete out.orExerciseId; delete out.sideNote; delete out.showArt;
    return { ...out, ...(exerciseId ? { exerciseId } : {}), ...(orExerciseId ? { orExerciseId } : {}), ...(sideNote ? { sideNote } : {}), ...(showArt !== undefined ? { showArt } : {}) };
  });
}
