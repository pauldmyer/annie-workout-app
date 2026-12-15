// What `npm run link` checks and prints (scripts/link.ts). Kept apart so it can be tested.
// docs/family-project-plan.md §7: Claude writes a workout or a new exercise as JSON, this checks it
// against Annie's bank with the app's own rules and compile(), and prints the link and the code.

import { BANK } from '../shared/bank';
import { buildDraft, encodeLink, exerciseDraft, linkUrl, LinkPayload, resolveSend } from '../shared/claude-link';
import { compile, fmt, fmtLong, total } from '../shared/compile';
import { localDate } from '../shared/dates';
import type { Routines } from '../shared/templates';
import type { AppSettings, Client, Exercise } from '../shared/types';

/** The live app's address (an "Open in app" link opens there). */
export const APP_URL = 'https://app.annieeatsandexercises.com';

/** What a backup (Studio → Download a backup, or /api/export) holds that the check uses. */
export interface Backup { exercises?: Exercise[]; settings?: Partial<AppSettings>; clients?: Client[] }

export interface LinkReport {
  ok: boolean;
  lines: string[];
  link?: string;
  code?: string;
}

const KIND: Record<string, string> = { circuit: 'Circuit', straight: 'Straight sets', once: 'One pass' };

export async function checkLink(json: unknown, opts: { backup?: Backup; base?: string; allowMissing?: boolean; today?: string } = {}): Promise<LinkReport> {
  const lines: string[] = [];
  const parsed = LinkPayload.safeParse(json);
  if (!parsed.success) {
    lines.push('✗ The file doesn’t fit the link format (shared/claude-link.ts → LinkPayload):');
    for (const i of parsed.error.issues.slice(0, 12)) lines.push(`  - ${i.path.join('.') || '(top)'}: ${i.message}`);
    return { ok: false, lines };
  }
  const p = parsed.data;
  const bank = opts.backup?.exercises ?? BANK;
  lines.push(opts.backup?.exercises
    ? `Checked against the backup's ${bank.length} exercises.`
    : `Checked against the ${bank.length} exercises in the repo. Moves Annie added in the app aren't here: pass --bank <backup.json> (Studio → Download a backup) to check those too.`);
  let ok = true;

  if (p.kind === 'workout') {
    const s = opts.backup?.settings;
    const routines: Routines | undefined = s ? { warmup: s.warmup, warmupOnFriday: s.warmupOnFriday, stretches: s.stretches } : undefined;
    const { workout: w, notFound, notes } = buildDraft(p.workout, bank, { routines, blankDefaults: s?.workoutDefaults });
    const byId = new Map(bank.map((e) => [e.id, e]));
    const secs = total(compile(w, byId));
    lines.push('', `“${w.title}” (${w.template ?? 'blank'})`);
    if (w.warmup) lines.push(`  Warm-up: ${w.warmup.name}`);
    w.sections.forEach((sec) => {
      const moves = sec.moves.map((m) => (byId.get(m.exerciseId)?.name ?? `NOT FOUND “${m.missing}”`) + (m.or ? ` or ${byId.get(m.or)?.name ?? m.or}` : ''));
      lines.push(`  ${sec.name} · ${KIND[sec.kind]}${sec.kind === 'once' ? '' : ` ${sec.rounds}×`}: ${moves.join(', ') || '(no moves)'}`);
    });
    if (w.closing) lines.push(`  Closing: ${w.closing.name}`);
    lines.push(`  Total from compile(): ${fmt(secs)} (${fmtLong(secs)})${notFound.length ? ', not counting the moves not found' : ''}`);
    for (const n of notes) lines.push(`  ! ${n}`);
    if (p.send) {
      if (opts.backup?.clients || opts.backup?.settings) {
        const plan = resolveSend(p.send, { today: opts.today ?? localDate(), classes: s?.classes, clients: opts.backup?.clients ?? [] });
        const who = !plan.audience ? 'who she picks' : plan.audience.type === 'person' ? `one person (${p.send.person})` : plan.audience.classIds ? `class ${plan.audience.classIds.map((id) => s?.classes?.find((k) => k.id === id)?.name ?? id).join(' + ')}` : 'the class';
        lines.push(`  Preview & send starts with: ${who} · ${plan.date ?? 'a day she picks'}`);
        for (const n of plan.notes) lines.push(`  ! ${n}`);
      } else {
        lines.push(`  Preview & send starts with: ${p.send.person ?? p.send.classes?.join(' + ') ?? 'every class'} · ${p.send.date ?? 'a day she picks'} (names are checked when the link opens; pass --bank to check them now)`);
      }
    }
    if (notFound.length) {
      lines.push('', `✗ ${notFound.length === 1 ? 'A move isn’t' : `${notFound.length} moves aren’t`} in Annie's exercises (never guessed; the app shows "Not found, pick a move"):`);
      for (const n of notFound) lines.push(`  - ${n.setName}, move ${n.position}: “${n.name}”`);
      lines.push('  Use her exact name or the exercise id from her backup, or make the move first with an exercise link.');
      if (!opts.allowMissing) ok = false;
    }
  } else {
    const { prefill, same } = exerciseDraft(p.exercise, bank);
    lines.push('', `New move “${prefill.name}”: ${[prefill.category, prefill.groups?.join(' + '), prefill.equipment?.join(', ')].filter(Boolean).join(' · ') || 'no category, groups or equipment yet'}`);
    if (prefill.cue) lines.push(`  Cue: ${prefill.cue}`);
    if (!prefill.category || !prefill.groups?.length) lines.push('  ! The form needs a category and at least one muscle group before Annie can save it.');
    if (same) lines.push(`  ! Annie already has “${same.name}” (${same.id}). Check it's really a new move.`);
  }

  if (!ok) {
    lines.push('', 'No link made. Fix the file, or pass --allow-missing to let Annie pick those moves in the app.');
    return { ok, lines };
  }
  const code = await encodeLink(p);
  const link = linkUrl(opts.base ?? APP_URL, code);
  lines.push('', `Link (${link.length} characters): opens in the phone's or laptop's browser, signed in as a trainer`, link, '', `Code (${code.length} characters): paste in Studio → Build → Paste from Claude`, code);
  return { ok, lines, link, code };
}
