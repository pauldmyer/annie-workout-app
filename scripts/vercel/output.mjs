// npm run build:vercel (Vercel runs it; see vercel.json). After `npm run build`, writes the whole
// deployment in Vercel's Build Output format (v3), so what runs on Vercel is exactly what we tested:
//   .vercel/output/static/                 the built app (dist/)
//   .vercel/output/functions/api.func/     the API: server/vercel-function.ts bundled into one file
//   .vercel/output/config.json             routes: /api/* → the function; cache headers; the nightly backup cron
// No network, no account: it only writes files. `--out <dir>` writes elsewhere (tests).

import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECURITY_HEADERS } from './headers.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const out = resolve(args.includes('--out') ? args[args.indexOf('--out') + 1] : resolve(root, '.vercel/output'));
const functionOnly = args.includes('--function-only');

/** Node version for the function (Vercel: nodejs22.x / nodejs24.x / nodejs26.x). */
export const NODE_RUNTIME = 'nodejs24.x';

/** Routes: security headers everywhere; long-lived cache for hashed files; the service worker and manifest always revalidated; /api → the function. */
export const ROUTES = [
  { src: '^/(.*)$', headers: SECURITY_HEADERS, continue: true },
  { src: '^/sw\\.js$', headers: { 'cache-control': 'no-cache' }, continue: true },
  { src: '^/manifest\\.webmanifest$', headers: { 'cache-control': 'no-cache' }, continue: true },
  { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
  { src: '^/api(?:/.*)?$', dest: '/api' },
  { handle: 'filesystem' },
];

rmSync(out, { recursive: true, force: true });
const fn = resolve(out, 'functions/api.func');
mkdirSync(fn, { recursive: true });
await build({
  entryPoints: [resolve(root, 'server/vercel-function.ts')],
  outfile: resolve(fn, 'index.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  legalComments: 'none',
  // Some dependencies are CommonJS: give the ES module bundle a `require`.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'warning',
});
writeFileSync(resolve(fn, '.vc-config.json'), JSON.stringify({ runtime: NODE_RUNTIME, handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true }, null, 2));
// The automatic nightly backup (server/backups.ts): 09:17 UTC is 2:17 AM in Utah (3:17 in summer). Vercel
// runs crons only on the production deployment; on Hobby, once a day, some time within that hour.
const CRONS = [{ path: '/api/cron/backup', schedule: '17 9 * * *' }];
writeFileSync(resolve(out, 'config.json'), JSON.stringify({ version: 3, routes: ROUTES, crons: CRONS }, null, 2));
if (!functionOnly) {
  const dist = resolve(root, 'dist');
  if (!existsSync(resolve(dist, 'index.html'))) throw new Error('Run `npm run build` first: dist/ is missing.');
  cpSync(dist, resolve(out, 'static'), { recursive: true });
}
console.log(`Vercel build output written to ${out}`);
