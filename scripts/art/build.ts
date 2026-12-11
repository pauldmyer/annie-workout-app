// npm run art:build -- <spec.json> [more.json …]
//
// Writes shared/art/<exerciseId>.json from a picture SPEC, then runs every style check on it.
// A spec is a picture file whose keyframes may be written in angles (a "root" plus bone angles;
// see scripts/art/pose.ts) instead of joint positions. Each spec file holds one picture or an array.
// Specs are drafts: keep them in a scratch folder. The written art file is what gets committed.
//
// Exit code 1 if any picture fails a check (the file is still written, so the review sheet can
// show what's wrong).

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkArt } from '../../shared/art-check';
import { ArtData } from '../../shared/schema';
import { BANK } from '../../shared/bank';
import type { ArtKey } from '../../shared/types';
import { buildKey, type KeySpec } from './pose';

const ART_DIR = fileURLToPath(new URL('../../shared/art/', import.meta.url));
const ORDER = ['exerciseId', 'label', 'note', 'view', 'facing', 'sides', 'tempo', 'loop', 'still', 'contacts', 'gear', 'props', 'caption', 'foreshorten', 'behind', 'straight', 'blockItems', 'alternate', 'keys', 'reviewNotes', 'references'];

type Spec = Record<string, unknown> & { exerciseId: string; view?: 'side' | 'front'; facing?: 1 | -1; keys: (KeySpec | ArtKey)[] };

/** Pretty JSON with every [x, y] point on one line. */
export const formatArt = (o: unknown) => JSON.stringify(o, null, 2).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n';

export function buildArt(spec: Spec): Record<string, unknown> {
  const view = spec.view ?? 'side', facing = spec.facing ?? 1;
  const keys = spec.keys.map((k) => ('root' in k ? buildKey(k, view, facing) : k));
  const out: Record<string, unknown> = { ...spec, view, facing, keys };
  // Known fields in a readable order, then anything else, so a field is never dropped.
  const fields = [...ORDER, ...Object.keys(out).filter((f) => !ORDER.includes(f))];
  return Object.fromEntries(fields.filter((f) => out[f] !== undefined).map((f) => [f, out[f]]));
}

const files = process.argv.slice(2).filter((a) => a !== '--');
if (!files.length) { console.log('Usage: npm run art:build -- <spec.json> [more.json …]'); process.exit(0); }
let failed = 0;
for (const f of files) {
  const raw = JSON.parse(readFileSync(f, 'utf8')) as Spec | Spec[];
  for (const spec of Array.isArray(raw) ? raw : [raw]) {
    let art: Record<string, unknown>;
    try { art = buildArt(spec); } catch (e) {
      // e.g. a reach that's out of arm's length: report it and carry on with the rest of the batch.
      failed++;
      console.log(`✗ ${spec.exerciseId}: not written: ${(e as Error).message}`);
      continue;
    }
    const path = `${ART_DIR}${spec.exerciseId}.json`;
    writeFileSync(path, formatArt(art));
    let problems: string[];
    try { problems = checkArt(ArtData.parse(art), BANK); } catch (e) {
      // The schema refused it (a wrong field or a value out of range): say which, and carry on.
      const issues = (e as { issues?: { path: (string | number)[]; message: string }[] }).issues;
      problems = issues ? issues.map((i) => `${i.path.join('.')}: ${i.message}`) : [(e as Error).message];
    }
    if (problems.length) failed++;
    console.log(`${problems.length ? '✗' : '✓'} ${spec.exerciseId}${problems.length ? '\n    ' + problems.join('\n    ') : ''}`);
  }
}
if (failed) { console.log(`\n${failed} picture(s) fail a check. Fix the spec and build again.`); process.exit(1); }
