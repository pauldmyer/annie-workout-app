import { describe, expect, it } from 'vitest';
import { ART } from '../../shared/art-registry';
import bank from '../../shared/bank-imported.json';
import { pdfOf } from './sign-pdf';
import { artSvg, signCues, signSvg, SLOT, textBlock, type Measure } from './sign-sheet';

/** Roughly the app's font: a little over half the size per letter. */
const measure: Measure = (t, font) => {
  const size = Number(font.match(/([\d.]+)px/)![1]);
  return { width: t.length * size * 0.56, left: 0, right: t.length * size * 0.56, ascent: size * 0.7, descent: 0 };
};
const moves = (bank as { exercises: { id: string; name: string; cue: string }[] }).exercises;
const by = (name: string) => moves.find((m) => m.name === name)!;
const scales = (svg: string) => [...svg.matchAll(/data-art="([\d.]+)"/g)].map((m) => Number(m[1]));
const or = (a: string, b: string) => ({ name: `${a} or ${b}`, cue: by(a).cue, or: { ...by(b), exerciseId: by(b).id } }) as never;

describe('station signs', () => {
  it('draws every move at about the same size', () => {
    for (const [id, art] of ART) expect(scales(artSvg([art]))[0], id).toBeGreaterThan(2.4);
  });

  it('draws the two pictures of an "or" move at one size, about as big as a single one', () => {
    for (const [a, b] of [['Bike', 'Run'], ['Battle Rope', 'Jump Rope'], ['Push-Up', 'Superman']] as const) {
      const [x, y] = scales(artSvg([ART.get(by(a).id)!, ART.get(by(b).id)!]));
      expect(x).toBe(y);
      expect(x, `${a} or ${b}`).toBeGreaterThan(2.3);
    }
  });

  it('names each half of an "or" cue once', () => {
    expect(signCues(or('Bike', 'Run'))).toEqual(['Bike: Sit tall; steady and hard the whole time.', 'Run: Drive the knees, arms swinging; steady and hard the whole time.']);
  });

  it('keeps every name and cue inside its room, big enough to read', () => {
    for (const m of moves) {
      const t = textBlock(m.name, signCues(m as never), measure);
      expect(t.cueSize, m.name).toBeGreaterThanOrEqual(16);
      const lowest = Math.max(...[...t.svg.matchAll(/ y="([\d.]+)"/g)].map((x) => Number(x[1])));
      expect(lowest, m.name).toBeLessThanOrEqual(SLOT.text.bottom);
    }
    expect(textBlock('Reverse Lunge 3 Pulse or Sitting Tri Taps', signCues(or('Reverse Lunge 3 Pulse', 'Sitting Tri Taps')), measure).cueSize).toBeGreaterThanOrEqual(14);
  });

  it('escapes what she types', () => {
    const svg = signSvg({ move: { name: 'A <b> & "c"', cue: '<img src=x>' } as never, arts: [], station: 1, stations: 2, logo: '<svg viewBox="0 0 1 1"></svg>', measure });
    expect(svg).not.toMatch(/<b>|<img/);
  });

  it('makes a PDF whose index points at each object', async () => {
    const jpeg = new Uint8Array([255, 216, 0, 200, 255, 217]);
    const text = Buffer.from(await pdfOf([{ jpeg, w: 1, h: 1 }, { jpeg, w: 1, h: 1 }]).arrayBuffer()).toString('latin1');
    expect(text).toContain('/Count 2');
    const at = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(at).toHaveLength(8);
    at.forEach((o, i) => expect(text.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(text.slice(Number(text.match(/startxref\n(\d+)/)![1])).startsWith('xref')).toBe(true);
  });
});
