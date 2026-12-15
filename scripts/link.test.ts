import { describe, expect, it } from 'vitest';
import { BANK } from '../shared/bank';
import { decodeLink } from '../shared/claude-link';
import { compile, fmt, total } from '../shared/compile';
import { blankFrom } from '../shared/templates';
import { APP_URL, checkLink } from './link-lib';

// `npm run link`: what Claude runs before giving Annie a link (docs/family-project-plan.md §7).

const four = BANK.slice(0, 4).map((e) => ({ exerciseId: e.id }));
const full4x2 = { kind: 'workout', workout: { template: '4x2', title: 'Full 4x2', sets: [four, four, four, four].map((moves) => ({ moves })) } };

describe('npm run link', () => {
  it('prints compile()’s total, then a link and a code that open the same workout', async () => {
    const r = await checkLink(full4x2);
    expect(r.ok).toBe(true);
    const tpl = blankFrom('4x2');
    tpl.sections.forEach((s) => { s.moves = four.map((m, i) => ({ id: `m${i}`, exerciseId: m.exerciseId })); });
    expect(r.lines.join('\n')).toContain(`Total from compile(): ${fmt(total(compile(tpl, new Map(BANK.map((e) => [e.id, e])))))}`);
    expect(r.link).toBe(`${APP_URL}/#/studio/from-claude/${r.code}`);
    const back = await decodeLink(r.link!);
    expect(back.ok && back.payload).toEqual(full4x2);
    // "A full 4x2 workout is about 1–2 KB": well within a link.
    expect(r.link!.length).toBeLessThan(2000);
  });

  it('names both moves of an "or" choice in the summary', async () => {
    const r = await checkLink({ kind: 'workout', workout: { template: 'friday', title: 'Or', sets: [{ moves: [{ exerciseId: 'bike', or: { exerciseId: 'run' } }] }] } });
    expect(r.ok).toBe(true);
    expect(r.lines.join('\n')).toContain('Bike or Run');
  });

  it('refuses a move that isn’t in the bank, unless Annie is to pick it in the app', async () => {
    const json = { kind: 'workout', workout: { title: 'X', sets: [{ moves: [{ name: 'Wall Ball Toss' }] }] } };
    const r = await checkLink(json);
    expect(r.ok).toBe(false);
    expect(r.link).toBeUndefined();
    expect(r.lines.join('\n')).toMatch(/Set 1, move 1: “Wall Ball Toss”/);
    expect((await checkLink(json, { allowMissing: true })).link).toBeTruthy();
  });

  it('checks against a backup: her own moves, classes and people', async () => {
    const mine = { ...BANK[0]!, id: 'ex_mine', name: 'Annie Special' };
    const backup = {
      exercises: [...BANK, mine],
      settings: { classes: [{ id: 'k6', name: '6 am class', time: '06:00', memberIds: [] }] },
      clients: [],
    };
    const r = await checkLink({ kind: 'workout', workout: { title: 'X', sets: [{ moves: [{ name: 'annie special' }] }] }, send: { classes: ['6 am class', '9 am'], date: '2026-12-31' } }, { backup, today: '2026-12-09', base: 'http://localhost:5173/' });
    expect(r.ok).toBe(true);
    const out = r.lines.join('\n');
    expect(out).toContain('Annie Special');
    expect(out).toContain('class 6 am class · 2026-12-31');
    expect(out).toContain('No class called “9 am”');
    expect(r.link).toMatch(/^http:\/\/localhost:5173\/#\/studio\/from-claude\/aw1\./);
  });

  it('says what doesn’t fit the format', async () => {
    const r = await checkLink({ kind: 'workout', workout: { title: 'X', sets: [{ moves: [{ exerciseId: 'goblet-squat', work: -5 }] }] } });
    expect(r.ok).toBe(false);
    expect(r.lines.join('\n')).toMatch(/workout\.sets\.0\.moves\.0\.work/);
  });

  it('an exercise: points out a move she already has', async () => {
    const r = await checkLink({ kind: 'exercise', exercise: { name: 'Goblet Squat' } });
    expect(r.ok).toBe(true);
    expect(r.lines.join('\n')).toMatch(/already has “Goblet Squat”/);
    expect(r.lines.join('\n')).toMatch(/needs a category/);
  });
});
