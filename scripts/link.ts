// npm run link -- <file.json> [--bank <backup.json>] [--base <url>] [--allow-missing]
//
// "Open in app" links (docs/family-project-plan.md §7). The file is a workout or a new exercise in the
// link format (shared/claude-link.ts → LinkPayload), for example:
//
//   { "kind": "workout",
//     "workout": { "template": "4x2", "title": "Legs & Glutes",
//                  "sets": [{ "moves": [{ "exerciseId": "goblet-squat" }, { "name": "Reverse Lunge" }] }] },
//     "send": { "date": "2026-12-11", "classes": ["6 am class"] } }
//
//   { "kind": "exercise", "exercise": { "name": "Bear Crawl", "category": "Core", "groups": ["Core"], "cue": "…" } }
//
// It checks the moves against Annie's bank (the repo's, or her backup's with --bank), prints the total
// from compile(), then the link and the code. Nothing is sent anywhere: the link only fills in a draft
// (or the new-move form) when a trainer opens it, and she taps Send or Save herself.

import { readFileSync } from 'node:fs';
import { checkLink, type Backup } from './link-lib';

const args = process.argv.slice(2).filter((a) => a !== '--');
const flag = (name: string) => { const i = args.indexOf(name); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const allowMissing = args.includes('--allow-missing');
if (allowMissing) args.splice(args.indexOf('--allow-missing'), 1);
const bankFile = flag('--bank');
const base = flag('--base');
const file = args[0];

if (!file) {
  console.error('Usage: npm run link -- <file.json> [--bank <backup.json>] [--base <url>] [--allow-missing]');
  process.exit(1);
}
const readJson = (p: string, what: string): unknown => {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { console.error(`Can't read ${what} ${p}: ${(e as Error).message}`); process.exit(1); }
};
const backup = bankFile ? readJson(bankFile, 'the backup') as Backup : undefined;
if (backup && !Array.isArray(backup.exercises)) { console.error(`${bankFile} isn't a backup (no "exercises"). Use Studio → Download a backup.`); process.exit(1); }

const r = await checkLink(readJson(file, 'the file'), { backup, base, allowMissing });
console.log(r.lines.join('\n'));
process.exit(r.ok ? 0 : 1);
