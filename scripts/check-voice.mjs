// The approved voice files must stay byte-identical to the reference copy (AGENTS.md → Hard constraints).
// Runs first in `npm run check` and in CI. Exits non-zero on any difference.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const FILES = ['voice.js', 'phone-audio.js', 'voice-track-time.js'];
const EXPECTED = {
  'voice.js': '7ec5a8821143058650490a82a1b8b148d7f55c864a420550fd39fda632554f79',
  'phone-audio.js': 'ac029ce71dc076c3eaa8c047f028ab3100c71dd93503f625882903d3e6f88fe1',
  'voice-track-time.js': 'bbc1d6d8211d8d91c121c4591f2655845a0ddc8f8c36a61c541b0f583d0478f8',
};
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

let ok = true;
for (const f of FILES) {
  const pub = sha(`public/timer/${f}`);
  const ref = sha(`reference/annie-timer/dist/${f}`);
  const good = pub === ref && pub === EXPECTED[f];
  ok &&= good;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${f} ${pub}`);
}
if (!ok) {
  console.error('Voice files differ from the approved reference. Do not edit public/timer/*.js.');
  process.exit(1);
}
