// Pure logic for `npm run import-bank`: read Annie's exercise notes (the zip Paul sends, from her
// Claude chat), merge them with the card exercises by name and aliases, and report everything a
// person should look at. No network, no database. See scripts/import-bank.ts for the command.

import type { Equipment, Exercise, Group } from '../shared/types';
import type { ImportedBank } from '../shared/bank';

export interface RawExercise {
  name: string;
  aliases: string[];
  groups: string[];
  equipment: string[];
  cue?: string;
  easier?: string;
  harder?: string;
  demoUrl?: string;
  file: string;
}

export interface ImportReport {
  files: string[];
  skippedFiles: { file: string; reason: string }[];
  found: number;
  added: { name: string; id: string; file: string }[];
  merged: { name: string; into: string; filled: string[] }[];
  duplicates: { name: string; files: string[] }[];
  conflicts: { name: string; field: string; bank: string; imported: string; file: string }[];
  missing: { name: string; fields: string[]; file: string }[];
  unknown: { name: string; field: 'groups' | 'equipment'; value: string; file: string }[];
}

// ── Parsing ──────────────────────────────────────────────────────────────────

type Field = 'name' | 'aliases' | 'groups' | 'equipment' | 'cue' | 'easier' | 'harder' | 'mods' | 'demoUrl';
const KEYS: Record<string, Field> = {
  name: 'name', exercise: 'name', title: 'name', move: 'name',
  aka: 'aliases', alias: 'aliases', aliases: 'aliases', alsocalled: 'aliases', othernames: 'aliases',
  musclegroups: 'groups', musclegroup: 'groups', muscles: 'groups', muscle: 'groups', groups: 'groups', targets: 'groups', target: 'groups', focus: 'groups', works: 'groups',
  equipment: 'equipment', gear: 'equipment', needs: 'equipment', equip: 'equipment',
  cue: 'cue', cues: 'cue', coachingcue: 'cue', coachingcues: 'cue', form: 'cue', formcue: 'cue', howto: 'cue', how: 'cue',
  easier: 'easier', regression: 'easier', scaledown: 'easier', modification: 'mods', modifications: 'mods', mods: 'mods',
  harder: 'harder', progression: 'harder', scaleup: 'harder',
  demo: 'demoUrl', demourl: 'demoUrl', demolink: 'demoUrl', video: 'demoUrl', videolink: 'demoUrl', link: 'demoUrl', url: 'demoUrl',
};
const keyOf = (k: string): Field | undefined => KEYS[k.toLowerCase().replace(/[^a-z]/g, '')];
const list = (v: string) => v.split(/,|;|\/|&|\+|\band\b|\bor\b/i).map((x) => x.trim()).filter(Boolean);
const clean = (v: string) => v.replace(/\*\*|__/g, '').trim();

function blank(file: string): RawExercise {
  return { name: '', aliases: [], groups: [], equipment: [], file };
}
function assign(r: RawExercise, field: Field, raw: string) {
  const v = clean(raw);
  if (!v) return;
  if (field === 'name') r.name = v;
  else if (field === 'aliases' || field === 'groups' || field === 'equipment') r[field].push(...list(v));
  else if (field === 'mods') {
    const easier = /easier\s*[:-]\s*([^;\n]+)/i.exec(v)?.[1];
    const harder = /harder\s*[:-]\s*([^;\n]+)/i.exec(v)?.[1];
    if (easier || harder) { if (easier) r.easier = easier.trim(); if (harder) r.harder = harder.trim(); }
    else r.easier = r.easier ? `${r.easier} ${v}` : v;
  } else if (field === 'demoUrl') { if (/^https:\/\/\S+$/i.test(v)) r.demoUrl = v; }
  else r[field] = r[field] ? `${r[field]} ${v}` : v;
}

/** Markdown or plain text: entries start at a heading, a "Name:/Exercise:" line, or a numbered item. */
export function parseText(text: string, file: string): RawExercise[] {
  const out: RawExercise[] = [];
  let cur: RawExercise | null = null;
  const start = (name: string) => { cur = blank(file); cur.name = clean(name).replace(/^exercise\s*\d*\s*[:.-]\s*/i, ''); out.push(cur); };
  for (const line of text.split(/\r?\n/)) {
    const heading = /^\s*#{1,4}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) { start(heading[1]!); continue; }
    const kv = /^\s*(?:[-*•]\s*)?(?:\*\*|__)?([A-Za-z][A-Za-z /]{0,24}?)(?:\*\*|__)?\s*[:：]\s*(.+)$/.exec(line);
    const field = kv ? keyOf(kv[1]!) : undefined;
    if (kv && field === 'name') { start(kv[2]!); continue; }
    if (kv && field && cur) { assign(cur, field, kv[2]!); continue; }
    const numbered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (numbered && !/[:：]/.test(numbered[1]!)) { start(numbered[1]!); continue; }
  }
  return out.filter((r) => r.name);
}

/** JSON: an array of exercises, { exercises: [...] }, or one exercise. Keys are matched loosely. */
export function parseJson(text: string, file: string): RawExercise[] {
  const data = JSON.parse(text) as unknown;
  const items = Array.isArray(data) ? data : data && typeof data === 'object' && Array.isArray((data as { exercises?: unknown }).exercises) ? (data as { exercises: unknown[] }).exercises : [data];
  return items.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const r = blank(file);
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      const field = keyOf(k);
      if (!field) continue;
      if (Array.isArray(v)) v.forEach((x) => typeof x === 'string' && assign(r, field, x));
      else if (typeof v === 'string') assign(r, field, v);
      else if (v && typeof v === 'object' && field === 'mods') {
        const m = v as Record<string, unknown>;
        if (typeof m.easier === 'string') r.easier = m.easier;
        if (typeof m.harder === 'string') r.harder = m.harder;
      }
    }
    return r.name ? [r] : [];
  });
}

// ── Normalising Annie's words onto the app's lists ───────────────────────────

const GROUP_WORDS: [RegExp, Group][] = [
  [/quad|hamstring|calf|calves|leg|lower body/i, 'Legs'], [/glute|hip/i, 'Glutes'], [/back|lat|trap|rhomboid|posterior chain/i, 'Back'],
  [/bicep/i, 'Biceps'], [/tricep/i, 'Triceps'], [/chest|pec/i, 'Chest'], [/shoulder|delt/i, 'Shoulders'],
  [/core|abs|abdominal|oblique/i, 'Core'], [/cardio|conditioning/i, 'Cardio'], [/stretch|mobility|flexib/i, 'Stretch'],
];
const EQUIP_WORDS: [RegExp, Equipment][] = [
  [/dumbbell|\bdbs?\b/i, 'Dumbbells'], [/kettlebell|\bkbs?\b/i, 'Kettlebell'], [/\bmat\b/i, 'Mat'],
  [/body ?weight|\bnone\b|no equipment/i, 'Bodyweight'], [/\bwall\b/i, 'Wall'],
];
function mapWords<T>(values: string[], table: [RegExp, T][], onUnknown: (v: string) => void): T[] {
  const out = new Set<T>();
  for (const v of values) {
    const hit = table.filter(([re]) => re.test(v)).map(([, t]) => t);
    if (hit.length) hit.forEach((t) => out.add(t));
    else onUnknown(v);
  }
  return [...out];
}

/** How many fields an entry fills in: decides which duplicate is the base. */
const completeness = (r: RawExercise) => [r.groups.length, r.equipment.length, r.cue, r.easier, r.harder, r.demoUrl].filter(Boolean).length;
export const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s: string) => normName(s).replace(/ /g, '-').slice(0, 60) || 'move';

// ── Merging ──────────────────────────────────────────────────────────────────

/**
 * Merge parsed exercises into the bank. Matches by name or alias (either side). A match only
 * fills fields that are empty in the bank; different non-empty values are reported as conflicts
 * and the bank's value is kept. Everything else becomes a new exercise.
 */
export function mergeIntoBank(bank: Exercise[], raws: RawExercise[], files: string[], skippedFiles: ImportReport['skippedFiles'] = []): { imported: ImportedBank; report: ImportReport } {
  const report: ImportReport = { files, skippedFiles, found: raws.length, added: [], merged: [], duplicates: [], conflicts: [], missing: [], unknown: [] };
  const index = new Map<string, string>(); // normalised name/alias → exercise id
  const byId = new Map(bank.map((e) => [e.id, e]));
  for (const e of bank) for (const n of [e.name, ...e.aliases]) index.set(normName(n), e.id);

  // Collapse duplicates inside the import first (same name or alias).
  const seen = new Map<string, RawExercise>();
  const unique: RawExercise[] = [];
  for (const r of raws) {
    const keys = [r.name, ...r.aliases].map(normName);
    const prev = keys.map((k) => seen.get(k)).find(Boolean);
    if (prev) {
      // Report the duplicate (one entry per name, listing every file it appeared in).
      let dup = report.duplicates.find((x) => x.files.includes(prev.file) && [prev.name, r.name].some((n) => normName(n) === normName(x.name)));
      if (!dup) report.duplicates.push((dup = { name: prev.name, files: [prev.file] }));
      dup.files.push(r.file);
      // The more complete entry becomes the base; the other only fills its gaps.
      const [base, other] = completeness(r) > completeness(prev) ? [{ ...r }, { ...prev }] : [{ ...prev }, { ...r }];
      for (const f of ['cue', 'easier', 'harder', 'demoUrl'] as const) if (!base[f] && other[f]) base[f] = other[f];
      Object.assign(prev, base, { aliases: [...base.aliases, ...other.aliases], groups: [...base.groups, ...other.groups], equipment: [...base.equipment, ...other.equipment] });
      dup.name = prev.name;
      continue;
    }
    keys.forEach((k) => seen.set(k, r));
    unique.push(r);
  }

  const exercises: Exercise[] = [];
  const fills: Record<string, Partial<Exercise>> = {};
  const usedIds = new Set(bank.map((e) => e.id));
  for (const r of unique) {
    const groups = mapWords(r.groups, GROUP_WORDS, (v) => report.unknown.push({ name: r.name, field: 'groups', value: v, file: r.file }));
    const equipment = mapWords(r.equipment, EQUIP_WORDS, (v) => report.unknown.push({ name: r.name, field: 'equipment', value: v, file: r.file }));
    const matchId = [r.name, ...r.aliases].map((n) => index.get(normName(n))).find(Boolean);
    const target = matchId ? byId.get(matchId) : undefined;

    if (target) {
      const fill: Partial<Exercise> = {};
      const filled: string[] = [];
      const text = (field: 'cue' | 'easier' | 'harder' | 'demoUrl', value?: string) => {
        if (!value) return;
        const have = target[field] ?? '';
        if (!have) { fill[field] = value; filled.push(field); }
        else if (normName(have) !== normName(value)) report.conflicts.push({ name: target.name, field, bank: have, imported: value, file: r.file });
      };
      text('cue', r.cue); text('easier', r.easier); text('harder', r.harder); text('demoUrl', r.demoUrl);
      const sameSet = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((x) => b.includes(x));
      if (groups.length) {
        if (!target.groups.length) { fill.groups = groups; filled.push('groups'); }
        else if (!sameSet(groups, target.groups)) report.conflicts.push({ name: target.name, field: 'groups', bank: target.groups.join(', '), imported: groups.join(', '), file: r.file });
      }
      if (equipment.length) {
        if (!target.equipment.length) { fill.equipment = equipment; filled.push('equipment'); }
        else if (!sameSet(equipment, target.equipment)) report.conflicts.push({ name: target.name, field: 'equipment', bank: target.equipment.join(', '), imported: equipment.join(', '), file: r.file });
      }
      const newAliases = [r.name, ...r.aliases].filter((a) => normName(a) !== normName(target.name) && !target.aliases.some((x) => normName(x) === normName(a)));
      if (newAliases.length) { fill.aliases = [...new Set(newAliases)]; filled.push('aliases'); }
      if (filled.length) fills[target.id] = { ...fills[target.id], ...fill };
      report.merged.push({ name: r.name, into: target.name, filled });
      continue;
    }

    let id = slug(r.name);
    for (let n = 2; usedIds.has(id); n++) id = `${slug(r.name)}-${n}`;
    usedIds.add(id);
    const e: Exercise = {
      id,
      name: r.name,
      aliases: [...new Set(r.aliases)],
      groups,
      focus: groups.join(' + '),
      equipment,
      cue: r.cue ?? '',
      ...(r.easier ? { easier: r.easier } : {}),
      ...(r.harder ? { harder: r.harder } : {}),
      ...(r.demoUrl ? { demoUrl: r.demoUrl } : {}),
      source: `Annie's exercise notes (${r.file})`,
    };
    exercises.push(e);
    report.added.push({ name: e.name, id, file: r.file });
    const missing = [!groups.length && 'muscle groups', !equipment.length && 'equipment', !e.cue && 'cue'].filter(Boolean) as string[];
    if (missing.length) report.missing.push({ name: e.name, fields: missing, file: r.file });
  }
  return { imported: { exercises, fills }, report };
}

/** Combine a new import with what earlier imports already added (shared/bank-imported.json). */
export function combineImports(prev: ImportedBank, next: ImportedBank): ImportedBank {
  const keep = { ...(prev.source ? { source: prev.source } : {}), ...(prev.replaceCards ? { replaceCards: true } : {}) };
  const exercises = prev.exercises.map((e) => (next.fills[e.id] ? { ...e, ...next.fills[e.id], aliases: [...new Set([...e.aliases, ...(next.fills[e.id]!.aliases ?? [])])] } : e));
  const prevIds = new Set(prev.exercises.map((e) => e.id));
  const fills = { ...prev.fills };
  for (const [id, f] of Object.entries(next.fills)) {
    if (prevIds.has(id)) continue;
    fills[id] = { ...fills[id], ...f, ...(f.aliases ? { aliases: [...new Set([...(fills[id]?.aliases ?? []), ...f.aliases])] } : {}) };
  }
  return { ...keep, exercises: [...exercises, ...next.exercises], fills };
}

export function formatReport(r: ImportReport, applied: boolean): string {
  const lines: string[] = [];
  const sec = (title: string, items: string[]) => { if (items.length) lines.push('', `${title} (${items.length})`, ...items.map((x) => `  - ${x}`)); };
  lines.push(`${applied ? 'APPLIED' : 'DRY RUN (nothing written; add --apply to write)'}`);
  lines.push(`Read ${r.files.length} file(s), found ${r.found} exercise(s).`);
  sec('New exercises', r.added.map((a) => `${a.name}  [${a.id}]  from ${a.file}`));
  sec('Matched to existing exercises', r.merged.map((m) => `${m.name} → ${m.into}${m.filled.length ? `  (fills: ${m.filled.join(', ')})` : '  (nothing new)'}`));
  sec('Conflicts: kept the bank value, please check', r.conflicts.map((c) => `${c.name} · ${c.field}: bank "${c.bank}" vs imported "${c.imported}" (${c.file})`));
  sec('Duplicates in the import (merged)', r.duplicates.map((d) => `${d.name} in ${d.files.join(', ')}`));
  sec('Missing fields (Annie to fill in the app)', r.missing.map((m) => `${m.name}: ${m.fields.join(', ')} (${m.file})`));
  sec('Words the app does not recognise (dropped)', r.unknown.map((u) => `${u.name} · ${u.field}: "${u.value}" (${u.file})`));
  sec('Skipped files', r.skippedFiles.map((s) => `${s.file}: ${s.reason}`));
  return lines.join('\n');
}
