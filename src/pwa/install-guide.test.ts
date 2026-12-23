import { describe, expect, test } from 'vitest';
import { installBrowser, installGuide, safariMenu } from './install-guide';

// Real user agents (Dec 2026 versions). The steps must match the browser in use.
export const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  // Safari 26 and later: the version moves on, "iPhone OS" stays at 18.
  iphoneSafari26: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
  iphoneSafari27: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
  iphoneEdge: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.0.2903.68 Mobile/15E148 Safari/605.1.15',
  ipadSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidSamsung: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  winEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macFirefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
};

describe('Add to Home Screen: the steps match the browser', () => {
  test('each browser is recognized', () => {
    expect(installBrowser({ userAgent: UA.iphoneSafari })).toBe('ios-safari');
    expect(installBrowser({ userAgent: UA.iphoneChrome })).toBe('ios-chrome');
    expect(installBrowser({ userAgent: UA.iphoneFirefox })).toBe('ios-other');
    expect(installBrowser({ userAgent: UA.iphoneEdge })).toBe('ios-other');
    // iPadOS says "Macintosh"; touch gives it away.
    expect(installBrowser({ userAgent: UA.ipadSafari, platform: 'MacIntel', maxTouchPoints: 5 })).toBe('ios-safari');
    expect(installBrowser({ userAgent: UA.macSafari, platform: 'MacIntel', maxTouchPoints: 0 })).toBe('desktop-safari');
    expect(installBrowser({ userAgent: UA.androidChrome })).toBe('android-chrome');
    expect(installBrowser({ userAgent: UA.androidSamsung })).toBe('android-other');
    expect(installBrowser({ userAgent: UA.macChrome, platform: 'MacIntel' })).toBe('desktop-chromium');
    expect(installBrowser({ userAgent: UA.winEdge, platform: 'Win32' })).toBe('desktop-chromium');
    expect(installBrowser({ userAgent: UA.macFirefox, platform: 'MacIntel' })).toBe('none');
  });

  test('the wording names the right buttons', () => {
    const text = (ua: string, extra = {}) => { const g = installGuide({ userAgent: ua, ...extra }); return [g.tip, ...g.steps].join(' '); };
    expect(text(UA.iphoneSafari)).toMatch(/Share.*Safari[\s\S]*Add to Home Screen/);
    expect(text(UA.iphoneChrome)).toMatch(/Share.*address bar[\s\S]*Add to Home Screen[\s\S]*16\.4/);
    expect(text(UA.iphoneChrome)).not.toMatch(/in Safari,/);
    expect(text(UA.iphoneFirefox)).toMatch(/your browser’s <b>Share<\/b> menu/);
    expect(text(UA.androidChrome)).toMatch(/⋮[\s\S]*Install and create shortcut[\s\S]*Install app[\s\S]*Add to Home screen/);
    expect(text(UA.macChrome)).toMatch(/install icon.*address bar/);
    expect(installGuide({ userAgent: UA.macFirefox }).steps).toEqual([]);
  });

  test('Safari on an iPhone: the button Share hides behind, by version (Luke, Dec 23 2026)', () => {
    const steps = (ua: string) => installGuide({ userAgent: ua }).steps.join(' ');
    expect(steps(UA.iphoneSafari27)).toMatch(/three lines<\/b> at the left[\s\S]*Share[\s\S]*View More[\s\S]*Add to Home Screen[\s\S]*Open as Web App[\s\S]*Add/);
    expect(steps(UA.iphoneSafari26)).toMatch(/three dots<\/b> at the right/);
    expect(steps(UA.iphoneSafari)).not.toMatch(/three/);
    expect(safariMenu({ userAgent: UA.ipadSafari.replace('18.1', '27.0') })).toBe('share'); // an iPad shows Share itself
  });

  test('every iPhone/iPad browser keeps the Home Screen app separate (add it first, then sign in there)', () => {
    for (const ua of [UA.iphoneSafari, UA.iphoneChrome, UA.iphoneFirefox]) expect(installGuide({ userAgent: ua }).ios).toBe(true);
    expect(installGuide({ userAgent: UA.androidChrome }).ios).toBe(false);
  });
});
