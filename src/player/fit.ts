// The timer's move column (name, cue, "Next"…) on a short screen: on a phone held sideways, long names
// ("Lunge-Stance Single-Arm Row") with a side note and a cue ran off the column's top and bottom (Luke's
// iPhone, Dec 13 2026), and two long names joined by "or" need even more room. This makes everything fit,
// giving way in order, a step at a time, only as far as needed:
//   1. the words shrink (to 60% at most) and the picture a little faster (to 45%);
//   2. a long cue that's folded shows one line instead of two (a tap still opens all of it);
//   3. the picture moves above the words, so they get the column's whole width, and 1–2 run again.
// Where there's room (upright phones, laptops, TVs) it changes nothing. e2e/timer-sideways-words.spec.ts
// checks every move in the bank, alone and as an "or", on every sideways phone size.

const PARTS = '.pl-label, .pl-move, .pl-side, .pl-cue, .pl-next, .pl-watch';
/** Words never go below this share of their usual size. */
export const MIN_FIT = 0.6;
/** Nor the picture below this share (it gives way a little faster: an "or" pair is two pictures wide). */
export const MIN_ART = 0.45;
/** The column's class when the picture has moved above the words (src/styles.css). */
export const STACKED = 'fit-stacked';

export function fitColumn(col: HTMLElement): number {
  const texts = [...col.querySelectorAll<HTMLElement>(PARTS)];
  const art = col.querySelector<HTMLElement>(':scope > .pl-art');
  const folded = col.querySelector<HTMLElement>('.pl-cue.long:not(.open)');
  const reset = () => {
    for (const el of texts) el.style.removeProperty('font-size');
    art?.style.removeProperty('height');
    folded?.style.removeProperty('-webkit-line-clamp');
    folded?.style.removeProperty('line-clamp');
  };
  col.classList.remove(STACKED);
  reset();
  // The room is the stage's height (the column may be shorter than that when its words are few).
  const stage = col.parentElement;
  if (!stage) return 1;
  const pad = getComputedStyle(stage);
  const room = stage.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
  // What the column needs: from its first part's top to its last part's bottom (a picture's drawing can
  // poke a few pixels past its own box without anything being cut off, so scrollHeight overstates it).
  const need = () => {
    const boxes = Array.from(col.children, (el) => el.getBoundingClientRect()).filter((b) => b.height > 0);
    return boxes.length ? Math.max(...boxes.map((b) => b.bottom)) - Math.min(...boxes.map((b) => b.top)) : 0;
  };
  const overflows = () => need() > room;
  if (!overflows()) return 1;

  const shrink = (): number => {
    const sizes = texts.map((el) => parseFloat(getComputedStyle(el).fontSize));
    const artHeight = art ? art.getBoundingClientRect().height : 0;
    let fit = 1;
    for (let step = 1; overflows() && step <= 12; step++) {
      fit = Math.max(MIN_FIT, Math.round((1 - 0.05 * step) * 100) / 100);
      const artFit = Math.max(MIN_ART, 1 - 0.07 * step);
      texts.forEach((el, i) => el.style.setProperty('font-size', `${(sizes[i]! * fit).toFixed(2)}px`));
      if (art && artHeight) art.style.setProperty('height', `${Math.round(artHeight * artFit)}px`);
    }
    if (overflows() && folded) {
      folded.style.setProperty('-webkit-line-clamp', '1');
      folded.style.setProperty('line-clamp', '1');
    }
    return fit;
  };

  const fit = shrink();
  if (!overflows() || !art) return fit;
  // Still too much (two long names in an "or" and a long "Next"): the picture goes above the words.
  reset();
  col.classList.add(STACKED);
  return shrink();
}
