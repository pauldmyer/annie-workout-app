// iOS 26 bug in Home Screen web apps (Luke, Dec 8 2026: the tab bar floated mid-screen on Schedule).
// After the keyboard or a picker wheel (a <select>, like Schedule's "One client…") closes, iOS can
// leave the page's viewport shrunk or shifted, so a bar fixed to `bottom: 0` sits partway up the
// screen with page content showing below it, until the app is closed. Apple's forums and WebKit's
// bug tracker have many reports (e.g. bugs.webkit.org 297779, developer.apple.com/forums/thread/800154).
//
// The workaround: once no field is focused, and only if the viewport really did come out wrong,
// hide and re-show the full-height #root with a forced reflow in between, which makes iOS measure the
// screen again, then put the scroll position back. Only on iPhone/iPad, only in the installed app.

/** Taller than this many px of difference counts as stuck (a few px is rounding). */
const SLACK = 4;

export interface ViewportReading {
  /** The tallest window.innerHeight seen in this orientation. */
  maxHeight: number;
  innerHeight: number;
  /** visualViewport.height / offsetTop, if the browser has a visualViewport. */
  visualHeight?: number;
  visualTop?: number;
}

/** Whether the viewport came out shrunk (innerHeight below its best) or shifted (the visual viewport off the top). */
export function viewportStuck(r: ViewportReading): boolean {
  if (r.maxHeight - r.innerHeight > SLACK) return true;
  if (r.visualTop !== undefined && r.visualTop > 1) return true;
  if (r.visualHeight !== undefined && r.innerHeight - r.visualHeight > SLACK) return true;
  return false;
}

const isField = (el: Element | null) => !!el && el.matches('input, textarea, select, [contenteditable=""], [contenteditable="true"]');

export function installViewportHeal(win: Window = window): void {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  const ios = /iP(hone|ad|od)/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const standalone = nav.standalone === true || win.matchMedia?.('(display-mode: standalone)').matches;
  if (!ios || !standalone) return;

  let maxHeight = win.innerHeight;
  let timer: ReturnType<typeof setTimeout> | undefined;
  win.addEventListener('resize', () => { if (!isField(win.document.activeElement)) maxHeight = Math.max(maxHeight, win.innerHeight); });
  // A new orientation has its own height: start again once it has settled.
  win.addEventListener('orientationchange', () => { maxHeight = 0; setTimeout(() => { maxHeight = win.innerHeight; }, 600); });

  const heal = () => {
    if (isField(win.document.activeElement)) return; // still typing or picking
    const vv = win.visualViewport;
    if (!viewportStuck({ maxHeight, innerHeight: win.innerHeight, visualHeight: vv?.height, visualTop: vv?.offsetTop })) return;
    const root = win.document.getElementById('root');
    if (!root) return;
    const x = win.scrollX, y = win.scrollY;
    root.style.display = 'none';
    void root.offsetHeight; // the forced reflow that makes iOS re-measure
    root.style.display = '';
    win.scrollTo(x, y);
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(heal, 160); };
  win.document.addEventListener('focusout', soon);
  win.document.addEventListener('change', soon); // a picker wheel closing
  win.visualViewport?.addEventListener('resize', soon);
}
