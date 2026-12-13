// Annie's spreadsheet ("Annie Exercise Library", sheet "Exercise Library") is the SOURCE OF TRUTH
// for the bank. This module turns its rows into the bank: every row becomes one exercise, card
// exercises are matched in (keeping their ids, so past workouts, templates and pictures keep
// working), and anything else is removed, except moves Annie used on a card that the sheet
// lacks, which are kept and tagged for her to confirm. Pure: no files, no network.

import { CATEGORIES } from '../shared/schema';
import type { Category, Equipment, Exercise, Group } from '../shared/types';
import { normName } from './import-bank-lib';

/** Card exercise id → its row name in the sheet, where the names differ (Luke's list, verified on import). */
export const EXPECTED_RENAMES: Record<string, string> = {
  'plank-row': 'Plank Row (Renegade Row)',
  thruster: 'Squat to Press (Thruster)',
  'squat-curl': 'Squat to Curl',
  'overhead-tricep-extensions': 'Overhead Triceps Extension',
  'dumbbell-floor-press': 'Dumbbell Floor Chest Press',
  'dumbbell-floor-fly': 'Dumbbell Floor Chest Fly',
  'glute-bridge-hip-taps': 'Glute Bridge Taps (wt on hip)',
  'v-sit-biceps-hold': 'V-Sit / V-Sit Biceps Hold',
};
/** On Annie's cards but not in the sheet: kept (it's hers), tagged for her to confirm. */
export const CARD_ONLY_KEEP: Record<string, { flag: string; category: Category }> = {
  'kettlebell-high-pull': { flag: 'On a card, not in the spreadsheet', category: 'Back' },
};
/** How the voice says names the default rule can't settle ("Start <spoken>."). */
export const SPOKEN_OVERRIDES: Record<string, string> = {
  'Donkey Kick / Glute Kickback': 'donkey kicks',
  'V-Sit / V-Sit Biceps Hold': 'V-sit biceps hold',
  'Toe Touches / Toe Tap Crunches': 'toe touches',
  'Incline / Seated Curl': 'incline curl',
  'Diamond / Close-Grip Push-Up': 'diamond push-up',
  '5 Push-Ups to 10 Mountain Climbers': 'five push-ups to ten mountain climbers',
  '21 Curls': 'twenty-one curls',
  'JM Press': 'J M press',
};

export interface SheetRow {
  exercise: string;
  primary: string;
  secondary: string;
  equipment: string;
  category: string;
  cue: string;
  video: string;
  easier: string;
  harder: string;
}

export interface SheetReport {
  rows: number;
  byCategoryTotal?: number;
  categoryCounts: Record<string, number>;
  categoryCheck: string[];
  imported: number;
  matchedExact: string[];
  renamed: { from: string; to: string; id: string }[];
  otherMatches: { from: string; to: string; id: string }[];
  expectedRenamesMissing: string[];
  newExercises: number;
  removed: { id: string; name: string }[];
  keptCardOnly: { id: string; name: string; flag: string }[];
  /** Moves Annie made in the app and the repo copied in (bank:add): never in her sheet, always kept. */
  keptFromApp: { id: string; name: string }[];
  cueConflicts: { name: string; card: string; sheet: string }[];
  missing: { name: string; fields: string[] }[];
  unknown: { name: string; field: string; value: string }[];
  duplicates: string[];
}

const EQUIP: Record<string, Equipment> = { dumbbell: 'Dumbbells', dumbbells: 'Dumbbells', db: 'Dumbbells', kettlebell: 'Kettlebell', kb: 'Kettlebell', bench: 'Bench', bodyweight: 'Bodyweight', 'body weight': 'Bodyweight', mat: 'Mat', wall: 'Wall' };
const MUSCLE: [RegExp, Group][] = [
  [/quad|hamstring|calf|calves|inner thigh|outer thigh|adductor|leg|hip flexor/i, 'Legs'], [/glute/i, 'Glutes'],
  [/back|lat|trap|rhomboid|rear delt|erector|posterior/i, 'Back'], [/bicep|forearm/i, 'Biceps'], [/tricep/i, 'Triceps'],
  [/chest|pec/i, 'Chest'], [/shoulder|delt/i, 'Shoulders'], [/core|abs|abdominal|oblique/i, 'Core'], [/cardio|full body/i, 'Cardio'],
];
const CATEGORY_GROUP: Partial<Record<Category, Group>> = { Squat: 'Legs', Lunge: 'Legs', Hinge: 'Legs', Glutes: 'Glutes', Chest: 'Chest', Shoulders: 'Shoulders', Back: 'Back', Biceps: 'Biceps', Triceps: 'Triceps', Core: 'Core', Cardio: 'Cardio' };

const slug = (s: string) => normName(s).replace(/ /g, '-').slice(0, 60) || 'move';
const splitList = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

/** "Plank Row (Renegade Row)" → ["Plank Row", "Renegade Row"]; "A / B" → ["A", "B"]. */
export function nameParts(name: string): string[] {
  const parts = new Set<string>();
  const paren = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(name);
  if (paren) { parts.add(paren[1]!.trim()); parts.add(paren[2]!.trim()); }
  if (name.includes(' / ')) for (const p of name.split(' / ')) parts.add(p.trim());
  parts.delete(name);
  return [...parts].filter(Boolean);
}

/** "Goblet Squat" → "goblet squat"; keeps acronyms and letter prefixes ("V-Sit" → "V-sit"). */
export function spokenFor(name: string): string {
  if (SPOKEN_OVERRIDES[name]) return SPOKEN_OVERRIDES[name]!;
  const base = name.replace(/\s*\([^)]*\)\s*/g, ' ').split(' / ')[0]!.trim();
  return base.split(/\s+/).map((w) => {
    if (/^[A-Z]{2,}$/.test(w)) return w; // JM, DB
    if (/^[A-Z]-/.test(w)) return w[0] + w.slice(1).toLowerCase(); // V-Sit → V-sit
    return w.toLowerCase();
  }).join(' ').replace(/\s*,\s*/g, ', ').replace(/\s*\+\s*/g, ' and ');
}

function equipmentOf(value: string, name: string, unknown: SheetReport['unknown']): { equipment: Equipment[]; either: boolean } {
  const either = value.includes('/');
  const out: Equipment[] = [];
  for (const raw of value.split(/[/+]/).map((x) => x.trim()).filter(Boolean)) {
    const eq = EQUIP[raw.toLowerCase()];
    if (eq) { if (!out.includes(eq)) out.push(eq); } else unknown.push({ name, field: 'equipment', value: raw });
  }
  return { equipment: out, either: either && out.length > 1 };
}

function groupsOf(primary: string, secondary: string[], category?: Category): Group[] {
  const out = new Set<Group>();
  for (const m of [primary, ...secondary]) for (const [re, g] of MUSCLE) if (re.test(m)) out.add(g);
  if (!out.size && category && CATEGORY_GROUP[category]) out.add(CATEGORY_GROUP[category]!);
  return [...out];
}

/**
 * Build the whole bank from the sheet. `cards` are the exercises from Annie's cards (their ids,
 * focus labels and side notes are kept when matched). `current` is today's bank, to report removals.
 */
export function bankFromSheet(rows: SheetRow[], cards: Exercise[], current: Exercise[], byCategory?: Record<string, number>): { exercises: Exercise[]; report: SheetReport } {
  const report: SheetReport = {
    rows: rows.length, categoryCounts: {}, categoryCheck: [], imported: 0, matchedExact: [], renamed: [], otherMatches: [], expectedRenamesMissing: [],
    newExercises: 0, removed: [], keptCardOnly: [], keptFromApp: [], cueConflicts: [], missing: [], unknown: [], duplicates: [],
  };
  const sheetIndex = new Map<string, number>();
  rows.forEach((r, i) => {
    const key = normName(r.exercise);
    if (sheetIndex.has(key)) report.duplicates.push(r.exercise); else sheetIndex.set(key, i);
  });

  // Card → row: exact name first, then the expected renames, then any other alias match (reported).
  const cardForRow = new Map<number, Exercise>();
  for (const c of cards) {
    const exact = rows.findIndex((r) => r.exercise.trim() === c.name);
    if (exact >= 0) { cardForRow.set(exact, c); report.matchedExact.push(c.name); continue; }
    const renamedTo = EXPECTED_RENAMES[c.id];
    const renamedRow = renamedTo ? rows.findIndex((r) => r.exercise.trim() === renamedTo) : -1;
    if (renamedRow >= 0) { cardForRow.set(renamedRow, c); report.renamed.push({ from: c.name, to: renamedTo!, id: c.id }); continue; }
    if (renamedTo) report.expectedRenamesMissing.push(`${c.name} → ${renamedTo}`);
    const keys = [c.name, ...c.aliases].map(normName);
    const loose = rows.findIndex((r, i) => !cardForRow.has(i) && [r.exercise, ...nameParts(r.exercise)].some((n) => keys.includes(normName(n))));
    if (loose >= 0) { cardForRow.set(loose, c); report.otherMatches.push({ from: c.name, to: rows[loose]!.exercise, id: c.id }); }
  }

  // New exercises never take a card's id (even an unmatched one) or one already used.
  const usedIds = new Set<string>(cards.map((c) => c.id));
  const exercises: Exercise[] = [];
  rows.forEach((r, i) => {
    const name = r.exercise.trim();
    if (report.duplicates.includes(name) && sheetIndex.get(normName(name)) !== i) return;
    const card = cardForRow.get(i);
    const category = (CATEGORIES as readonly string[]).includes(r.category.trim()) ? (r.category.trim() as Category) : undefined;
    if (!category) report.unknown.push({ name, field: 'category', value: r.category });
    report.categoryCounts[r.category.trim()] = (report.categoryCounts[r.category.trim()] ?? 0) + 1;
    const secondary = splitList(r.secondary);
    const { equipment, either } = equipmentOf(r.equipment, name, report.unknown);
    const video = /^https:\/\/\S+$/i.test(r.video.trim()) ? r.video.trim() : undefined;
    let id = card?.id ?? slug(name);
    if (!card) for (let n = 2; usedIds.has(id); n++) id = `${slug(name)}-${n}`;
    usedIds.add(id);
    const aliases = [...new Set([...nameParts(name), ...(card && card.name !== name ? [card.name] : []), ...(card?.aliases ?? [])])].filter((a) => normName(a) !== normName(name));
    if (card && card.cue && r.cue.trim() && normName(card.cue) !== normName(r.cue)) report.cueConflicts.push({ name, card: card.cue, sheet: r.cue.trim() });
    const e: Exercise = {
      id,
      name,
      aliases,
      groups: groupsOf(r.primary, secondary, category),
      focus: card?.focus ?? [r.primary.trim(), ...secondary].filter(Boolean).join(' + '),
      equipment,
      ...(either ? { equipmentEither: true } : {}),
      ...(category ? { category } : {}),
      ...(r.primary.trim() ? { primaryMuscle: r.primary.trim() } : {}),
      ...(secondary.length ? { secondaryMuscles: secondary } : {}),
      cue: r.cue.trim(),
      ...(r.easier.trim() ? { easier: r.easier.trim() } : {}),
      ...(r.harder.trim() ? { harder: r.harder.trim() } : {}),
      ...(video ? { demoUrl: video } : card?.demoUrl ? { demoUrl: card.demoUrl } : {}),
      ...(card?.sides ? { sides: card.sides } : {}),
      ...(card?.switchNote ? { switchNote: card.switchNote } : {}),
      spoken: spokenFor(name),
      source: card ? `${card.source}; Annie's Exercise Library (spreadsheet)` : "Annie's Exercise Library (spreadsheet)",
    };
    const missing = [!category && 'category', !e.primaryMuscle && 'primary muscle', !equipment.length && 'equipment', !e.cue && 'cue', !e.easier && 'easier', !e.harder && 'harder'].filter(Boolean) as string[];
    if (missing.length) report.missing.push({ name, fields: missing });
    if (!card) report.newExercises++;
    exercises.push(e);
  });
  report.imported = exercises.length;

  // Card exercises with no row: keep the ones Annie used on a card (tagged); remove anything else.
  const matched = new Set(cardForRow.values());
  for (const c of cards) {
    if (matched.has(c)) continue;
    const keep = CARD_ONLY_KEEP[c.id];
    if (keep) {
      exercises.push({ ...c, category: keep.category, flag: keep.flag, spoken: spokenFor(c.name) });
      report.keptCardOnly.push({ id: c.id, name: c.name, flag: keep.flag });
    }
  }
  // Moves Annie made in the app (copied in by `npm run bank:add` for their picture and voice): keep them.
  for (const e of current) {
    if (!e.custom || exercises.some((x) => x.id === e.id)) continue;
    exercises.push(e);
    report.keptFromApp.push({ id: e.id, name: e.name });
  }
  const finalIds = new Set(exercises.map((e) => e.id));
  report.removed = current.filter((e) => !finalIds.has(e.id)).map((e) => ({ id: e.id, name: e.name }));

  if (byCategory) {
    report.byCategoryTotal = byCategory.TOTAL;
    const order = Object.keys(byCategory).filter((k) => k !== 'TOTAL');
    if (order.join('|') !== CATEGORIES.join('|')) report.categoryCheck.push(`Category order differs: ${order.join(', ')}`);
    for (const c of order) if ((report.categoryCounts[c] ?? 0) !== byCategory[c]) report.categoryCheck.push(`${c}: sheet rows ${report.categoryCounts[c] ?? 0}, By Category says ${byCategory[c]}`);
    if (byCategory.TOTAL !== undefined && byCategory.TOTAL !== rows.length) report.categoryCheck.push(`Total: ${rows.length} rows, By Category says ${byCategory.TOTAL}`);
  }
  return { exercises, report };
}

export function formatSheetReport(r: SheetReport, applied: boolean): string {
  const L: string[] = [];
  const sec = (t: string, items: string[]) => { L.push('', `${t} (${items.length})`, ...(items.length ? items.map((x) => `  - ${x}`) : ['  (none)'])); };
  L.push(applied ? 'APPLIED: shared/bank-imported.json now holds the whole bank.' : 'DRY RUN (nothing written; add --apply to write)');
  L.push(`Spreadsheet rows: ${r.rows}${r.byCategoryTotal !== undefined ? ` · "By Category" total: ${r.byCategoryTotal}` : ''}`);
  L.push(`Bank after import: ${r.imported + r.keptCardOnly.length} (${r.imported} from the sheet + ${r.keptCardOnly.length} card-only)`);
  L.push(`Matched card exercises: ${r.matchedExact.length + r.renamed.length + r.otherMatches.length} (${r.matchedExact.length} exact, ${r.renamed.length} renamed, ${r.otherMatches.length} other) · new from the sheet: ${r.newExercises} · removed: ${r.removed.length}`);
  sec('Category check against "By Category"', r.categoryCheck.length ? r.categoryCheck : ['counts and order match']);
  sec('Renamed (card name kept as an alias)', r.renamed.map((x) => `${x.from} → ${x.to}  [${x.id}]`));
  sec('Other matches (not in the expected list: please check)', r.otherMatches.map((x) => `${x.from} → ${x.to}  [${x.id}]`));
  sec('Expected renames NOT found', r.expectedRenamesMissing);
  sec('Kept although not in the sheet', r.keptCardOnly.map((x) => `${x.name}: ${x.flag}`));
  sec('Kept: moves Annie made in the app', r.keptFromApp.map((x) => `${x.name} [${x.id}]`));
  sec('Removed from the bank', r.removed.map((x) => `${x.name} [${x.id}]`));
  sec('Cue differs between the card and the sheet (the sheet wins)', r.cueConflicts.map((c) => `${c.name}\n      card:  "${c.card}"\n      sheet: "${c.sheet}"`));
  sec('Missing fields', r.missing.map((m) => `${m.name}: ${m.fields.join(', ')}`));
  sec('Values the app does not recognize', r.unknown.map((u) => `${u.name} · ${u.field}: "${u.value}"`));
  sec('Duplicate names in the sheet', r.duplicates);
  return L.join('\n');
}
