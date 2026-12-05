// npm run art:notes -- <backup.json>
//
// Reads a Studio backup (Studio → bottom of any page → Download a backup) and lists Annie's picture
// reviews: what she asked to change (with her note), what she approved, and which reviews are of
// an older drawing (redrawn since). Read-only: it never changes the backup or the app's data.

import { readFileSync } from 'node:fs';
import { artStatus, reviewIsStale } from '../../shared/art-review';
import { ART, versionOf } from '../../shared/art-registry';
import type { ArtReview, Exercise } from '../../shared/types';

const file = process.argv.slice(2).find((a) => a !== '--');
if (!file) { console.log('Usage: npm run art:notes -- <backup.json>'); process.exit(0); }
const backup = JSON.parse(readFileSync(file, 'utf8')) as { exercises?: Exercise[]; artReviews?: Record<string, ArtReview> };
const rows: { id: string; name: string; review: ArtReview }[] = [
  ...(backup.exercises ?? []).filter((e) => e.artReview).map((e) => ({ id: e.id, name: e.name, review: e.artReview! })),
  ...Object.entries(backup.artReviews ?? {}).map(([id, review]) => ({ id, name: ART.get(id)?.label ?? id, review })),
];
const group = (title: string, list: typeof rows) => {
  if (!list.length) return;
  console.log(`\n${title} (${list.length})`);
  for (const r of list) console.log(`  ${r.id} · ${r.name}${r.review.note ? `\n      Annie: "${r.review.note}"` : ''}   (${r.review.at.slice(0, 10)})`);
};
const now = (r: (typeof rows)[number]) => artStatus(r.review, versionOf(r.id));
group('Needs a change: redraw these', rows.filter((r) => now(r) === 'changes-requested'));
group('Redrawn since Annie looked: waiting for her again', rows.filter((r) => reviewIsStale(r.review, versionOf(r.id))));
group('Pending, with a note', rows.filter((r) => now(r) === 'pending' && !reviewIsStale(r.review, versionOf(r.id)) && r.review.note));
group("Approved: That's my version", rows.filter((r) => now(r) === 'approved'));
if (!rows.length) console.log('No picture reviews in this backup yet.');
