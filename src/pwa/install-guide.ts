// "Add to Home Screen": which browser is this, and what are its steps? Pure (no DOM), so every
// browser's wording is unit-tested (install-guide.test.ts) and the e2e tests can fake user agents.
//
//   iPhone/iPad Safari      Share → Add to Home Screen
//   iPhone/iPad Chrome      the Share icon in the address bar → Add to Home Screen (iOS 16.4+)
//   other iPhone browsers   their Share menu → Add to Home Screen
//   Android Chrome          ⋮ → Add to Home screen (or Install app)
//   other Android browsers  their menu → Add to Home screen
//   desktop Chrome / Edge   the install icon in the address bar (or the Install button, when offered)
//   desktop Safari (Mac)    File → Add to Dock
//   anything else           nothing (it can't install web apps)

export type InstallBrowser = 'ios-safari' | 'ios-chrome' | 'ios-other' | 'android-chrome' | 'android-other' | 'desktop-chromium' | 'desktop-safari' | 'none';

export interface InstallGuide {
  browser: InstallBrowser;
  /** On iPhone/iPad the Home Screen app keeps its own sign-in (so a client adds it first, then signs in there). */
  ios: boolean;
  /** One line for the tip at the bottom of Today. */
  tip: string;
  /** Numbered steps, ending with "Add". The caller adds what happens next (open the icon…). */
  steps: string[];
}

/** The name under the Home Screen icon (public/manifest.webmanifest, index.html). */
export const APP_NAME = 'Annie Exercises';

export interface DeviceInfo { userAgent: string; platform?: string; maxTouchPoints?: number }

export function installBrowser({ userAgent: ua, platform = '', maxTouchPoints = 0 }: DeviceInfo): InstallBrowser {
  // iPadOS reports itself as a Mac with touch; every iPhone/iPad browser is WebKit underneath.
  const ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && (platform === 'MacIntel' || platform === '') && maxTouchPoints > 1);
  if (ios) {
    if (/CriOS\//.test(ua)) return 'ios-chrome';
    if (/(FxiOS|EdgiOS|OPiOS|OPT|DuckDuckGo|GSA|YaBrowser|Brave)\//.test(ua) || /FBAN|FBAV|Instagram|Line\//.test(ua)) return 'ios-other';
    return /Version\/[\d.]+.*Safari\//.test(ua) ? 'ios-safari' : 'ios-other';
  }
  if (/Android/.test(ua)) {
    const chrome = /Chrome\/[\d.]+/.test(ua) && !/(SamsungBrowser|EdgA|OPR|Firefox|YaBrowser|UCBrowser|DuckDuckGo|; wv\))/.test(ua);
    return chrome ? 'android-chrome' : 'android-other';
  }
  if (/(Chrome|Chromium|Edg)\/[\d.]+/.test(ua) && !/(OPR|Firefox)\//.test(ua)) return 'desktop-chromium';
  if (/Macintosh/.test(ua) && /Version\/[\d.]+.*Safari\//.test(ua)) return 'desktop-safari';
  return 'none';
}

export function installGuide(device: DeviceInfo): InstallGuide {
  const browser = installBrowser(device);
  const add = `Tap <b>Add to Home Screen</b>, then <b>Add</b>.`;
  switch (browser) {
    case 'ios-safari':
      return { browser, ios: true, tip: 'Tip: in Safari, tap Share → <b>Add to Home Screen</b> to keep Annie one tap away. Workouts you’ve opened then run without Wi-Fi.', steps: ['Tap <b>Share</b> in Safari (the square with an arrow).', add] };
    case 'ios-chrome':
      return { browser, ios: true, tip: 'Tip: in Chrome, tap the <b>Share</b> icon in the address bar → <b>Add to Home Screen</b> to keep Annie one tap away. Workouts you’ve opened then run without Wi-Fi.', steps: ['Tap the <b>Share</b> icon at the right of Chrome’s address bar.', `${add} (Needs iOS 16.4 or later; otherwise open this page in Safari.)`] };
    case 'ios-other':
      return { browser, ios: true, tip: 'Tip: open your browser’s <b>Share</b> menu → <b>Add to Home Screen</b> to keep Annie one tap away. Workouts you’ve opened then run without Wi-Fi.', steps: ['Open your browser’s <b>Share</b> menu.', `${add} (Don’t see it? Open this page in Safari.)`] };
    case 'android-chrome':
      return { browser, ios: false, tip: 'Tip: in Chrome, tap <b>⋮</b> → <b>Add to Home screen</b> (or <b>Install app</b>) to keep Annie one tap away. Workouts you’ve opened then run without Wi-Fi.', steps: ['Tap <b>⋮</b> at the top right of Chrome.', 'Tap <b>Add to Home screen</b> (or <b>Install app</b>), then <b>Install</b>.'] };
    case 'android-other':
      return { browser, ios: false, tip: 'Tip: open your browser’s menu → <b>Add to Home screen</b> to keep Annie one tap away. Workouts you’ve opened then run without Wi-Fi.', steps: ['Open your browser’s menu.', 'Tap <b>Add to Home screen</b> (or <b>Install</b>). Don’t see it? Open this page in Chrome.'] };
    case 'desktop-chromium':
      return { browser, ios: false, tip: 'Tip: click the <b>install icon</b> at the right of the address bar to keep Annie’s app one click away.', steps: ['Click the <b>install icon</b> at the right of the address bar (a screen with a down arrow).', 'Click <b>Install</b>.'] };
    case 'desktop-safari':
      return { browser, ios: false, tip: 'Tip: in Safari, choose <b>File</b> → <b>Add to Dock</b> to keep Annie’s app one click away.', steps: ['In Safari’s menu bar, choose <b>File</b> → <b>Add to Dock</b>.', 'Click <b>Add</b>.'] };
    default:
      return { browser, ios: false, tip: '', steps: [] };
  }
}
