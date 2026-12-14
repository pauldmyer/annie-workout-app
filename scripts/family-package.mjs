// npm run family:package -- [--voice <supertonic-3 folder>] [--out <folder>]
//
// Builds the "Annie App" folder for Paul's laptop (docs/family-project-plan.md §4), and a zip of it:
//   Annie App/README.md                      family/annie-app/README.md
//   Annie App/Looking after the app.md       MAINTAINING.md, as it is in the repo today
//   Annie App/backups/README.md              where backups go
//   Annie App/voice-model/README.md          what the voice files are
//   Annie App/voice-model/supertonic-3/      only with --voice: the model, checked file by file
//                                            against tools/voice-model.sha256 (refused if any differs)
// No code and no secrets: the code comes fresh from GitHub in each session. Writes to dist-family/
// (or --out), never into the Annie App folder itself.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2).filter((a) => a !== '--');
const flag = (name) => { const i = args.indexOf(name); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const voice = flag('--voice');
const out = resolve(flag('--out') ?? join(repo, 'dist-family'));
const folder = join(out, 'Annie App');

/** Every model file, checked against the approved list; returns the problems (none = the approved model). */
export function checkModel(dir) {
  const problems = [];
  for (const line of readFileSync(join(repo, 'tools/voice-model.sha256'), 'utf8').split('\n').filter(Boolean)) {
    const [hash, file] = line.split(/\s+/);
    const p = join(dir, file);
    if (!existsSync(p)) { problems.push(`missing: ${file}`); continue; }
    if (createHash('sha256').update(readFileSync(p)).digest('hex') !== hash) problems.push(`not the approved file: ${file}`);
  }
  return problems;
}

if (voice) {
  const problems = checkModel(resolve(voice));
  if (problems.length) {
    console.error(`${voice} isn't the approved voice model:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
}

rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
cpSync(join(repo, 'family/annie-app'), folder, { recursive: true });
cpSync(join(repo, 'MAINTAINING.md'), join(folder, 'Looking after the app.md'));
if (voice) cpSync(resolve(voice), join(folder, 'voice-model/supertonic-3'), { recursive: true });

const zip = join(out, voice ? 'Annie App (with voice).zip' : 'Annie App.zip');
rmSync(zip, { force: true });
execFileSync('zip', ['-qr', '-X', zip, 'Annie App', '-x', '*.DS_Store'], { cwd: out });
console.log(`Built ${folder}\nZipped ${zip} (${(statSync(zip).size / 1e6).toFixed(1)} MB)${voice ? '' : '\nNo voice model in it: add --voice ~/.cache/annie-voice/supertonic-3 on the Mac that has it, or copy that folder into "Annie App/voice-model/" by hand.'}`);
