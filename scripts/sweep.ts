// npm run sweep -- <backup.json> [--today YYYY-MM-DD]
//
// For the sweep skill: everything missing or waiting, from Annie's backup (Studio → Download a backup)
// next to the repo. Moves made in the app not in the repo yet, moves with no picture or no spoken name,
// pictures she marked "Needs a change" or hasn't looked at, notes to check, videos and storage, class
// days with no workout in the next two weeks, invites that ran out. Each with the skill that fixes it.
// Read-only: nothing is changed or sent. Check the live app separately (/api/health).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ART, versionOf } from '../shared/art-registry';
import { BANK } from '../shared/bank';
import { localDate } from '../shared/dates';
import { BUILTIN_CLIPS } from '../src/timer/voice-clips';
import { report, sweep, type SweepBackup } from './sweep-lib';

const args = process.argv.slice(2).filter((a) => a !== '--');
const i = args.indexOf('--today');
const today = i >= 0 ? args.splice(i, 2)[1]! : localDate();
const file = args[0];
if (!file) { console.log('Usage: npm run sweep -- <backup.json> [--today YYYY-MM-DD]'); process.exit(1); }
const backup = JSON.parse(readFileSync(file, 'utf8')) as SweepBackup & { app?: string; exportedAt?: string };
if (backup.app !== 'annie-workout-app') { console.log(`${file} isn't a backup of Annie's app (Studio → Download a backup).`); process.exit(1); }
const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../public/timer/names/manifest.json', import.meta.url)), 'utf8')) as { clips: Record<string, unknown> };

console.log(`Sweep of the backup from ${backup.exportedAt ? localDate(new Date(backup.exportedAt)) : '(no date)'}, as of ${today}.\n`);
console.log(report(sweep(backup, { bank: BANK, artVersion: versionOf, artLabel: (id) => ART.get(id)?.label, clips: new Set([...Object.keys(manifest.clips), ...Object.keys(BUILTIN_CLIPS)]) }, { today })).join('\n'));
