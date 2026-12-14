import { describe, expect, test } from 'vitest';
import { webUrl, youTubeId } from './MoveMedia';

describe('only web addresses become a link or a player (security sweep, Dec 14 2026)', () => {
  test('https, http and the app’s own paths pass', () => {
    for (const u of ['https://youtu.be/abc', 'http://localhost:5173/api/dev/files/v.mp4', '/api/dev/files/v.mp4', 'HTTPS://store.public.blob.vercel-storage.com/x.mp4']) expect(webUrl(u), u).toBe(u);
  });
  test('script, data and other schemes, and protocol-relative addresses, never do', () => {
    for (const u of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', '//evil.example/x', 'ftp://x.example', '', undefined]) expect(webUrl(u), String(u)).toBeUndefined();
  });
  test('YouTube links still work as before', () => {
    expect(youTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });
});
