import { describe, expect, test, vi } from 'vitest';
import { installViewportHeal, viewportStuck } from './viewport-heal';

describe('iOS viewport heal (the tab bar floating mid-screen after the keyboard or a picker)', () => {
  test('stuck: shrunk below its best height, or the visual viewport shifted or shorter', () => {
    expect(viewportStuck({ maxHeight: 844, innerHeight: 844, visualHeight: 844, visualTop: 0 })).toBe(false);
    expect(viewportStuck({ maxHeight: 844, innerHeight: 842, visualHeight: 842, visualTop: 0 })).toBe(false); // rounding
    expect(viewportStuck({ maxHeight: 844, innerHeight: 600 })).toBe(true); // shrunk for good
    expect(viewportStuck({ maxHeight: 844, innerHeight: 844, visualHeight: 844, visualTop: 230 })).toBe(true); // offsetTop not reset
    expect(viewportStuck({ maxHeight: 844, innerHeight: 844, visualHeight: 610, visualTop: 0 })).toBe(true);
  });

  const fakeWindow = (ua: string, standalone: boolean) => {
    const listeners: Record<string, (() => void)[]> = {};
    const docListeners: Record<string, (() => void)[]> = {};
    const root = { style: { display: '' }, get offsetHeight() { return 1; } };
    const win = {
      innerHeight: 844, scrollX: 0, scrollY: 300,
      navigator: { userAgent: ua, platform: 'iPhone', maxTouchPoints: 5, standalone },
      matchMedia: () => ({ matches: standalone }),
      visualViewport: { height: 844, offsetTop: 0, addEventListener: (t: string, f: () => void) => { (listeners['vv' + t] ??= []).push(f); } },
      addEventListener: (t: string, f: () => void) => { (listeners[t] ??= []).push(f); },
      scrollTo: vi.fn(),
      document: { activeElement: null, getElementById: () => root, addEventListener: (t: string, f: () => void) => { (docListeners[t] ??= []).push(f); } },
    };
    return { win, root, docListeners };
  };

  test('in the installed iPhone app, a stuck viewport is re-measured after a field closes, and the scroll kept', () => {
    vi.useFakeTimers();
    const { win, root, docListeners } = fakeWindow('Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)', true);
    const shown: string[] = [];
    Object.defineProperty(root.style, 'display', { get: () => shown.at(-1) ?? '', set: (v: string) => { shown.push(v); } });
    installViewportHeal(win as unknown as Window);
    win.visualViewport.offsetTop = 230; // iOS left it shifted
    docListeners.focusout!.forEach((f) => f());
    vi.advanceTimersByTime(200);
    expect(shown).toEqual(['none', '']);
    expect(win.scrollTo).toHaveBeenCalledWith(0, 300);
    // Not stuck: nothing happens.
    win.visualViewport.offsetTop = 0; shown.length = 0;
    docListeners.focusout!.forEach((f) => f());
    vi.advanceTimersByTime(200);
    expect(shown).toEqual([]);
    vi.useRealTimers();
  });

  test('nothing at all outside the installed iPhone app', () => {
    const { win, docListeners } = fakeWindow('Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)', false);
    installViewportHeal(win as unknown as Window);
    expect(docListeners.focusout).toBeUndefined();
    const desk = fakeWindow('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', true);
    desk.win.navigator.maxTouchPoints = 0; desk.win.navigator.platform = 'MacIntel';
    installViewportHeal(desk.win as unknown as Window);
    expect(desk.docListeners.focusout).toBeUndefined();
  });
});
