import { describe, expect, it } from 'vitest';
import { BANK } from './bank';
import { buildDraft, decodeLink, encodeLink, exerciseDraft, extractCode, findMove, LINK_ROUTE, linkUrl, MAX_CODE_LENGTH, missingMoves, MISSING_MOVE, resolveSend, type LinkPayload } from './claude-link';
import { compile, total } from './compile';
import { Workout } from './schema';
import { blankFrom } from './templates';
import type { ClassGroup, Client } from './types';

// "Open in app" links (docs/family-project-plan.md §7): reading and checking them. A link only ever
// fills in a new draft or the new-move form; these tests pin what gets through and what doesn't.

const byId = new Map(BANK.map((e) => [e.id, e]));
const legs: LinkPayload = {
  kind: 'workout',
  workout: { template: '4x2', title: 'Legs & Glutes', sets: [{ moves: [{ exerciseId: 'goblet-squat' }, { name: 'reverse lunge' }, { name: 'Wall Ball Toss' }] }] },
  send: { date: '2026-12-11', classes: ['6 am class'] },
};
const wallSit: LinkPayload = { kind: 'exercise', exercise: { name: 'Wall Sit', category: 'Squat', groups: ['Legs'], equipment: ['Wall'], cue: 'Back flat on the wall, knees over ankles.' } };

/** Made by version 1 on Dec 9 2026. These must open for as long as the app exists: never change them. */
const OLD_V1_WORKOUT = 'aw1.TY4xC8IwFIT_SrjBKQVbpENHFxEcBQfpENtHKaaN5r3WQsh_l7QgLsd3HNxdwLMfW1T4OP90k0D_qAoQGl7WCKHCYSmgIb3Y5C7Usdqpk52EGBpMwqjuAYObaSNayDc90zm1d-5hSTJ-T0YQdcBohtTjaSbPpOw0dvQf3Iy16pjk6pgR61jHNJO-BrTbp2JflFleZHkOjcYa5nUbpTKDWj3qGL8.1dn3sj6';
const OLD_V1_EXERCISE = 'aw1.RYw5DsIwFAWv8vVqiwO4pKZLQYEovswjWHbs4IVFUe6OXNGNRprZEHy6wYIfFucrYf5oN8wl97XCXnDiXHE14LP7dWFqQ541xiGdNs65fGExPbs2GLhOWBzVBblHbZKTtAflrTEaCYmskl8soilE1gMMki4jGU-ZfMO-_wA.1s8vqoq';

/** A code whose content is whatever we like, with a correct checksum: what someone editing a link by hand could make. */
async function forge(json: unknown): Promise<string> {
  const good = await encodeLink(wallSit);
  const stream = new Blob([new TextEncoder().encode(JSON.stringify(json))]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const body = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Recompute the checksum the same way the app does (FNV-1a), so only the content is wrong.
  let h = 0x811c9dc5;
  for (let i = 0; i < body.length; i++) { h ^= body.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  expect(good.startsWith('aw1.')).toBe(true);
  return `aw1.${body}.${(h >>> 0).toString(36)}`;
}

describe('links: reading', () => {
  it('round-trips a workout and an exercise', async () => {
    for (const p of [legs, wallSit]) {
      const r = await decodeLink(await encodeLink(p));
      expect(r.ok && r.payload).toEqual(p);
    }
  });

  it('opens links made by version 1 (old links keep working)', async () => {
    const w = await decodeLink(OLD_V1_WORKOUT);
    expect(w.ok && w.version).toBe(1);
    expect(w.ok && w.payload).toEqual(legs);
    const e = await decodeLink(OLD_V1_EXERCISE);
    expect(e.ok && e.payload).toEqual(wallSit);
  });

  it('takes the code from a whole link, a hash, or a chat that wrapped it over lines', async () => {
    const code = await encodeLink(wallSit);
    expect(extractCode(linkUrl('https://app.example.com/', code))).toBe(code);
    expect(linkUrl('https://app.example.com/', code)).toBe(`https://app.example.com/#${LINK_ROUTE}${code}`);
    expect(extractCode(`#/studio/from-claude/${code}`)).toBe(code);
    expect(extractCode(`  ${code.slice(0, 30)}\n${code.slice(30)}  `)).toBe(code);
    expect((await decodeLink(`Here it is:\n${linkUrl('https://x.y', code)}`)).ok).toBe(true);
    expect(extractCode(`Open this: <${linkUrl('https://x.y', code)}>.`)).toBe(code);
    expect(extractCode(`“${code}”.`)).toBe(code);
  });

  it('a newer link asks for an app update instead of guessing', async () => {
    const r = await decodeLink('aw2.abc.def');
    expect(r).toMatchObject({ ok: false, reason: 'newer' });
    expect(!r.ok && r.message).toMatch(/newer version of the app/);
  });

  it('refuses bad codes: empty, not ours, junk, too long', async () => {
    expect(await decodeLink('   ')).toMatchObject({ ok: false, reason: 'empty' });
    for (const bad of ['hello', 'https://example.com', 'aw0.abc.def', 'aw.x.y', `aw1.${'A'.repeat(MAX_CODE_LENGTH)}.x`]) {
      expect(await decodeLink(bad), bad).toMatchObject({ ok: false, reason: 'bad' });
    }
    // Right checksum, but not compressed JSON.
    const body = 'bm90LWRlZmxhdGU';
    let h = 0x811c9dc5;
    for (let i = 0; i < body.length; i++) { h ^= body.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    expect(await decodeLink(`aw1.${body}.${(h >>> 0).toString(36)}`)).toMatchObject({ ok: false, reason: 'bad' });
  });

  it('notices a code cut short or changed in copying (checksum)', async () => {
    const code = await encodeLink(legs);
    const [v, body, sum] = code.split('.') as [string, string, string];
    expect(await decodeLink(code.slice(0, -3))).toMatchObject({ ok: false, reason: 'incomplete' });
    expect(await decodeLink(`${v}.${body.slice(0, -4)}.${sum}`)).toMatchObject({ ok: false, reason: 'incomplete' });
    const flipped = body.slice(0, 10) + (body[10] === 'A' ? 'B' : 'A') + body.slice(11);
    expect(await decodeLink(`${v}.${flipped}.${sum}`)).toMatchObject({ ok: false, reason: 'incomplete' });
    expect(await decodeLink(`${v}.${body}`)).toMatchObject({ ok: false, reason: 'incomplete' });
  });

  it('tampered content is refused by the schemas, even with a correct checksum', async () => {
    const tampered: unknown[] = [
      // Fields only the app sets: a link can't mark a draft sent, pick its id, or attach a video.
      { kind: 'workout', workout: { title: 'X', sets: [{ moves: [] }], publishedVersion: 3 } },
      { kind: 'workout', workout: { title: 'X', id: 'w_existing', sets: [{ moves: [] }] } },
      { kind: 'exercise', exercise: { name: 'X', id: 'goblet-squat' } },
      { kind: 'exercise', exercise: { name: 'X', video: { url: 'https://evil.example/x.mp4', contentType: 'video/mp4', sizeBytes: 1, uploadedAt: '2026-12-09T00:00:00Z' } } },
      { kind: 'exercise', exercise: { name: 'X', artReview: { status: 'mine', at: '2026-12-09T00:00:00Z' } } },
      // Out of range, or not what the app accepts.
      { kind: 'workout', workout: { title: 'X', work: 99999, sets: [{ moves: [] }] } },
      { kind: 'workout', workout: { title: 'X', sets: [{ moves: [{}] }] } },
      { kind: 'workout', workout: { title: 'X', sets: [] } },
      { kind: 'workout', workout: { title: '', sets: [{ moves: [] }] } },
      { kind: 'workout', workout: { title: 'X', template: 'tabata', sets: [{ moves: [] }] } },
      { kind: 'workout', workout: { title: 'X', sets: [{ moves: [] }] }, send: { classes: ['6 am class'], person: 'Maya' } },
      { kind: 'workout', workout: { title: 'X', sets: [{ moves: [] }] }, send: { date: 'tomorrow' } },
      { kind: 'exercise', exercise: { name: 'X', demoUrl: 'javascript:alert(1)' } },
      { kind: 'exercise', exercise: { name: 'X', demoUrl: 'http://insecure.example/x' } },
      { kind: 'exercise', exercise: { name: 'X', category: 'Yoga' } },
      { kind: 'publication', snapshot: {} },
      { kind: 'workout' },
      ['not', 'an', 'object'],
    ];
    for (const json of tampered) {
      const r = await decodeLink(await forge(json));
      expect(r, JSON.stringify(json)).toMatchObject({ ok: false, reason: 'invalid' });
    }
  });

  it('says what was wrong, briefly', async () => {
    const r = await decodeLink(await forge({ kind: 'workout', workout: { title: 'X', work: 99999, sets: [{ moves: [] }] } }));
    expect(!r.ok && r.details?.[0]).toMatch(/^workout\.work:/);
  });

  it('a compressed bomb is refused before it fills memory', async () => {
    const r = await decodeLink(await forge({ kind: 'exercise', exercise: { name: 'X', cue: 'a'.repeat(300_000) } }));
    expect(r).toMatchObject({ ok: false, reason: 'bad' });
  });

  it('never makes a link that would not open', async () => {
    await expect(encodeLink({ kind: 'workout', workout: { title: 'X', sets: [] } } as unknown as LinkPayload)).rejects.toThrow();
  });
});

describe('links: a workout becomes a new draft', () => {
  const lw = (legs as Extract<LinkPayload, { kind: 'workout' }>).workout;

  it('starts from the template, then the link: title, sets, moves by id or Annie’s name', () => {
    const { workout: w, notFound } = buildDraft(lw, BANK);
    expect(Workout.parse(w)).toEqual(w);
    expect(w.title).toBe('Legs & Glutes');
    expect(w.template).toBe('4x2');
    expect(w.origin).toMatch(/^From Claude/);
    expect(w.publishedVersion).toBe(0);
    expect(w.revision).toBe(0);
    expect(w.sections).toHaveLength(1);
    expect(w.sections[0]!.moves.map((m) => m.exerciseId)).toEqual(['goblet-squat', 'reverse-lunge', MISSING_MOVE]);
    // The template's warm-up and closing (plank and stretches) came with it.
    const tpl = blankFrom('4x2');
    expect(w.warmup?.items.map((i) => i.name)).toEqual(tpl.warmup?.items.map((i) => i.name));
    expect(w.closing?.items.map((i) => i.name)).toEqual(tpl.closing?.items.map((i) => i.name));
    expect(notFound).toEqual([{ set: 0, setName: 'Set 1', position: 3, name: 'Wall Ball Toss' }]);
  });

  it('a move that isn’t in her bank is never guessed: it stays “not found” until she picks', () => {
    const near = buildDraft({ title: 'X', sets: [{ moves: [{ name: 'Goblet Squats' }, { name: 'goblet' }, { exerciseId: 'no-such-move' }] }] }, BANK);
    expect(near.notFound.map((n) => n.name)).toEqual(['Goblet Squats', 'goblet', 'no-such-move']);
    const s = near.workout.sections[0]!;
    expect(s.moves.every((m) => m.exerciseId === MISSING_MOVE && m.missing)).toBe(true);
    expect(missingMoves(near.workout, byId)).toHaveLength(3);
    // Case, spaces and dash styles aren't guesses: "squat – curl" is Annie's "Squat - Curl".
    const dash = BANK.find((e) => / - /.test(e.name));
    if (dash) expect(findMove(BANK, { name: `  ${dash.name.toUpperCase().replace(' - ', ' – ')} ` })?.id).toBe(dash.id);
  });

  it('an "or" choice: a second move from her bank ("Bike or Run"); one she doesn\'t have is left out and said', () => {
    const d = buildDraft({ title: 'X', sets: [{ moves: [{ exerciseId: 'bike', or: { name: 'Run' } }, { exerciseId: 'goblet-squat', or: { name: 'Hula Hoop' } }] }] }, BANK);
    const [a, b] = d.workout.sections[0]!.moves;
    expect([a!.exerciseId, a!.or]).toEqual(['bike', 'run']);
    expect(b!.or).toBeUndefined();
    expect(d.notes.join(' ')).toMatch(/Hula Hoop.*left out/);
    expect(compile(d.workout, byId).find((st) => st.orExerciseId)?.name).toBe('Bike or Run');
  });

  it('an alias works only when one move has it', () => {
    const withAlias = BANK.find((e) => e.aliases.length && BANK.filter((x) => x.aliases.includes(e.aliases[0]!)).length === 1);
    if (withAlias) expect(findMove(BANK, { name: withAlias.aliases[0] })?.id).toBe(withAlias.id);
    const bank = [{ ...BANK[0]!, id: 'a', aliases: ['Twin'] }, { ...BANK[1]!, id: 'b', aliases: ['Twin'] }];
    expect(findMove(bank, { name: 'Twin' })).toBeUndefined();
  });

  it('one-off moves (made for one workout) are not matched', () => {
    const bank = [{ ...BANK[0]!, id: 'x1', name: 'Secret Move', oneOff: true }];
    expect(findMove(bank, { name: 'Secret Move' })).toBeUndefined();
    expect(findMove(bank, { exerciseId: 'x1' })).toBeUndefined();
  });

  it('its total is exactly what compile() says (the same expansion as everywhere)', () => {
    const full: Extract<LinkPayload, { kind: 'workout' }>['workout'] = {
      template: '4x2', title: 'Full 4x2',
      sets: [0, 1, 2, 3].map(() => ({ moves: BANK.slice(0, 4).map((e) => ({ exerciseId: e.id })) })),
    };
    const { workout: w, notFound } = buildDraft(full, BANK);
    expect(notFound).toEqual([]);
    const tpl = blankFrom('4x2');
    tpl.sections.forEach((s) => { s.moves = BANK.slice(0, 4).map((e, i) => ({ id: `m${i}`, exerciseId: e.id })); });
    expect(total(compile(w, byId))).toBe(total(compile(tpl, byId)));
    // Between sets on sets 1–3 (from the template), nothing after the last.
    expect(w.sections.map((s) => s.after?.name ?? null)).toEqual(['Between sets', 'Between sets', 'Between sets', null]);
  });

  it('the link can set timing, blocks and the per-move overrides, and leave the warm-up out', () => {
    const { workout: w, notes } = buildDraft({
      title: 'Short one', work: 40, rest: 20, warmup: null,
      closing: { name: 'Stretch', items: [{ name: 'Child’s pose', kind: 'work', seconds: 30, exerciseId: 'not-a-move' }] },
      sets: [{ kind: 'straight', rounds: 3, moves: [{ exerciseId: 'goblet-squat', work: 50 }] }, { moves: [{ exerciseId: 'curl' }], after: { name: 'Never runs', items: [] } }],
    }, BANK);
    expect([w.work, w.rest, w.warmup]).toEqual([40, 20, null]);
    expect(w.sections[0]).toMatchObject({ kind: 'straight', rounds: 3 });
    expect(w.sections[0]!.moves[0]!.work).toBe(50);
    expect(w.sections[1]!.after).toBeNull();
    expect(w.closing?.items[0]?.exerciseId).toBeUndefined();
    expect(notes[0]).toMatch(/Child’s pose/);
  });

  it('a Custom workout takes the Studio’s defaults for work and rest', () => {
    const { workout: w } = buildDraft({ title: 'X', sets: [{ moves: [] }] }, BANK, { blankDefaults: { work: 30, rest: 30 } });
    expect([w.template, w.work, w.rest]).toEqual(['blank', 30, 30]);
  });

  it('the Friday Circuit keeps its per-round timing in step with the rounds', () => {
    const { workout: w } = buildDraft({ template: 'friday', title: 'Friday', sets: [{ rounds: 2, moves: [{ exerciseId: 'goblet-squat' }] }] }, BANK);
    expect(w.sections[0]!.roundTiming).toHaveLength(2);
    expect(w.sections[0]!.stations).toBe(true);
  });
});

describe('links: who and when', () => {
  const classes: ClassGroup[] = [{ id: 'k6', name: '6 am class', time: '06:00', memberIds: [] }, { id: 'k7', name: '7 am class', time: '07:00', memberIds: [] }];
  const clients: Client[] = [
    { id: 'c_maya', name: 'Maya Lopez', email: 'maya@example.com', status: 'joined', inMainClass: true },
    { id: 'c_old', name: 'Old Friend', email: 'old@example.com', status: 'expired', inMainClass: false },
  ];
  const ctx = { today: '2026-12-09', classes, clients };

  it('classes by name or id; the day as given', () => {
    expect(resolveSend({ date: '2026-12-11', classes: ['6 AM class'] }, ctx)).toEqual({ date: '2026-12-11', audience: { type: 'class', classIds: ['k6'] }, notes: [] });
    expect(resolveSend({ classes: ['k7', '6 am class'] }, ctx).audience).toEqual({ type: 'class', classIds: ['k7', 'k6'] });
  });

  it('unknown classes, people and past days are said, not guessed', () => {
    const r = resolveSend({ date: '2026-12-01', classes: ['8 am'] }, ctx);
    expect(r.date).toBeUndefined();
    expect(r.audience).toBeUndefined();
    expect(r.notes).toHaveLength(2);
    const maya = resolveSend({ person: 'Maya' }, ctx);
    expect(maya.audience).toBeUndefined();
    expect(maya.notes).toEqual([expect.stringMatching(/No one called “Maya”/)]);
    expect(resolveSend({ person: 'Old Friend' }, ctx).audience).toBeUndefined();
  });

  it('one person by name, email or id', () => {
    for (const p of ['maya lopez', 'MAYA@example.com', 'c_maya']) expect(resolveSend({ person: p }, ctx).audience).toEqual({ type: 'person', clientId: 'c_maya' });
  });

  it('before classes are set up, a class workout goes to the class', () => {
    expect(resolveSend({ classes: ['6 am class'] }, { ...ctx, classes: undefined }).audience).toEqual({ type: 'class' });
  });
});

describe('links: a new exercise', () => {
  it('fills the form and points out a move she already has by that name', () => {
    const goblet = BANK.find((e) => e.id === 'goblet-squat')!;
    expect(exerciseDraft({ name: 'Bear Crawl' }, BANK).same).toBeUndefined();
    expect(exerciseDraft({ name: 'wall sit' }, BANK).same?.id).toBe('wall-sit');
    expect(exerciseDraft({ name: goblet.name.toLowerCase() }, BANK).same?.id).toBe('goblet-squat');
  });
});
