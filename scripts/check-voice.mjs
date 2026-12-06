// Approved audio must stay byte-identical (AGENTS.md → Hard constraints). Runs first in
// `npm run check` and in CI. Exits non-zero on any difference.
//  - The reference voice (voice.js, phone-audio.js, voice-track-time.js) must match both its
//    pinned hash and the read-only copy in reference/annie-timer/dist.
//  - Extra approved clips (Supertonic 3 · F2, rendered and listened to) are pinned by hash.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const REFERENCE = {
  'voice.js': '7ec5a8821143058650490a82a1b8b148d7f55c864a420550fd39fda632554f79',
  'phone-audio.js': 'ac029ce71dc076c3eaa8c047f028ab3100c71dd93503f625882903d3e6f88fe1',
  'voice-track-time.js': 'bbc1d6d8211d8d91c121c4591f2655845a0ddc8f8c36a61c541b0f583d0478f8',
};
const EXTRA = {
  // "That's halfway." 24 kHz mono 16-bit, 0.898 s. Added by Luke, Dec 2026.
  'thats-halfway.wav': 'e4a43334997b9ed10122054f5f5b2f113fe78e5477218b3c11ffa6861b393b46',
};
// "Start <name>." clips (tools/render-names.py). Each file must match its manifest entry, and the
// manifest itself is pinned: after an approved re-render, update this hash in the same change.
const NAMES_MANIFEST = 'cf6f4b28c1e61c4b7bff32be5942561b07dfa35c303fee3c0b4294a23fc47e8a';
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

let ok = true;
for (const [f, expected] of Object.entries(REFERENCE)) {
  const pub = sha(`public/timer/${f}`);
  const good = pub === expected && sha(`reference/annie-timer/dist/${f}`) === expected;
  ok &&= good;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${f} ${pub}`);
}
for (const [f, expected] of Object.entries(EXTRA)) {
  const got = sha(`public/timer/${f}`);
  const good = got === expected;
  ok &&= good;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${f} ${got}`);
}
const manifestPath = 'public/timer/names/manifest.json';
const manifestHash = sha(manifestPath);
const manifestOk = manifestHash === NAMES_MANIFEST;
ok &&= manifestOk;
console.log(`${manifestOk ? 'ok  ' : 'FAIL'} names/manifest.json ${manifestHash}`);
const clips = JSON.parse(readFileSync(manifestPath, 'utf8')).clips;
let bad = 0;
for (const [id, c] of Object.entries(clips)) {
  if (!c.file) continue;
  if (sha(`public/timer/names/${c.file}`) !== c.sha256) { bad++; console.log(`FAIL names/${c.file} (${id}) differs from its manifest entry`); }
}
ok &&= bad === 0;
console.log(`${bad ? 'FAIL' : 'ok  '} ${Object.keys(clips).length} name clips match their manifest`);
if (!ok) {
  console.error('Approved audio differs. Do not edit, re-encode or replace files in public/timer/.');
  process.exit(1);
}
