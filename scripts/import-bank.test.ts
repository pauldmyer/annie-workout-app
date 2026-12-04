import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { applyImport, CARD_BANK, ImportedBank } from '../shared/bank';
import { runImport } from './import-bank';

// A FAKE folder shaped like Paul's zip. These are test fixtures, never written to the real bank.
function fakeFolder() {
  const dir = mkdtempSync(join(tmpdir(), 'annie-import-'));
  writeFileSync(join(dir, 'moves.md'), [
    '# Narrow Squat',
    '- **Muscle groups:** Quads, glutes',
    '- Equipment: dumbbells',
    '- Cue: Feet hip-width, sit straight down.',
    '',
    '## Banded Bridge',
    'Muscles: glutes',
    'Equipment: band',
    'Cue: Squeeze at the top.',
    'Modifications: easier: feet closer; harder: one leg',
    'Video: https://youtu.be/example',
  ].join('\n'));
  writeFileSync(join(dir, 'more.json'), JSON.stringify([
    { name: 'Bicep Curl', cue: 'A different cue.', equipment: ['DBs'] },
    { name: 'banded bridge', harder: 'single leg, pause at top' },
  ]));
  mkdirSync(join(dir, 'chat'));
  writeFileSync(join(dir, 'chat', 'notes.txt'), 'Exercise: Wall Angel\nMuscles: upper back, shoulders\n');
  writeFileSync(join(dir, 'photo.png'), 'not text');
  return dir;
}

describe('import-bank', () => {
  test('dry run reports matches, conflicts, duplicates, missing fields and unknown words, and writes nothing', () => {
    const dir = fakeFolder();
    const out = join(dir, 'bank-imported.json');
    const { report, text, wrote } = runImport(dir, { out });
    expect(wrote).toBeUndefined();
    expect(existsSync(out)).toBe(false);

    expect(report.files).toEqual(['chat/notes.txt', 'more.json', 'moves.md']);
    expect(report.skippedFiles).toEqual([{ file: 'photo.png', reason: 'not .md, .txt or .json' }]);
    // Matched by name (Narrow Squat) and by alias ("Bicep curl" is an alias of Curl).
    expect(report.merged.map((m) => `${m.name}→${m.into}:${m.filled.join('+')}`)).toEqual(['Bicep Curl→Curl:', 'Narrow Squat→Narrow Squat:cue']);
    expect(report.conflicts.map((c) => `${c.name}.${c.field}`)).toEqual(['Curl.cue', 'Narrow Squat.groups']);
    expect(report.duplicates).toEqual([{ name: 'Banded Bridge', files: ['more.json', 'moves.md'] }]);
    expect(report.added.map((a) => a.id)).toEqual(['wall-angel', 'banded-bridge']);
    expect(report.missing).toEqual([
      { name: 'Wall Angel', fields: ['equipment', 'cue'], file: 'chat/notes.txt' },
      { name: 'Banded Bridge', fields: ['equipment'], file: 'moves.md' },
    ]);
    expect(report.unknown).toEqual([{ name: 'Banded Bridge', field: 'equipment', value: 'band', file: 'moves.md' }]);
    expect(text).toMatch(/^DRY RUN/);
  });

  test('--apply writes the import; the bank then has Annie’s new moves and only fills empty fields', () => {
    const dir = fakeFolder();
    const out = join(dir, 'bank-imported.json');
    runImport(dir, { apply: true, out });
    const imp = ImportedBank.parse(JSON.parse(readFileSync(out, 'utf8')));
    const bank = applyImport(CARD_BANK, imp);
    const by = (id: string) => bank.find((e) => e.id === id)!;
    expect(by('narrow-squat').cue).toBe('Feet hip-width, sit straight down.'); // was empty
    expect(by('curl').cue).toBe(CARD_BANK.find((e) => e.id === 'curl')!.cue); // conflict: card kept
    expect(by('banded-bridge')).toMatchObject({ groups: ['Glutes'], easier: 'feet closer', harder: 'one leg', demoUrl: 'https://youtu.be/example', cue: 'Squeeze at the top.' });
    expect(by('wall-angel').groups.sort()).toEqual(['Back', 'Shoulders']);
    expect(bank).toHaveLength(CARD_BANK.length + 2);

    // Running it again changes nothing new: everything now matches.
    const again = runImport(dir, { apply: true, out });
    expect(again.report.added).toEqual([]);
    expect(ImportedBank.parse(JSON.parse(readFileSync(out, 'utf8'))).exercises).toHaveLength(2);
  });
});
