// npm run import-bank -- <folder or .xlsx> [--apply] [--out <file>]
//
// Two modes:
//  - Annie's spreadsheet (.xlsx, sheet "Exercise Library"): the SOURCE OF TRUTH. The bank becomes
//    exactly its rows; card exercises are matched in and keep their ids; card-only moves Annie
//    used are kept and tagged; everything else is removed. See scripts/import-sheet.ts.
//  - Notes (.md, .json, .txt): merged INTO the bank by name and aliases; fills empty fields only.
// Both print a report first. The spreadsheet itself is never copied into the repo: only the
// exercise text ends up in shared/bank-imported.json.
//
// DRY RUN by default: nothing is written. With --apply it writes shared/bank-imported.json
// (or --out). After shipping, the server adds the new exercises and fills empty fields on its
// next start; it never overwrites anything Annie has edited in the app.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARD_BANK, ImportedBank, applyImport } from '../shared/bank';
import ExcelJS from 'exceljs';
import { combineImports, formatReport, mergeIntoBank, parseJson, parseText, type ImportReport, type RawExercise } from './import-bank-lib';
import { bankFromSheet, formatSheetReport, type SheetReport, type SheetRow } from './import-sheet';

const DEFAULT_OUT = fileURLToPath(new URL('../shared/bank-imported.json', import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith('.') || name === '__MACOSX') return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const cellText = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    const o = v as { text?: unknown; hyperlink?: unknown; result?: unknown; richText?: { text: string }[] };
    if (o.richText) return o.richText.map((r) => r.text).join('');
    return String(o.hyperlink ?? o.text ?? o.result ?? '');
  }
  return String(v);
};
const HEADERS: Record<string, keyof SheetRow> = {
  exercise: 'exercise', 'primary muscle group': 'primary', secondary: 'secondary', equipment: 'equipment', category: 'category',
  'coaching cue': 'cue', 'video / links': 'video', 'easier version': 'easier', 'harder version': 'harder',
};

/** Read the "Exercise Library" rows (by header name) and the "By Category" counts. */
export async function readSheet(path: string): Promise<{ rows: SheetRow[]; byCategory?: Record<string, number> }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const lib = wb.getWorksheet('Exercise Library') ?? wb.worksheets[0];
  if (!lib) throw new Error('No sheet "Exercise Library"');
  const cols = new Map<number, keyof SheetRow>();
  lib.getRow(1).eachCell((c, i) => { const k = HEADERS[cellText(c.value).trim().toLowerCase()]; if (k) cols.set(i, k); });
  if (![...cols.values()].includes('exercise')) throw new Error('No "Exercise" column in the first row');
  const rows: SheetRow[] = [];
  lib.eachRow((row, n) => {
    if (n === 1) return;
    const r = { exercise: '', primary: '', secondary: '', equipment: '', category: '', cue: '', video: '', easier: '', harder: '' };
    for (const [i, k] of cols) r[k] = cellText(row.getCell(i).value).trim();
    if (r.exercise) rows.push(r);
  });
  const bc = wb.getWorksheet('By Category');
  let byCategory: Record<string, number> | undefined;
  if (bc) {
    byCategory = {};
    bc.eachRow((row, n) => { if (n === 1) return; const k = cellText(row.getCell(1).value).trim(); const v = Number(cellText(row.getCell(2).value)); if (k && Number.isFinite(v)) byCategory![k] = v; });
  }
  return { rows, byCategory };
}

/** Spreadsheet mode: the sheet becomes the whole bank. */
export async function runSheetImport(xlsx: string, opts: { apply?: boolean; out?: string } = {}): Promise<{ report: SheetReport; text: string; wrote?: string }> {
  const out = opts.out ?? DEFAULT_OUT;
  const prev: ImportedBank = existsSync(out) ? ImportedBank.parse(JSON.parse(readFileSync(out, 'utf8'))) : { exercises: [], fills: {} };
  const { rows, byCategory } = await readSheet(xlsx);
  const { exercises, report } = bankFromSheet(rows, CARD_BANK, applyImport(CARD_BANK, prev), byCategory);
  let wrote: string | undefined;
  if (opts.apply) {
    const next = ImportedBank.parse({ source: 'Annie Exercise Library (spreadsheet)', replaceCards: true, exercises, fills: {} });
    writeFileSync(out, JSON.stringify(next, null, 2) + '\n');
    wrote = out;
  }
  return { report, text: formatSheetReport(report, !!opts.apply), wrote };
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
    if (ext === 'xlsx') { skipped.push({ file, reason: 'a spreadsheet: import it on its own (spreadsheet mode)' }); continue; }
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
    console.error('Usage: npm run import-bank -- <folder or .xlsx> [--apply] [--out <file>]');
    process.exit(2);
  }
  // A spreadsheet (or a folder holding exactly one) is the source of truth for the whole bank.
  const sheet = folder.toLowerCase().endsWith('.xlsx') ? folder
    : statSync(folder).isDirectory() ? walk(folder).filter((p) => p.toLowerCase().endsWith('.xlsx')) : [];
  const xlsx = typeof sheet === 'string' ? sheet : sheet.length === 1 ? sheet[0] : undefined;
  const r = xlsx ? await runSheetImport(xlsx, { apply, out }) : runImport(folder, { apply, out });
  console.log(r.text);
  if (r.wrote) console.log(`\nWrote ${r.wrote}. Run npm test, then ship as usual.`);
}
