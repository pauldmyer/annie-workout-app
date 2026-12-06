// npm run icons: renders the Home Screen icons in public/icons/ from one design (below).
// A placeholder until Annie's logo arrives (HANDOFF.md → Mocked): the favicon's serif "A",
// sage on forest. When the logo arrives, change `glyph` (or draw the logo here) and run it again.
//
//  - icon-192.png, icon-512.png: rounded corners, for browsers that show the icon as is
//  - icon-maskable-512.png: full-bleed, the letter inside the central 80% (Android crops it)
//  - apple-touch-icon.png (180): full-bleed square; iOS rounds the corners itself

import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const FOREST = '#1f2b1d';
const SAGE = '#b3ccae';
const out = resolve(import.meta.dirname, '../public/icons');
mkdirSync(out, { recursive: true });

const svg = (size: number, { rounded, scale }: { rounded: boolean; scale: number }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${rounded ? 14 : 0}" fill="${FOREST}"/>
  <text x="32" y="${32 + 12 * scale}" text-anchor="middle" font-family="Georgia, serif" font-size="${34 * scale}" fill="${SAGE}">A</text>
</svg>`;

const icons = [
  { file: 'icon-192.png', size: 192, rounded: true, scale: 1 },
  { file: 'icon-512.png', size: 512, rounded: true, scale: 1 },
  { file: 'icon-maskable-512.png', size: 512, rounded: false, scale: 0.8 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, scale: 0.92 },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const i of icons) {
  await page.setViewportSize({ width: i.size, height: i.size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(i.size, i)}</body></html>`);
  await page.locator('svg').screenshot({ path: resolve(out, i.file), omitBackground: true });
  console.log('wrote public/icons/' + i.file);
}
await browser.close();
