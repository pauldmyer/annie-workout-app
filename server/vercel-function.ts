import type { IncomingMessage, ServerResponse } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { deployedApp } from './production';

// The Vercel function for the whole API (Node.js runtime). `npm run build:vercel` bundles this file
// into .vercel/output/functions/api.func/ (scripts/vercel/output.mjs), and every /api/* request goes
// to it; the Hono app (server/app.ts) routes it, exactly as `npm run dev` does locally.
// Settings come from Vercel's environment (.env.example lists them; docs/ACCOUNTS.md says who sets
// what). If one is missing, every request answers 503 with the setting's name, and the function
// log says the same, so /api/health shows what to fix. A secret's value is never shown.

type Handler = (req: IncomingMessage, res: ServerResponse) => unknown;
let handler: Handler;
try {
  handler = getRequestListener(deployedApp(process.env).fetch) as Handler;
} catch (e) {
  const message = (e as Error).message;
  console.error(`[api] not configured: ${message}`);
  handler = (_req, res) => {
    res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: false, error: `Not configured: ${message}` }));
  };
}

export default function api(req: IncomingMessage, res: ServerResponse) {
  return handler(req, res);
}
