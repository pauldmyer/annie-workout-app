// npm run design:brief -- <backup.json> [--today YYYY-MM-DD]
// npm run design:brief -- <backup.json> --from "<her template name>" --out <starter.json>
//
// For the design-workout skill. Reads Annie's backup (Studio → Download a backup) and prints what a
// workout suggestion should start from: her classes, the built-in templates and her own, her favorite
// and recent moves, what's already sent, and every move she has by category (with its id).
// --from writes one of her own templates as a starting file for `npm run link` (her sets, timings,
// warm-up and closing; change the moves, keep the shape). Read-only: the backup isn't changed.

import { readFileSync, writeFileSync } from 'node:fs';
import { localDate } from '../shared/dates';
import { brief, findTemplate, starterFrom, type DesignBackup } from './design-lib';

const args = process.argv.slice(2).filter((a) => a !== '--');
const flag = (n: string) => { const i = args.indexOf(n); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const today = flag('--today') ?? localDate();
const from = flag('--from');
const out = flag('--out');
const file = args[0];
if (!file) {
  console.log('Usage: npm run design:brief -- <backup.json> [--today YYYY-MM-DD] [--from "<her template name>" --out <starter.json>]');
  process.exit(1);
}
const backup = JSON.parse(readFileSync(file, 'utf8')) as DesignBackup & { app?: string };
if (backup.app !== 'annie-workout-app') { console.log(`${file} isn't a backup of Annie's app (Studio → Download a backup).`); process.exit(1); }

if (from) {
  const t = findTemplate(backup, from);
  if (!t) {
    console.log(`No template of hers is called "${from}". Hers: ${(backup.templates ?? []).map((x) => `"${x.name}"`).join(', ') || '(none)'}.`);
    process.exit(1);
  }
  if (!out) { console.log('Add --out <starter.json> (a scratch folder, never the repo).'); process.exit(1); }
  writeFileSync(out, JSON.stringify(starterFrom(t), null, 2) + '\n');
  console.log(`Wrote ${out}: "${t.name}" with her moves. Change the moves and title, add "send", then: npm run link -- ${out} --bank ${file}`);
} else {
  console.log(brief(backup, { today }).join('\n'));
}
