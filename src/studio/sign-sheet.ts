import { keyPose } from '../../shared/art-pose';
import { shapesFor, shapesToSvg, type Shape } from '../../shared/art-shapes';
import { FLOOR_Y, GRID, PAINT, STROKE, type Paint } from '../../shared/art-style';
import type { ArtData, Snapshot } from '../../shared/types';

// One station sign, drawn as a single picture (SVG). The screen, a laptop's printer and the PDF an
// iPhone prints all use this same drawing, so they can't differ (Luke, Dec 31 2026).
// Every sign has the same slots at the same heights: logo, number, picture, name, cue, "Next".
// People are drawn at one size: a picture is cropped to what's in it, then scaled to its slot,
// never past MAX_SCALE. The two pictures of an "or" move always share one scale.

type Move = Snapshot['sections'][number]['moves'][number];
type Box = { x: number; y: number; w: number; h: number };
export type Measure = (text: string, font: string) => { width: number; left: number; right: number; ascent: number; descent: number };

/** The drawing, in points (72 to the inch): 7.5 × 9.6 in, which fits inside a Letter or A4 page. */
export const SHEET = { w: 540, h: 691 } as const;
/** Where the drawing sits on a Letter page (the PDF, and the padding in styles.css's print rules). */
export const PAPER = { w: 612, h: 792, left: 36, top: 50 } as const;

const SERIF = "'Iowan Old Style','Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif";
const SANS = "-apple-system,BlinkMacSystemFont,'SF Pro Text',system-ui,'Segoe UI',Roboto,sans-serif";
const INK = '#1f2b1d';
const SOFT = '#3b4a37';
/** On white paper, in color or in black and white: equipment is a clear gray, so a bike or a strap shows. */
const ON_PAPER: Record<Paint, string> = { near: INK, far: '#a3bd96', iron: SOFT, floor: '#cfd6cb', prop: '#aebaa8', mat: '#cfd9ca', halo: '#ffffff' };

export const SLOT = {
  logo: { y: 0, h: 34 },
  number: { y: 50, h: 136 },
  art: { x: 6, y: 206, w: 528, h: 288 },
  text: { bottom: 648, h: 136 },
  next: 684, // baseline
} as const;
/** The most a picture is enlarged. A standing person fills the slot at about 2.7. */
export const MAX_SCALE = 3.4;
const OR_W = 58; // room for the word between two pictures
const CAPTION = 24; // room above a picture for its own few words ("3 pulses")
/** A cue printed smaller than this can't be read from the station: the picture gives up some room instead. */
const READABLE = 21;

const n = (v: number) => Math.round(v * 100) / 100;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fontOf = (size: number, weight: number, family: string) => `${weight} ${size}px ${family}`;

/** The box around everything drawn in a picture except its floor line. */
export function shapesBox(shapes: Shape[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x: number, y: number, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  const placed = (t?: string) => {
    const m = t?.match(/translate\((\S+) (\S+)\) rotate\((\S+)\)/);
    if (!m) return grow;
    const [tx, ty, a] = [Number(m[1]), Number(m[2]), (Number(m[3]) * Math.PI) / 180];
    return (x: number, y: number, r = 0) => grow(tx + x * Math.cos(a) - y * Math.sin(a), ty + x * Math.sin(a) + y * Math.cos(a), r);
  };
  for (const s of shapes) {
    if (s.paint === 'floor' || s.paint === 'halo') continue;
    switch (s.k) {
      case 'line': case 'poly': for (const p of s.pts) grow(p[0], p[1], s.w / 2); break;
      case 'circle': grow(s.c[0], s.c[1], s.r); break;
      case 'rect': { const g = placed(s.t); for (const x of [s.x, s.x + s.w]) for (const y of [s.y, s.y + s.h]) g(x, y); break; }
      case 'arc': {
        // "Mx yQ…" or "Mx yC…": points along the curve.
        const v = (s.d.match(/-?[\d.]+/g) ?? []).map(Number);
        const g = placed(s.t);
        for (let i = 0; i <= 12; i++) {
          const t = i / 12, u = 1 - t;
          const k = v.length === 6 ? [u * u, 2 * u * t, t * t] : [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
          g(k.reduce((a, c, j) => a + c * v[j * 2]!, 0), k.reduce((a, c, j) => a + c * v[j * 2 + 1]!, 0), s.w / 2);
        }
        break;
      }
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: Math.max(y1, FLOOR_Y + STROKE.floor) - y0 };
}

const inks = (svg: string) => (Object.keys(PAINT) as Paint[]).reduce((s, p) => s.replaceAll(PAINT[p], ON_PAPER[p]), svg);

interface Placed { shapes: Shape[]; box: Box; caption?: string }
function cropped(art: ArtData): Placed {
  const shapes = shapesFor(art, keyPose(art, art.still), false, false); // its caption is placed by `draw`
  const box = shapesBox(shapes);
  // The floor reaches just past the figure, instead of across the whole drawing grid.
  const x0 = Math.max(0, box.x - 7), x1 = Math.min(GRID.w, box.x + box.w + 7);
  const y = FLOOR_Y + STROKE.floor / 2;
  return {
    shapes: shapes.map((s) => (s.paint === 'floor' && s.k === 'line' ? { ...s, pts: [[x0 + 1.2, y], [x1 - 1.2, y]] } : s)),
    box: { ...box, x: x0, w: x1 - x0 },
    caption: art.caption,
  };
}
const draw = (p: Placed, x: number, y: number, k: number) => `<g data-art="${n(k)}" transform="translate(${n(x - p.box.x * k)} ${n(y - p.box.y * k)}) scale(${n(k * 1000) / 1000})">${inks(shapesToSvg(p.shapes))}</g>`
  + (p.caption ? `<text x="${n(x + (p.box.w * k) / 2)}" y="${n(y - 11)}" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="600" fill="${SOFT}">${esc(p.caption)}</text>` : '');
const orWord = (x: number, y: number) => `<text x="${n(x)}" y="${n(y)}" text-anchor="middle" font-family="${SERIF}" font-size="30" fill="${INK}">or</text>`;

/** The picture slot: one picture, or an "or" move's two side by side or stacked, whichever is bigger. */
export function artSvg(arts: ArtData[], slotH: number = SLOT.art.h): string {
  const S = SLOT.art, cx = S.x + S.w / 2, cy = S.y + slotH / 2;
  const [a, b] = arts.map(cropped);
  if (!a) return '';
  const cap = (p: Placed) => (p.caption ? CAPTION : 0);
  if (!b) {
    const k = Math.min(MAX_SCALE, S.w / a.box.w, (slotH - cap(a)) / a.box.h);
    return draw(a, cx - (a.box.w * k) / 2, cy - (a.box.h * k - cap(a)) / 2, k);
  }
  const caps = Math.max(cap(a), cap(b));
  const side = Math.min(MAX_SCALE, (S.w - OR_W) / (a.box.w + b.box.w), (slotH - caps) / Math.max(a.box.h, b.box.h));
  const gap = 34;
  const stack = Math.min(MAX_SCALE, S.w / Math.max(a.box.w, b.box.w), (slotH - gap - cap(a) - cap(b)) / (a.box.h + b.box.h));
  if (side >= stack * 0.9) {
    // Side by side, standing on the same floor.
    const w = (a.box.w + b.box.w) * side + OR_W, h = Math.max(a.box.h, b.box.h) * side;
    const x = cx - w / 2, floor = cy + (h + caps) / 2;
    return draw(a, x, floor - a.box.h * side, side) + orWord(x + a.box.w * side + OR_W / 2, floor - Math.min(a.box.h, b.box.h) * side * 0.5 + 8) + draw(b, x + a.box.w * side + OR_W, floor - b.box.h * side, side);
  }
  const top = cy - ((a.box.h + b.box.h) * stack + gap + cap(a) + cap(b)) / 2 + cap(a), mid = top + a.box.h * stack;
  return draw(a, cx - (a.box.w * stack) / 2, top, stack) + orWord(cx, mid + gap / 2 + 9) + draw(b, cx - (b.box.w * stack) / 2, mid + gap + cap(b), stack);
}

/** Lines of words that fit `width`, balanced so the last line isn't one stray word. */
export function wrap(text: string, width: number, measure: (t: string) => number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const at = (w: number) => {
    const out: string[] = [];
    for (const word of words) {
      const last = out[out.length - 1];
      if (last !== undefined && measure(`${last} ${word}`) <= w) out[out.length - 1] = `${last} ${word}`; else out.push(word);
    }
    return out;
  };
  let best = at(width);
  for (let w = width * 0.95; w > width * 0.5; w -= width * 0.05) {
    const next = at(w);
    if (next.length > best.length || next.some((l) => measure(l) > w)) break;
    best = next;
  }
  return best;
}

/** Annie's cue, without the move's name if she started with it ("Run: drive the knees…"). */
const bare = (name: string, cue: string) => (cue.toLowerCase().startsWith(`${name.toLowerCase()}:`) ? cue.slice(name.length + 1).trim() : cue.trim());
const cap1 = (t: string) => t[0]!.toUpperCase() + t.slice(1);
/** The sign's cue lines: one, or one for each half of an "or" move, each starting with its name. */
export function signCues(m: Pick<Move, 'name' | 'cue' | 'or'>): string[] {
  if (!m.or) { const words = bare(m.name, m.cue ?? ''); return words ? [cap1(words)] : []; }
  const tail = ` or ${m.or.name}`;
  const first = m.name.endsWith(tail) ? m.name.slice(0, -tail.length) : m.name;
  return ([[first, m.cue], [m.or.name, m.or.cue]] as const).flatMap(([name, cue]) => {
    const words = bare(name, cue ?? '');
    return words ? [`${name}: ${cap1(words)}`] : [];
  });
}

const textLine = (t: string, y: number, size: number, weight: number, fill: string) => `<text x="${SHEET.w / 2}" y="${n(y)}" text-anchor="middle" font-family="${SANS}" font-size="${n(size)}" font-weight="${weight}" fill="${fill}">${esc(t)}</text>`;

/** The name and the cue, as big as fits. A long cue gets more height (`extra`), taken from the picture. */
export function textBlock(name: string, cues: string[], measure: Measure): { svg: string; extra: number; cueSize: number } {
  const wide = (size: number, weight: number) => (t: string) => measure(t, fontOf(size, weight, SANS)).width;
  // One line if the name fits at a good size, else two.
  let size = 48;
  while (size > 38 && wide(size, 700)(name) > SHEET.w) size--;
  let lines = [name];
  if (wide(size, 700)(name) > SHEET.w) {
    size = 40;
    const fits = () => { lines = wrap(name, SHEET.w, wide(size, 700)); return lines.length <= 2 && lines.every((l) => wide(size, 700)(l) <= SHEET.w); };
    while (!fits() && size > 20) size--;
  }
  const nameH = lines.length * size * 1.08 + 8;
  const fit = (room: number) => {
    for (let cue = 25; ; cue -= 0.5) {
      const rows = cues.map((c) => wrap(c, SHEET.w - 10, wide(cue, 400)));
      if (cue <= 9 || rows.reduce((h, r) => h + r.length * cue * 1.25, 0) + Math.max(0, rows.length - 1) * cue * 0.3 <= room) return { cue, rows };
    }
  };
  let extra = 0, { cue, rows } = fit(SLOT.text.h - nameH);
  while (cue < READABLE && extra < 90) { extra += 15; ({ cue, rows } = fit(SLOT.text.h + extra - nameH)); }
  const top = SLOT.text.bottom - SLOT.text.h - extra;
  const out = lines.map((l, i) => textLine(l, top + size * (0.86 + i * 1.08), size, 700, INK));
  let y = top + nameH;
  for (const r of rows) { for (const l of r) { out.push(textLine(l, y + cue * 0.95, cue, 400, SOFT)); y += cue * 1.25; } y += cue * 0.3; }
  return { svg: out.join(''), extra, cueSize: cue };
}

/** The station number, centered on its ink (a "1" and a "10" have uneven room around them) and always the same height. */
function numberSvg(num: number, measure: Measure): string {
  const S = SLOT.number, t = String(num);
  const all = measure('0123456789', fontOf(200, 400, SERIF)), m = measure(t, fontOf(200, 400, SERIF));
  const size = (200 * S.h) / (all.ascent + all.descent);
  const k = size / 200;
  return `<text x="${n(SHEET.w / 2 + ((m.left - m.right) / 2) * k)}" y="${n(S.y + all.ascent * k)}" font-family="${SERIF}" font-size="${n(size)}" fill="${INK}">${t}</text>`;
}

/** The whole sign. `logo`: Annie's official logo, as SVG text. */
export function signSvg({ move, arts, station, stations, logo, measure }: { move: Move; arts: ArtData[]; station: number; stations: number; logo: string; measure: Measure }): string {
  const L = SLOT.logo;
  const text = textBlock(move.name, signCues(move), measure);
  const placedLogo = logo.replace(/<svg /, `<svg x="0" y="${L.y}" width="${SHEET.w}" height="${L.h}" `);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET.w} ${SHEET.h}" width="${SHEET.w}" height="${SHEET.h}">${placedLogo}${numberSvg(station, measure)}${artSvg(arts, SLOT.art.h - text.extra)}${text.svg}${textLine(`Next: station ${station >= stations ? 1 : station + 1} →`, SLOT.next, 21, 700, SOFT)}</svg>`;
}
