import cloud from './playwright.cloud.config';

/** `npm run shots`: screenshots of app screens on a phone and a laptop (e2e/screenshots.tool.ts). */
export default { ...cloud, testMatch: /screenshots\.tool\.ts/, reporter: 'line', retries: 0 };
