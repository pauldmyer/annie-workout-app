// npm run art:missing [-- --category <Category>]
//
// Lists Annie's exercises that have no picture yet, in her category order, with what a picture
// needs: her cue, equipment and how she handles sides. Also lists the timer block items that
// should have a picture (Run, Farmer Carry, Plank). Exercises Annie added in the app aren't in
// this list until they're in shared/bank-imported.json; for those, ask Paul for a backup
// (Studio → Download a backup) or the names from Studio → Exercises → Pictures.

import { ART, blockArtId } from '../../shared/art-registry';
import { BANK, CATEGORIES } from '../../shared/bank';

const args = process.argv.slice(2).filter((a) => a !== '--');
const i = args.indexOf('--category');
const only = i >= 0 ? args[i + 1]?.toLowerCase() : undefined;

let total = 0;
for (const c of CATEGORIES) {
  if (only && c.toLowerCase() !== only) continue;
  const list = BANK.filter((e) => e.category === c && !e.oneOff && !ART.has(e.id));
  if (!list.length) continue;
  console.log(`\n${c} (${list.length})`);
  for (const e of list) {
    total++;
    console.log(`  ${e.id} · ${e.name} · ${e.equipment.join(e.equipmentEither ? ' / ' : ' + ')}${e.sides ? ' · ' + e.sides : ''}\n      cue: ${e.cue || '(none)'}`);
  }
}
const uncategorized = BANK.filter((e) => !e.category && !e.oneOff && !ART.has(e.id));
for (const e of uncategorized) { total++; console.log(`  (no category) ${e.id} · ${e.name}`); }
// Block items: named timer items with their own picture (docs/art-style.md §7a).
const blocks = ['Run', 'Farmer Carry', 'Plank'].filter((n) => !blockArtId(n));
if (!only && blocks.length) console.log(`\nTimer items without a picture: ${blocks.join(', ')}`);
console.log(`\n${total} exercise(s) without a picture.`);
