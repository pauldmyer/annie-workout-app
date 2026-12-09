import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { OutputBundle, OutputChunk } from 'rollup';
import type { Plugin } from 'vite';

// Builds /sw.js (sw/sw.ts) with this version's shell list. Production builds only.
//
// The shell is what a client needs to open the app at all, downloaded once per version:
//  - the page, the entry script and everything it imports statically, and their CSS. Not the
//    Studio bundle and not the upload helper (loaded on demand), and not the pictures.
//  - the approved voice (byte-identical files from public/timer) and the name-clip list,
//    but not the 124 name clips: a workout caches its own when it opens (src/offline.ts).
//  - the install manifest and icons.
// The version is a hash of the list and of every public file in it, so a changed voice file or
// clip list (or any rebuilt script) makes a new service worker, and the old shell is replaced.

/** Files from public/ in the shell. */
export const PUBLIC_SHELL = [
  '/timer/phone-audio.js',
  '/timer/voice.js',
  '/timer/voice-track-time.js',
  '/timer/thats-halfway.wav',
  '/timer/names/manifest.json',
  '/manifest.webmanifest',
  '/favicon.v2.svg',
  '/icons/icon-192.v2.png',
  '/icons/icon-512.v2.png',
  '/icons/apple-touch-icon.v2.png',
  // Annie's logo in the headers and loading screens (light and dark), so they show offline too.
  '/brand/annie-logo-hrztl.svg',
  '/brand/annie-logo-hrztl-dark.svg',
];

/** The entry chunk, its static imports (recursively) and their CSS. */
export function shellFiles(bundle: OutputBundle): string[] {
  const entry = Object.values(bundle).find((c): c is OutputChunk => c.type === 'chunk' && c.isEntry);
  if (!entry) throw new Error('pwa: no entry chunk');
  const files = new Set<string>();
  const visit = (name: string) => {
    if (files.has(name)) return;
    files.add(name);
    const c = bundle[name];
    if (c?.type !== 'chunk') return;
    c.imports.forEach(visit);
    c.viteMetadata?.importedCss.forEach((css) => files.add(css));
  };
  visit(entry.fileName);
  return [...files].sort().map((f) => '/' + f);
}

export function pwa(): Plugin {
  let root = '';
  let publicDir = '';
  return {
    name: 'annie-pwa',
    apply: 'build',
    configResolved(c) { root = c.root; publicDir = c.publicDir; },
    async generateBundle(_options, bundle) {
      const shell = ['/', ...shellFiles(bundle), ...PUBLIC_SHELL];
      const hash = createHash('sha256').update(JSON.stringify(shell));
      for (const p of PUBLIC_SHELL) hash.update(readFileSync(resolve(publicDir, '.' + p)));
      const version = hash.digest('hex').slice(0, 12);
      const { build } = await import('esbuild');
      const out = await build({
        entryPoints: [resolve(root, 'sw/sw.ts')],
        bundle: true,
        write: false,
        format: 'iife',
        target: 'es2020',
        minify: true,
        legalComments: 'none',
        define: { __SHELL__: JSON.stringify(shell), __VERSION__: JSON.stringify(version) },
      });
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `// Annie's Workout App service worker · version ${version}\n${out.outputFiles[0]!.text}` });
    },
  };
}
