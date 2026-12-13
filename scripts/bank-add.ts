// npm run bank:add -- <backup.json> [<id or exact name> …] [--apply]
//
// Copies moves Annie made in the app into the repo's bank (shared/bank-imported.json), with the id
// and words from her backup, so a picture (shared/art/<id>.json) and a voice clip
// (public/timer/names/<id>.wav) can be made for them (the new-exercise skill).
//
//   no names   lists her app moves that aren't in the repo yet (nothing written)
//   names      shows what would be copied (a dry run)
//   --apply    copies them
//
// Her words are copied exactly. Left out: what only the app keeps (her favorite star, her video,
// her picture review, "Show this picture in workouts", one-off moves). The live app already has
// these moves; on its next start it only fills fields that are empty there, so nothing of hers
// changes. Never commit the backup itself.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { BANK } from '../shared/bank';
import { Exercise as ExerciseSchema } from '../shared/schema';
import type { Exercise } from '../shared/types';
import { addToBankFile, newAppMoves, norm, pick } from './bank-add-lib';

const OUT = fileURLToPath(new URL('../shared/bank-imported.json', import.meta.url));

const args = process.argv.slice(2).filter((a) => a !== '--');
const apply = args.includes('--apply');
const [file, ...wanted] = args.filter((a) => a !== '--apply');
if (!file) {
  console.log('Usage: npm run bank:add -- <backup.json> [<id or exact name> …] [--apply]');
  process.exit(1);
}
const backup = z.object({ app: z.literal('annie-workout-app'), exercises: z.array(z.unknown()) }).passthrough().parse(JSON.parse(readFileSync(file, 'utf8')));
const all = backup.exercises.map((e) => ExerciseSchema.safeParse(e)).filter((r) => r.success).map((r) => r.data as Exercise);
const fresh = newAppMoves(all);
const line = (e: Exercise) => `  ${e.name}  [${e.id}]  ${e.category ?? 'no category'} · ${e.equipment.join(e.equipmentEither ? ' / ' : ' + ') || 'no equipment'} · cue: ${e.cue ? `"${e.cue}"` : '(none)'}`;
if (!wanted.length) {
  console.log(fresh.length ? `Moves Annie made in the app that the repo doesn't have yet (${fresh.length}):\n${fresh.map(line).join('\n')}` : 'Every move Annie made in the app is already in the repo.');
  process.exit(0);
}
const { found, missing } = pick(fresh, wanted);
for (const m of missing) {
  const there = BANK.find((e) => e.id === m || norm(e.name) === norm(m));
  console.log(there ? `Already in the repo: ${there.name} [${there.id}]` : `Not one of her new app moves in this backup: "${m}" (check the spelling, or take a newer backup)`);
}
if (!found.length) process.exit(1);
console.log(`${apply ? 'COPIED into shared/bank-imported.json' : 'DRY RUN (add --apply to copy)'}:\n${found.map(line).join('\n')}`);
if (apply) writeFileSync(OUT, addToBankFile(readFileSync(OUT, 'utf8'), found));
