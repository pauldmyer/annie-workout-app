// npm run import-bank -- <folder> [--apply] [--out <file>]
//
// Reads Annie's exercise notes (a folder of .md, .json and .txt files, e.g. the unzipped export
// Paul sends from her Claude chat), merges them with the bank by name and aliases, and prints a
// report: new exercises, matches, conflicts, duplicates, missing fields, unrecognised words.
//
// DRY RUN by default: nothing is written. With --apply it writes shared/bank-imported.json
// (or --out). After shipping, the server adds the new exercises and fills empty fields on its
// next start; it never overwrites anything Annie has edited in the app.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { CARD_BANK, ImportedBank, applyImport } from '../shared/bank';
import { combineImports, formatReport, mergeIntoBank, parseJson, parseText, type ImportReport, type RawExercise } from './import-bank-lib';

const DEFAULT_OUT = new URL('../shared/bank-imported.json', import.meta.url).pathname;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith('.') || name === '__MACOSX') return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function runImport(folder: string, opts: { apply?: boolean; out?: string } = {}): { report: ImportReport; text: string; wrote?: string } {
  if (!existsSync(folder) || !statSync(folder).isDirectory()) throw new Error(`Not a folder: ${folder}`);
  const out = opts.out ?? DEFAULT_OUT;
  const prev: ImportedBank = existsSync(out) ? ImportedBank.parse(JSON.parse(readFileSync(out, 'utf8'))) : { exercises: [], fills: {} };
  const bank = applyImport(CARD_BANK, prev);

  const files: string[] = [];
  const skipped: ImportReport['skippedFiles'] = [];
  const raws: RawExercise[] = [];
  for (const path of walk(folder).sort()) {
    const file = relative(folder, path) || basename(path);
    const ext = path.toLowerCase().split('.').pop();
    if (!['md', 'markdown', 'txt', 'json'].includes(ext ?? '')) { skipped.push({ file, reason: 'not .md, .txt or .json' }); continue; }
    try {
      const text = readFileSync(path, 'utf8');
      const found = ext === 'json' ? parseJson(text, file) : parseText(text, file);
      files.push(file);
      if (!found.length) skipped.push({ file, reason: 'no exercises found' });
      raws.push(...found);
    } catch (e) {
      skipped.push({ file, reason: e instanceof Error ? e.message : 'could not read' });
    }
  }
  const { imported, report } = mergeIntoBank(bank, raws, files, skipped);
  let wrote: string | undefined;
  if (opts.apply) {
    const next = combineImports(prev, imported);
    ImportedBank.parse(next);
    writeFileSync(out, JSON.stringify(next, null, 2) + '\n');
    wrote = out;
  }
  return { report, text: formatReport(report, !!opts.apply), wrote };
}

// Command line (vite-node runs this file directly).
const argv = process.argv.slice(2).filter((a) => a !== '--');
if (argv.length && !process.env.VITEST) {
  const apply = argv.includes('--apply');
  const outAt = argv.indexOf('--out');
  const out = outAt >= 0 ? argv[outAt + 1] : undefined;
  const folder = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--out');
  if (!folder) {
    console.error('Usage: npm run import-bank -- <folder> [--apply] [--out <file>]');
    process.exit(2);
  }
  const r = runImport(folder, { apply, out });
  console.log(r.text);
  if (r.wrote) console.log(`\nWrote ${r.wrote}. Run npm test, then ship as usual.`);
}
