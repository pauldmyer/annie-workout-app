import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { describe, expect, test } from 'vitest';
import { ImportedBank } from '../shared/bank';
import { runSheetImport } from './import-bank';
import { nameParts, spokenFor } from './import-sheet';

// A small FIXTURE spreadsheet built here, shaped like Annie's. Never the real file.
async function fixture(rows: (string | null)[][], byCategory: [string, number][]) {
  const dir = mkdtempSync(join(tmpdir(), 'annie-sheet-'));
  const wb = new ExcelJS.Workbook();
  const lib = wb.addWorksheet('Exercise Library');
  lib.addRow(['Exercise', 'Primary Muscle Group', 'Secondary', 'Equipment', 'Category', 'Coaching Cue', 'Video / Links', 'Easier Version', 'Harder Version']);
  rows.forEach((r) => lib.addRow(r));
  const bc = wb.addWorksheet('By Category');
  bc.addRow(['Category', '# Exercises']);
  byCategory.forEach((r) => bc.addRow(r));
  const path = join(dir, 'fixture.xlsx');
  await wb.xlsx.writeFile(path);
  return { path, out: join(dir, 'bank-imported.json') };
}

const ROWS: (string | null)[][] = [
  ['Goblet Squat', 'Quads', 'Glutes', 'Dumbbell', 'Squat', 'A different cue from the card.', null, 'Easier text', 'Harder text'],
  ['Plank Row (Renegade Row)', 'Back', 'Core', 'Dumbbell', 'Back', 'Plank on the dumbbells, row without rocking the hips.', 'https://youtu.be/x', 'Knees down', 'Push-up between rows'],
  ['Donkey Kick / Glute Kickback', 'Glutes', null, 'Bodyweight / Dumbbell', 'Glutes', 'Kick the heel up.', 'not a link', 'Smaller range', 'Ankle weight'],
  ['Tate Press', 'Triceps', 'Chest', 'Dumbbell + Bench', 'Triceps', 'Elbows out.', null, 'Lighter', 'Heavier'],
  ['Mystery Move', 'Calves', null, 'Band', 'Core', null, null, null, null],
];

describe('spreadsheet import (fixture)', () => {
  test('dry run: maps every column, keeps card ids, reports renames, removals, conflicts and gaps', async () => {
    const f = await fixture(ROWS, [['Squat', 1], ['Back', 1], ['Glutes', 1], ['Triceps', 1], ['Core', 1], ['TOTAL', 5]]);
    const { report, text, wrote } = await runSheetImport(f.path, { out: f.out });
    expect(wrote).toBeUndefined();
    expect(existsSync(f.out)).toBe(false);
    expect(text).toMatch(/^DRY RUN/);
    expect(report.rows).toBe(5);
    expect(report.matchedExact).toEqual(['Goblet Squat']);
    expect(report.renamed).toEqual([{ from: 'Plank Row', to: 'Plank Row (Renegade Row)', id: 'plank-row' }]);
    expect(report.expectedRenamesMissing).toHaveLength(7); // the other renames aren't in this small sheet
    expect(report.keptCardOnly.map((k) => k.name)).toEqual(['Kettlebell High Pull']);
    expect(report.removed.map((r) => r.id)).toContain('curl'); // not in this sheet → removed
    expect(report.removed.map((r) => r.id)).not.toContain('kettlebell-high-pull');
    expect(report.cueConflicts).toEqual([{ name: 'Goblet Squat', card: 'DB at the chest, sit straight down, chest tall.', sheet: 'A different cue from the card.' }]);
    expect(report.missing).toEqual([{ name: 'Mystery Move', fields: ['equipment', 'cue', 'easier', 'harder'] }]);
    expect(report.unknown).toEqual([{ name: 'Mystery Move', field: 'equipment', value: 'Band' }]);
    expect(report.categoryCheck).toEqual(['Category order differs: Squat, Back, Glutes, Triceps, Core']);
  });

  test('--apply: the sheet becomes the whole bank', async () => {
    const f = await fixture(ROWS, []);
    await runSheetImport(f.path, { out: f.out, apply: true });
    const imp = ImportedBank.parse(JSON.parse(readFileSync(f.out, 'utf8')));
    expect(imp.replaceCards).toBe(true);
    const by = (name: string) => imp.exercises.find((e) => e.name === name)!;
    expect(imp.exercises.map((e) => e.name)).toEqual(['Goblet Squat', 'Plank Row (Renegade Row)', 'Donkey Kick / Glute Kickback', 'Tate Press', 'Mystery Move', 'Kettlebell High Pull']);
    // A renamed card keeps its id, picture details and card name (as an alias).
    expect(by('Plank Row (Renegade Row)')).toMatchObject({ id: 'plank-row', category: 'Back', demoUrl: 'https://youtu.be/x', primaryMuscle: 'Back', secondaryMuscles: ['Core'], easier: 'Knees down' });
    expect(by('Plank Row (Renegade Row)').aliases).toEqual(expect.arrayContaining(['Plank Row', 'Renegade Row']));
    // "/" = either works; "+" = both needed; "Dumbbell" → "Dumbbells"; nothing inferred (no Mat).
    expect(by('Donkey Kick / Glute Kickback')).toMatchObject({ id: 'donkey-kick-glute-kickback', equipment: ['Bodyweight', 'Dumbbells'], equipmentEither: true, aliases: ['Donkey Kick', 'Glute Kickback'], spoken: 'donkey kicks' });
    expect(by('Donkey Kick / Glute Kickback').demoUrl).toBeUndefined(); // not an https link
    expect(by('Tate Press')).toMatchObject({ equipment: ['Dumbbells', 'Bench'] });
    expect(by('Tate Press').equipmentEither).toBeUndefined();
    expect(by('Goblet Squat').equipment).toEqual(['Dumbbells']);
    expect(by('Kettlebell High Pull')).toMatchObject({ flag: 'On a card, not in the spreadsheet', category: 'Back' });
  });

  test("a move Annie made in the app (copied in for its picture and voice) survives a new import", async () => {
    const f = await fixture(ROWS, []);
    const mine = { id: 'ex_ab12cd34', name: 'Skater Hops', aliases: [], groups: ['Legs'], focus: 'Legs', equipment: ['Bodyweight'], category: 'Cardio', cue: 'Leap side to side, land soft.', source: 'Added by Annie in the app', custom: true };
    writeFileSync(f.out, JSON.stringify({ exercises: [mine], fills: {} }));
    const { report } = await runSheetImport(f.path, { out: f.out, apply: true });
    expect(report.keptFromApp).toEqual([{ id: 'ex_ab12cd34', name: 'Skater Hops' }]);
    expect(report.removed.map((r) => r.id)).not.toContain('ex_ab12cd34');
    expect(ImportedBank.parse(JSON.parse(readFileSync(f.out, 'utf8'))).exercises.find((e) => e.id === 'ex_ab12cd34')).toEqual(mine);
  });
});

describe('names', () => {
  test('parts of "/" and "(…)" names become aliases', () => {
    expect(nameParts('Plank Row (Renegade Row)')).toEqual(['Plank Row', 'Renegade Row']);
    expect(nameParts('V-Sit / V-Sit Biceps Hold')).toEqual(['V-Sit', 'V-Sit Biceps Hold']);
    expect(nameParts('Incline / Seated Curl')).toEqual(['Incline', 'Seated Curl']);
    expect(nameParts('Goblet Squat')).toEqual([]);
  });
  test('spoken names are natural and lowercase', () => {
    expect(spokenFor('Goblet Squat')).toBe('goblet squat');
    expect(spokenFor('Plank Row (Renegade Row)')).toBe('plank row');
    expect(spokenFor('V-Sit / V-Sit Biceps Hold')).toBe('V-sit biceps hold');
    expect(spokenFor('Donkey Kick / Glute Kickback')).toBe('donkey kicks');
    expect(spokenFor('Lunge Pulse, Row to Triceps Kickback')).toBe('lunge pulse, row to triceps kickback');
    expect(spokenFor('Reverse Lunge + Hammer Curl')).toBe('reverse lunge and hammer curl'); // never a spoken "+"
  });
});
