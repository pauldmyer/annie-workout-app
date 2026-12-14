// The timer's move column (name, cue, "Next"…) on a short screen: on a phone held sideways, long names
// ("Lunge-Stance Single-Arm Row") with a side note and a cue ran off the column's top and bottom (Luke's
// iPhone, Dec 13 2026). This shrinks the column's words and picture together, a step at a time, just
// until everything fits. Where there's room (upright phones, laptops, TVs) it changes nothing.

const PARTS = '.pl-label, .pl-move, .pl-side, .pl-cue, .pl-next, .pl-watch';
/** Never smaller than this share of the usual size; past it, the column scrolls rather than the words shrinking further. */
export const MIN_FIT = 0.6;

export function fitColumn(col: HTMLElement): number {
  const texts = [...col.querySelectorAll<HTMLElement>(PARTS)];
  const art = col.querySelector<HTMLElement>(':scope > .pl-art');
  for (const el of texts) el.style.removeProperty('font-size');
  art?.style.removeProperty('height');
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
  const sizes = texts.map((el) => parseFloat(getComputedStyle(el).fontSize));
  const artHeight = art ? art.getBoundingClientRect().height : 0;
  let fit = 1;
  while (overflows() && fit > MIN_FIT + 0.001) {
    fit = Math.round((fit - 0.05) * 100) / 100;
    texts.forEach((el, i) => el.style.setProperty('font-size', `${(sizes[i]! * fit).toFixed(2)}px`));
    if (art && artHeight) art.style.setProperty('height', `${Math.round(artHeight * fit)}px`);
  }
  return fit;
}
