// npm run icons: renders every app icon from ONE source, Annie's logo mark (public/brand/annie-mark.svg:
// the triangle of her official logo, its exact path, made by scripts/make-logos.py), sage on the logo's
// dark green (the "Annie" lettering, #1e3218). Just the triangle, no words (Luke, Dec 8 2026).
//
//  - public/icons/icon-192.v2.png, icon-512.v2.png: rounded corners, for browsers that show the icon as is
//  - public/icons/icon-maskable-512.v2.png: full-bleed, the mark inside the central safe circle (Android crops it)
//  - public/icons/apple-touch-icon.v2.png (180): full-bleed square; iOS rounds the corners itself
//  - public/favicon.v2.svg: the browser tab (vector, rounded)
//
// The ".v2" is in the file names so phones and browsers fetch the new icons instead of a cached old one
// (Dec 8 2026, the official logo). For another icon change, bump it here and in index.html,
// public/manifest.webmanifest, scripts/vite/pwa.ts and e2e/pwa.spec.ts.
//
// Change the mark or the background here, run `npm run icons`, and look at every size before committing.

import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The official logo's dark green (her website's RGB of the "Annie" lettering). */
const FOREST = '#1e3218';
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'public/icons');
mkdirSync(out, { recursive: true });

const mark = readFileSync(resolve(root, 'public/brand/annie-mark.svg'), 'utf8');
const d = /\sd="([^"]+)"/.exec(mark)![1]!;
const fill = /fill="(#[0-9a-f]{6})"/i.exec(mark)![1]!;
const [, , VW, VH] = /viewBox="([^"]+)"/.exec(mark)![1]!.split(/\s+/).map(Number) as [number, number, number, number];

/**
 * The mark centered on a 100×100 square, `w` = its width as a share of the icon. It sits a little
 * above the middle: a triangle's weight is at its base, so centering its box makes it look low.
 */
export function iconSvg(size: number | null, { w = 0.62, rx = 0 }: { w?: number; rx?: number } = {}) {
  const s = (w * 100) / VW;
  const x = (100 - w * 100) / 2;
  const y = (100 - VH * s) / 2 - 2.5;
  const dims = size ? ` width="${size}" height="${size}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg"${dims} viewBox="0 0 100 100"><rect width="100" height="100" rx="${rx}" fill="${FOREST}"/><path transform="translate(${+x.toFixed(3)} ${+y.toFixed(3)}) scale(${+s.toFixed(5)})" fill="${fill}" fill-rule="evenodd" d="${d}"/></svg>`;
}

const icons = [
  { file: 'icon-192.v2.png', size: 192, rx: 22, w: 0.62 },
  { file: 'icon-512.v2.png', size: 512, rx: 22, w: 0.62 },
  // Android's mask can be a circle of 80% of the icon: the mark's corners stay inside it.
  { file: 'icon-maskable-512.v2.png', size: 512, rx: 0, w: 0.56 },
  { file: 'apple-touch-icon.v2.png', size: 180, rx: 0, w: 0.62 },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const i of icons) {
  await page.setViewportSize({ width: i.size, height: i.size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${iconSvg(i.size, i)}</body></html>`);
  await page.locator('svg').screenshot({ path: resolve(out, i.file), omitBackground: true });
  console.log('wrote public/icons/' + i.file);
}
await browser.close();
writeFileSync(resolve(root, 'public/favicon.v2.svg'), iconSvg(null, { rx: 22, w: 0.66 }) + '\n');
console.log('wrote public/favicon.v2.svg');
