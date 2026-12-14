// Imported first by src/main.tsx, before any schema is built. Zod's fast path compiles validators with
// `new Function`, which the app's Content-Security-Policy forbids (script-src 'self', no eval: security
// sweep, Dec 14 2026). Without this Zod still works (it falls back), but its probe shows up as a
// blocked eval in every browser's console. The app's data is small, so the plain path is just as quick.
import { z } from 'zod';

z.config({ jitless: true });
