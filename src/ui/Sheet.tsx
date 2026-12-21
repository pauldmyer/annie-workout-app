import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';

// Bottom sheet on phones, centered dialog on wider screens (pattern borrowed from
// Setwise: Escape closes, focus moves in and back, the iOS keyboard lifts and shortens the sheet).

/**
 * While the on-screen keyboard is up: how far it covers the bottom of the screen (`inset`) and how much
 * of the screen is left above it (`room`). The sheet sits on the keyboard and is never taller than the
 * room left, so its top (the title, the Name box) stays on screen and it scrolls inside; and the box being
 * typed in is scrolled into view inside the sheet, not by the page (Luke, Dec 21 2026: on an iPhone the
 * keyboard pushed the top of the New move sheet off the screen, out of reach).
 */
function useKeyboard(active: boolean, panel: RefObject<HTMLDivElement | null>) {
  const [kb, setKb] = useState({ inset: 0, room: 0 });
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    let frame = 0;
    const update = () => {
      const el = document.activeElement;
      const editing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
      const inset = editing ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      setKb(inset ? { inset, room: Math.floor(vv.height) } : { inset: 0, room: 0 });
      // Once the sheet has its new size, bring the box being typed in into view inside the sheet.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => requestAnimationFrame(() => {
        const box = document.activeElement as HTMLElement | null;
        const body = panel.current?.querySelector<HTMLElement>('.sheet-body');
        if (!inset || !box || !body || !body.contains(box)) return;
        const b = body.getBoundingClientRect(), r = box.getBoundingClientRect();
        if (r.top < b.top + 8) body.scrollTop -= b.top + 8 - r.top;
        else if (r.bottom > b.bottom - 8) body.scrollTop += r.bottom - (b.bottom - 8);
      }));
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, [active, panel]);
  return kb;
}

/** A touch screen (a phone or tablet), where putting the cursor in a text box opens the on-screen keyboard. */
export const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const typesText = (el: Element) => el.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable="true"]');

/** Open sheets, newest last: Escape closes only the top one (a Confirm over the exercise sheet). */
const openSheets: symbol[] = [];

export function Sheet({ open, onClose, title, children, footer, wide, back }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean; back?: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const kb = useKeyboard(open, panel);
  // The latest onClose, without re-running the effect below. Callers pass a new onClose on every render,
  // and re-running it moved the focus back to the panel after each letter typed in a box inside the sheet
  // (Luke, Dec 10 2026: Rename trainer took one letter per click). Focus moves in once, when it opens.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    const me = Symbol('sheet');
    openSheets.push(me);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && openSheets[openSheets.length - 1] === me) close.current(); };
    document.addEventListener('keydown', onKey);
    // Back where it was when it closes, except into a text box on a touch screen: an iPhone doesn't move
    // the cursor onto a tapped button, so "where it was" can be the workout title, and refocusing it
    // opened the keyboard (Luke, Dec 11 2026: tapping X pulled up the keyboard).
    return () => { document.removeEventListener('keydown', onKey); openSheets.splice(openSheets.indexOf(me), 1); if (prev?.isConnected && !(isTouch() && typesText(prev))) prev.focus?.({ preventScroll: true }); };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={'sheet' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panel} tabIndex={-1} style={kb.inset ? { marginBottom: kb.inset, maxHeight: kb.room - 8 } : undefined} data-keyboard={kb.inset ? 'up' : undefined}>
        <div className="sheet-head">
          {back ? <button className="icon-btn" onClick={back} aria-label="Back"><Icon name="back" /></button> : <span className="sheet-grab" aria-hidden="true" />}
          <h2 id={titleId}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/**
 * A yes/no question in the app's own design, on phones and laptops alike. Never the browser's
 * gray confirm() box, which the app can't style (Luke, Dec 13 2026: "Leave this workout?").
 * Cancel, X, Escape and a tap outside all mean no.
 */
export function Confirm({ open, title, body, yes, no = 'Cancel', danger, onYes, onNo, testId }: { open: boolean; title: string; body?: ReactNode; yes: string; no?: string; danger?: boolean; onYes: () => void; onNo: () => void; testId: string }) {
  return (
    <Sheet open={open} onClose={onNo} title={title} footer={
      <div className="confirm-actions">
        <button className="btn" onClick={onNo} data-testid={`${testId}-no`}>{no}</button>
        <button className={'btn ' + (danger ? 'danger' : 'primary')} onClick={onYes} data-testid={`${testId}-yes`}>{yes}</button>
      </div>
    }>
      {body && <p className="confirm-body" data-testid={testId}>{body}</p>}
    </Sheet>
  );
}
