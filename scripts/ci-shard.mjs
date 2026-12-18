// Which test files each of GitHub's test machines runs (Dec 18 2026), so they all finish at about the same time.
//
//   node scripts/ci-shard.mjs <machine> <machines>   → that machine's spec files, space-separated
//   node scripts/ci-shard.mjs --times <job logs…>     → rewrite e2e/durations.json from finished CI runs' logs
//
// Playwright's own --shard deals out tests in file order, so neighbors that are all slow (templates,
// timer-back, timer-sideways-words) landed on one machine: 9.5 min there, 2.5 min elsewhere. Here each file
// goes, slowest first, to the machine with the least to do, using e2e/durations.json (seconds per file, both
// browsers, from a real run). A file it doesn't know yet counts as 30 s. Refresh the times now and then:
//   for id in $(gh api repos/pauldmyer/annie-workout-app/commits/<sha>/check-runs --jq '.check_runs[] | select(.name|test("e2e [0-9]")) | .id'); do
//     gh api repos/pauldmyer/annie-workout-app/actions/jobs/$id/logs > /tmp/ci-$id.log; done
//   node scripts/ci-shard.mjs --times /tmp/ci-*.log
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const E2E = fileURLToPath(new URL('../e2e/', import.meta.url));
const TIMES = `${E2E}durations.json`;
export const UNKNOWN = 30;

/** Every spec file, split into `machines` lists, slowest first onto the least-loaded machine. */
export function plan(files, times, machines) {
  const est = (f) => times[f] ?? UNKNOWN;
  const bins = Array.from({ length: machines }, () => ({ seconds: 0, files: [] }));
  for (const f of [...files].sort((a, b) => est(b) - est(a) || a.localeCompare(b))) {
    const bin = bins.reduce((min, b) => (b.seconds < min.seconds ? b : min));
    bin.seconds += est(f);
    bin.files.push(f);
  }
  for (const b of bins) b.files.sort();
  return bins;
}

/** Seconds per spec file from Playwright's list output ("✓  12 [iphone] › e2e/x.spec.ts:3:1 › … (4.2s)"). */
export function timesFromLogs(texts) {
  const per = {};
  for (const text of texts) {
    for (const line of text.split('\n')) {
      const m = line.match(/[✓✘]\s+\d+ \[[^\]]+\] › e2e\/(\S+?\.spec\.ts):\d+:\d+ › .* \(([\d.]+)(ms|s|m)\)\s*$/);
      if (!m) continue;
      const v = Number(m[2]);
      per[m[1]] = (per[m[1]] ?? 0) + (m[3] === 'ms' ? v / 1000 : m[3] === 'm' ? v * 60 : v);
    }
  }
  return Object.fromEntries(Object.entries(per).sort().map(([f, s]) => [f, Math.round(s)]));
}

const specs = () => readdirSync(E2E).filter((f) => f.endsWith('.spec.ts')).sort();

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [a, ...rest] = process.argv.slice(2);
  if (a === '--times') {
    const times = timesFromLogs(rest.map((p) => readFileSync(p, 'utf8')));
    if (!Object.keys(times).length) throw new Error('No test times found in those logs.');
    writeFileSync(TIMES, `${JSON.stringify(times, null, 1)}\n`);
    console.log(`Wrote ${Object.keys(times).length} files' times to e2e/durations.json.`);
  } else {
    const k = Number(a), n = Number(rest[0]);
    if (!(n >= 1 && k >= 1 && k <= n)) throw new Error('Usage: node scripts/ci-shard.mjs <machine> <machines>');
    const bins = plan(specs(), JSON.parse(readFileSync(TIMES, 'utf8')), n);
    console.log(bins[k - 1].files.map((f) => `e2e/${f}`).join(' '));
  }
}
