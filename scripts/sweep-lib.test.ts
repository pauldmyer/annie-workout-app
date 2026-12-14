import { describe, expect, test } from 'vitest';
import { BANK } from '../shared/bank';
import type { Exercise, Publication } from '../shared/types';
import { report, sweep, type RepoState } from './sweep-lib';

// Fictional data only, never Annie's real backup.
const squat = BANK.find((e) => e.id === 'goblet-squat')!;
const curl = BANK.find((e) => e.id === 'curl')!;
const repo: RepoState = {
  bank: [squat, curl],
  artVersion: (id) => ({ 'goblet-squat': 'v2', curl: 'v1' } as Record<string, string>)[id],
  artLabel: () => undefined,
  clips: new Set(['goblet-squat']),
};
const appMove: Exercise = { id: 'ex_ab12cd34', name: 'Skater Hops', aliases: [], groups: ['Legs'], focus: 'Legs', equipment: ['Bodyweight'], category: 'Cardio', cue: '', source: 'Added by Annie in the app', custom: true };
const classPub = (date: string, classIds?: string[]): Publication => ({ id: `p${date}`, status: 'live', date, audience: { type: 'class', ...(classIds ? { classIds } : {}) } } as unknown as Publication);

describe('sweep (everything missing or waiting)', () => {
  const findings = sweep({
    exercises: [
      { ...squat, artReview: { status: 'change', note: 'Knees further forward', at: '2026-12-12T10:00:00.000Z', v: 'v2' } },
      { ...curl, flag: "Claude's best guess, Annie to check", video: { url: 'https://example.com/a.mov', contentType: 'video/quicktime', sizeBytes: 850_000_000, uploadedAt: '2026-12-01T10:00:00.000Z' } } as Exercise,
      appMove,
      { ...appMove, id: 'ex_oneoff', name: 'Just Today', oneOff: true },
    ],
    publications: [classPub('2026-12-14'), classPub('2026-12-16', ['cls_a'])],
    clients: [{ id: 'c1', name: 'Pat Demo', email: 'pat@example.com', status: 'expired', inMainClass: true }],
    settings: { classSchedule: { days: [1, 3], time: null }, classes: [{ id: 'cls_a', name: '6:15 Crew', time: '06:15', memberIds: [] }, { id: 'cls_b', name: '7:30 Crew', time: '07:30', memberIds: [] }] },
  }, repo, { today: '2026-12-14', days: 7 });
  const text = report(findings).join('\n');
  const find = (start: string) => findings.find((f) => f.title.includes(start));

  test('a move made in the app that the repo lacks (not a one-off), with a missing cue called out', () => {
    expect(find('made in the app')?.items).toEqual(['Skater Hops [ex_ab12cd34] · no cue yet (ask how Annie teaches it)']);
    expect(text).not.toContain('Just Today');
  });
  test('a move with no spoken name; pictures marked "Needs a change" with her note; waiting ones', () => {
    expect(find("can't name")?.items).toEqual(['Curl [curl]']);
    expect(find('Needs a change')?.items).toEqual(['Goblet Squat [goblet-squat]: "Knees further forward"']);
    expect(find('waiting for Annie')?.items).toEqual(['Curl']);
  });
  test('notes to check, a .mov video, storage past the warning, empty class days per class, expired invites', () => {
    expect(find('note to check')?.items).toEqual(["Claude's best guess, Annie to check: Curl"]);
    expect(find('iPhone format')?.items).toEqual(['Curl']);
    expect(find('Video storage')).toMatchObject({ level: 'fix', title: expect.stringContaining('850 MB of 1000 MB (85%)') });
    expect(find('class day')?.items).toEqual(['Wednesday 2026-12-16: 7:30 Crew']);
    expect(find('ran out')?.items).toEqual(['Pat Demo']);
  });
  test('things to fix come before things to know', () => {
    const first = report(findings).filter((l) => /^[!·]/.test(l)).map((l) => l[0]);
    expect(first.join('')).toMatch(/^!+·+$/);
  });
  test('nothing to report says so', () => {
    expect(report([])).toEqual(['Nothing missing or waiting. Everything has its picture and its spoken name.']);
  });
});
