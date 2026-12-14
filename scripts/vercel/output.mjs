// npm run build:vercel (Vercel runs it; see vercel.json). After `npm run build`, writes the whole
// deployment in Vercel's Build Output format (v3), so what runs on Vercel is exactly what we tested:
//   .vercel/output/static/                 the built app (dist/)
//   .vercel/output/functions/api.func/     the API: server/vercel-function.ts bundled into one file
//   .vercel/output/config.json             routes: /api/* → the function; cache headers
// No network, no account: it only writes files. `--out <dir>` writes elsewhere (tests).

import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const out = resolve(args.includes('--out') ? args[args.indexOf('--out') + 1] : resolve(root, '.vercel/output'));
const functionOnly = args.includes('--function-only');

/** Node version for the function (Vercel: nodejs22.x / nodejs24.x / nodejs26.x). */
export const NODE_RUNTIME = 'nodejs24.x';

/**
 * Security headers on every answer, the app and /api alike (Dec 14 2026, security sweep).
 * The Content-Security-Policy lists the only places the app loads from: itself; Annie's form videos
 * (Vercel Blob: played from *.public.blob.vercel-storage.com, uploaded through vercel.com/api/blob);
 * and YouTube demo links (youtube-nocookie embeds). Inline style attributes are allowed (React's
 * style={…}); inline scripts aren't. No other site may show the app in a frame (clickjacking).
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob: https://*.public.blob.vercel-storage.com",
  "connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com",
  'frame-src https://www.youtube-nocookie.com',
  "font-src 'self' data:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
export const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  // The timer keeps the screen awake (screen-wake-lock), so that one stays allowed.
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
};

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
writeFileSync(resolve(out, 'config.json'), JSON.stringify({ version: 3, routes: ROUTES }, null, 2));
if (!functionOnly) {
  const dist = resolve(root, 'dist');
  if (!existsSync(resolve(dist, 'index.html'))) throw new Error('Run `npm run build` first: dist/ is missing.');
  cpSync(dist, resolve(out, 'static'), { recursive: true });
}
console.log(`Vercel build output written to ${out}`);
