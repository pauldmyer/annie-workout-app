// npm run art:review -- [exercise ids…] [--category <Category>] [--all] [--no-png]
//
// Draws picture review sheets into art-review/ (git-ignored):
//  - one row per exercise: name, Annie's cue, equipment, view, every keyframe side by side,
//    a "motion" panel (the in-between frames overlaid), a live animated preview (HTML only),
//    and the automated check results
//  - <name>.html (animated) and <name>.png (a still of the sheet, for a quick look)
// --all writes one sheet per category (Annie's "By Category" order).
// --size <px> draws keyframes bigger (default 150), to inspect details.
// --sizes app adds each picture at the sizes the app really uses (40 px list thumbnail, See the
//   moves, move sheet, timer on the light and dark fields, TV). Use it for every batch review.
// With no arguments: every exercise that has a picture, on one sheet.
//
// Look at every sheet before showing it to anyone (docs/art-style.md → "Reviewing").

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkArt } from '../../shared/art-check';
import { keyPose, loopSeconds, poseAt } from '../../shared/art-pose';
import { ART, artVersion } from '../../shared/art-registry';
import { motionBox, shapesFor, shapesToSvg } from '../../shared/art-shapes';
import { APP_SIZES, GRID, PAINT_DARK, PAINT_LIGHT, REST_FIELD, SMALL_PX } from '../../shared/art-style';
import { BANK, CATEGORIES } from '../../shared/bank';
import type { ArtData, Exercise } from '../../shared/types';

const OUT = fileURLToPath(new URL('../../art-review/', import.meta.url));
const FRAMES = 24; // per loop, for the animated preview
const PART = 3; // exercises per PNG part, for close review
const ONION = 7; // frames overlaid in the motion panel

const args = process.argv.slice(2).filter((a) => a !== '--');
const flag = (name: string) => args.includes(name);
const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const ids = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--category' && args[i - 1] !== '--size' && args[i - 1] !== '--sizes');
const SIZE = Number(opt('--size') ?? 150);
const APP = opt('--sizes') === 'app';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const svg = (inner: string, size: number, cls = '') => `<svg class="${cls}" viewBox="0 0 ${GRID.w} ${GRID.h}" width="${size}" height="${Math.round((size * GRID.h) / GRID.w)}">${inner}</svg>`;
const vars = (p: Record<string, string>) => Object.entries(p).map(([k, v]) => `--art-${k}:${v}`).join(';');
const FIELDS = { light: { bg: PAINT_LIGHT.halo, vars: vars(PAINT_LIGHT) }, rest: { bg: REST_FIELD, vars: vars({ ...PAINT_LIGHT, halo: REST_FIELD }) }, dark: { bg: PAINT_DARK.halo, vars: vars(PAINT_DARK) } };

/** The picture as the app shows it: each real size on its real background (still keyframe and moving). */
function appSizes(art: ArtData): string {
  const pose = keyPose(art, art.still);
  const motion = motionBox(art, Array.from({ length: 24 }, (_, i) => poseAt(art, i / 24)));
  const own = motionBox(art, [pose], pose);
  return `<div class="sizes">${APP_SIZES.map((z) => {
    const f = FIELDS[z.field];
    const h = z.crop ? z.size : Math.round((z.size * GRID.h) / GRID.w);
    // Lists show the still cropped to itself; See the moves moves, so it crops to the whole motion.
    const box = z.crop === 'still' ? own : z.crop === 'motion' ? motion : undefined;
    return `<figure style="background:${f.bg};${f.vars}"><svg viewBox="${box ? box.join(' ') : `0 0 ${GRID.w} ${GRID.h}`}" width="${z.size}" height="${h}">${shapesToSvg(shapesFor(art, pose, z.size < SMALL_PX, !z.crop && z.size >= SMALL_PX))}</svg><figcaption style="color:${z.field === 'dark' ? '#b3ccae' : '#5b6857'}">${z.label}</figcaption></figure>`;
  }).join('')}</div>`;
}

function row(e: Exercise, art: ArtData | undefined): string {
  const head = `<div class="meta"><h2>${esc(e.name)}</h2>
    <p class="muted">${esc(e.category ?? '')} · ${esc(e.primaryMuscle ?? e.groups.join(', '))}${e.secondaryMuscles?.length ? ' (+ ' + esc(e.secondaryMuscles.join(', ')) + ')' : ''}</p>
    <p><b>Annie's cue:</b> ${esc(e.cue || '— (none yet)')}</p>
    <p><b>Equipment:</b> ${esc(e.equipment.join(e.equipmentEither ? ' / ' : ' + '))}</p>`;
  if (!art) return `<section class="row missing">${head}<p class="warn">No picture yet.</p></div></section>`;
  const problems = checkArt(art, BANK);
  const keys = art.keys.map((k, i) => `<figure>${svg(shapesToSvg(shapesFor(art, keyPose(art, i))), SIZE, i === art.still ? 'still' : '')}<figcaption>${i + 1}. ${esc(k.label)}${i === art.still ? ' · still' : ''}${k.pass ? ' · pass' : ''}</figcaption></figure>`).join('');
  const onion = Array.from({ length: ONION }, (_, i) => `<g opacity="${(0.18 + (0.82 * i) / (ONION - 1)).toFixed(2)}">${shapesToSvg(shapesFor(art, poseAt(art, (i / (ONION - 1)) * 0.5)))}</g>`).join('');
  const frames = Array.from({ length: FRAMES }, (_, i) => shapesToSvg(shapesFor(art, poseAt(art, i / FRAMES))));
  return `<section class="row">${head}
    <p><b>View:</b> ${art.view}, ${art.sides === 'both' ? 'both sides' : art.sides === 'one' ? 'one side (working side nearest)' : 'one side of an alternating move'} · ${loopSeconds(art)} s a rep${art.caption ? ` · caption "${esc(art.caption)}"` : ''}</p>
    <p class="small muted">${esc(art.note)}</p>
    ${art.reviewNotes ? `<p class="small"><b>Notes for Annie:</b> ${esc(art.reviewNotes)}</p>` : ''}
    ${art.references?.length ? `<p class="small muted">Form checked against: ${esc(art.references.join('; '))}</p>` : ''}
    <p class="${problems.length ? 'warn' : 'ok'}">${problems.length ? `${problems.length} check${problems.length > 1 ? 's' : ''} failing:<br>` + problems.map(esc).join('<br>') : '✓ All checks pass'} <span class="muted small">· v ${artVersion(art)}</span></p></div>
    <div class="keys">${keys}</div>
    <figure class="motion">${svg(onion, SIZE)}<figcaption>Motion (half a loop)</figcaption></figure>
    <figure class="live">${svg(frames[0]!, SIZE, 'anim')}<figcaption>Live · ${loopSeconds(art)} s</figcaption><script type="application/json">${JSON.stringify({ t: loopSeconds(art), f: frames })}</script></figure>
    ${APP ? appSizes(art) : ''}
  </section>`;
}

function sheet(title: string, list: Exercise[]): string {
  const vars = Object.entries(PAINT_LIGHT).map(([k, v]) => `--art-${k}:${v}`).join(';');
  const drawn = list.filter((e) => ART.has(e.id)).length;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
  :root{${vars}} body{font:14px/1.4 -apple-system,system-ui,sans-serif;color:#1b2219;background:#f5f8f3;margin:24px}
  h1{font-family:'Iowan Old Style',Georgia,serif;font-weight:400;margin:0 0 4px} h2{font-family:'Iowan Old Style',Georgia,serif;font-weight:400;font-size:20px;margin:0 0 4px}
  .row{width:max-content;display:grid;grid-template-columns:300px max-content max-content max-content;gap:12px;align-items:start;background:#fff;border:1px solid #dde7d8;border-radius:14px;padding:14px;margin:12px 0}
  .row.missing{grid-template-columns:1fr} .meta p{margin:2px 0} .keys{display:flex;gap:8px}
  figure{margin:0;text-align:center;background:#f1f6ee;border-radius:10px;padding:4px} figcaption{font-size:11px;color:#5b6857}
  svg.still{outline:2px solid #a3bd96;border-radius:8px} .sizes{grid-column:2/-1;display:flex;gap:10px;align-items:end} .sizes figure{padding:8px;border-radius:10px} .sizes figure svg{display:block;margin:0 auto} .muted{color:#5b6857} .small{font-size:12px} .warn{color:#9a5b12} .ok{color:#44603b}
  </style></head><body><h1>${esc(title)}</h1><p class="muted">${drawn} of ${list.length} drawn · generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · keyframe with a green outline = the still (reduced motion)</p>
  ${list.map((e) => row(e, ART.get(e.id))).join('')}
  <script>for(const fig of document.querySelectorAll('figure.live')){const d=JSON.parse(fig.querySelector('script').textContent);const s=fig.querySelector('svg');let i=0;setInterval(()=>{i=(i+1)%d.f.length;s.innerHTML=d.f[i];},d.t*1000/d.f.length);}</script>
  </body></html>`;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  // Timer block items (Run, Farmer Carry) have pictures but aren't exercises: show them as their own rows.
  const blocks: Exercise[] = [...ART.values()].filter((a) => a.exerciseId.startsWith('block-')).map((a) => ({
    id: a.exerciseId, name: a.label, aliases: [], groups: [], focus: '', cue: `(timer item: shows for "${(a.blockItems ?? []).join('", "')}")`,
    equipment: a.gear.length ? ['Dumbbells'] : ['Bodyweight'], source: 'Timer block item',
  }));
  const bank = [...BANK.filter((e) => !e.oneOff), ...blocks];
  const jobs: { name: string; title: string; list: Exercise[] }[] = [];
  const cat = opt('--category');
  if (flag('--all')) {
    for (const c of CATEGORIES) jobs.push({ name: slug(c), title: `Pictures · ${c}`, list: bank.filter((e) => e.category === c) });
    if (blocks.length) jobs.push({ name: 'timer-items', title: 'Pictures · Timer items', list: blocks });
  } else if (cat) {
    const c = CATEGORIES.find((x) => x.toLowerCase() === cat.toLowerCase());
    if (!c) throw new Error(`Unknown category "${cat}". One of: ${CATEGORIES.join(', ')}`);
    jobs.push({ name: slug(c), title: `Pictures · ${c}`, list: bank.filter((e) => e.category === c) });
  } else if (ids.length) {
    const list = ids.map((id) => bank.find((e) => e.id === id) ?? (() => { throw new Error(`No exercise "${id}" in the bank`); })());
    jobs.push({ name: ids.length === 1 ? ids[0]! : 'selection', title: list.length > 3 ? `Pictures · ${list.length} exercises` : `Pictures · ${list.map((e) => e.name).join(', ')}`, list });
  } else {
    jobs.push({ name: 'all-drawn', title: 'Pictures · every drawn exercise', list: bank.filter((e) => ART.has(e.id)) });
  }
  mkdirSync(OUT, { recursive: true });
  const written: string[] = [];
  for (const j of jobs) {
    const file = `${OUT}${j.name}.html`;
    writeFileSync(file, sheet(j.title, j.list));
    written.push(file);
  }
  if (!flag('--no-png')) {
    const { chromium } = await import('@playwright/test');
    // Playwright's own browser, or (when it isn't installed, as in a Claude cloud workspace) the installed
    // Chrome, the same fallback as playwright.cloud.config.ts.
    const chrome = '/usr/bin/google-chrome';
    const own = existsSync(chromium.executablePath());
    const browser = await chromium.launch(!own && existsSync(chrome) ? { executablePath: chrome, args: ['--no-sandbox'] } : {});
    const page = await browser.newPage({ viewport: { width: 1720, height: 800 }, deviceScaleFactor: 2 });
    for (const f of [...written]) {
      await page.goto('file://' + f);
      await page.screenshot({ path: f.replace(/\.html$/, '.png'), fullPage: true });
      written.push(f.replace(/\.html$/, '.png'));
      // Long sheets also come in parts (a few exercises each), so every picture can be looked at closely.
      const rows = await page.locator('section.row').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.top + scrollY, r.height]; }));
      for (let p = 0; p * PART < rows.length && rows.length > PART; p++) {
        const chunk = rows.slice(p * PART, (p + 1) * PART);
        const y = chunk[0]![0]!, h = chunk[chunk.length - 1]![0]! + chunk[chunk.length - 1]![1]! - y;
        const part = f.replace(/\.html$/, `-part${p + 1}.png`);
        await page.screenshot({ path: part, clip: { x: 0, y, width: 1720, height: h }, fullPage: true });
        written.push(part);
      }
    }
    await browser.close();
  }
  let failing = 0;
  for (const j of jobs) for (const e of j.list) { const a = ART.get(e.id); if (a && checkArt(a, BANK).length) failing++; }
  console.log(written.map((f) => '  ' + f).join('\n'));
  console.log(failing ? `\n${failing} picture(s) fail a check: see the sheet.` : '\nAll pictures on these sheets pass the checks.');
}

void main();
