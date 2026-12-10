import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// American English in the app, code and docs (Luke, Dec 10 2026; AGENTS.md → Conventions).
// Fails on common British spellings in the app's own words: the screens (src/), the shared text and
// pictures (shared/, including Annie's bank file), the server's messages (server/) and the service
// worker (sw/). Docs aren't checked here, but follow the same rule.
//
// If this fails on something from ANNIE'S OWN MATERIALS (an exercise name, cue or note she wrote),
// don't change her words: add the exact phrase to ANNIE_WORDS, and tell Luke. Anything else: use
// the American spelling (favorite, color, behavior, center, gray, organize, canceled).

/** Annie's own words with a British spelling, kept as she wrote them (none so far, Dec 10 2026). */
const ANNIE_WORDS: string[] = [];

/** Not spelling choices: a web standard's name, and stored values that would change if renamed. */
const KEPT = [
  'aria-labelledby', // the HTML attribute is spelled this way
  // Russian Twist's keyframe labels: the picture's version is a hash of its keyframes, so renaming
  // them would send Annie's review of it back to "pending" (shared/art-version.ts).
  '"label": "Centre"',
];

const BRITISH: RegExp[] = [
  /colour|behaviour|favour|honour|humour|flavour|labour|neighbour|harbour|rumour|vapour|armour|odour|endeavour/i,
  /\bcentr(e|es|ed|ing)\b|\b(theatre|fibre|calibre|lustre|meagre|sombre)s?\b|metres?\b|\blitres?\b/i,
  /\bgrey(s|ed|ish)?\b/i,
  /\b(cancell|travell|modell|levell|signall|totall|counsell|fuell|labell)(ed|ing)\b/i,
  /\b(programmes?|practis(e|ed|es|ing)|licence|defence|offence|catalogue|dialogue|analogue|whilst|amongst|cheques?|tyres?|plough|cosy|mould|aluminium|judgement|acknowledgement|ageing|pyjamas|manoeuvres?|aeroplanes?|learnt|spelt|artefacts?|maths|fulfil|enrol|enrolment|instalment|fulfilment|skilful|wilful|jewellery|marvellous|sceptical|storeys?)\b/i,
  /\b(un)?(organi|recogni|reali|customi|minimi|maximi|prioriti|optimi|summari|finali|initiali|normali|seriali|visuali|memori|authori|categori|standardi|synchroni|personali|apologi|emphasi|utili|stabili|characteri|capitali|centrali|locali|saniti|tokeni|speciali|generali|critici|familiari|moderni|neutrali|digiti|vocali)s(e|ed|es|ing|ation|ations|er|ers)\b/i,
  /\b(analys|paralys|catalys)(e|ed|es|ing)\b/i,
];

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SELF = fileURLToPath(import.meta.url);
const DIRS = ['src', 'shared', 'server', 'sw'];
const EXT = /\.(ts|tsx|css|json|html)$/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : EXT.test(n) && p !== SELF ? [p] : [];
  });
}

/** Every British spelling in the app's text: "file:line: word (the line)". */
function findBritish(): string[] {
  const hits: string[] = [];
  for (const f of [...DIRS.flatMap((d) => files(join(ROOT, d))), join(ROOT, 'index.html')]) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      let rest = line;
      for (const k of [...KEPT, ...ANNIE_WORDS]) rest = rest.split(k).join(' ');
      for (const re of BRITISH) {
        const m = rest.match(re);
        if (m) hits.push(`${relative(ROOT, f)}:${i + 1}: “${m[0]}” in ${line.trim().slice(0, 120)}`);
      }
    });
  }
  return hits;
}

describe('American English', () => {
  test('no British spellings in the app’s words (Annie’s own words excepted)', () => {
    expect(findBritish(), 'Use American spelling, or (Annie’s own words only) add the phrase to ANNIE_WORDS in shared/spelling.test.ts').toEqual([]);
  });

  test('the check itself catches them', () => {
    const caught = (s: string) => BRITISH.some((re) => re.test(s));
    for (const s of ['Favourites', 'colour', 'behaviour', 'centred', 'grey text', 'cancelled', 'organise', 'recognised', 'customisation', 'analyse', 'travelling', 'programme', 'centimetres']) expect(caught(s), s).toBe(true);
    for (const s of ['Favorites', 'color', 'exercise', 'promise', 'otherwise', 'raise', 'surprise', 'emphasis', 'analysis', 'labelledby', 'parameter', 'hour', 'your', 'four', 'dialog']) expect(caught(s), s).toBe(false);
  });
});
