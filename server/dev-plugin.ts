import { getRequestListener } from '@hono/node-server';
import type { Connect, Plugin, ViteDevServer } from 'vite';
import { createApp } from './app';
import { devConfig } from './config';
import { MemoryRedis } from './db/memory';
import { Repo } from './db/repo';
import { ConsoleEmailSender, MemoryOutbox } from './email';
import { seedDemo } from './seed';
import { LocalVideoStore } from './videos';
import { MemoryBackupStore } from './backups';
import { devPersistEnabled, persistDevStore } from './dev-store';
import { resolve } from 'node:path';

/** The API on a memory store, mounted on a Vite server's middleware stack. `prepare` fills the store first. */
function mount(middlewares: Connect.Server, root: string, prepare: (redis: MemoryRedis, seed: () => Promise<void>) => Promise<void>) {
  const redis = new MemoryRedis();
  const config = devConfig();
  // Annie's form videos go to .local-uploads/ (git-ignored), served at /api/dev/files.
  const videos = new LocalVideoStore(resolve(root, '.local-uploads'));
  // The automatic nightly backups stay in memory here (GET /api/cron/backup makes today's).
  const backups = new MemoryBackupStore();
  const app = createApp({ redis, email: new MemoryOutbox(new ConsoleEmailSender()), now: () => new Date(), config, storeName: 'memory', videos, backups });
  const seed = async () => { await seedDemo(new Repo(redis), config.trainerEmails, new Date()); };
  const ready = prepare(redis, seed);
  const listener = getRequestListener(app.fetch);
  middlewares.use((req, res, next) => {
    if (req.url?.startsWith('/api/') || req.url === '/api') void ready.then(() => listener(req, res));
    else next();
  });
}

/** The port the dev server listens on, once it does. */
function portOf(server: ViteDevServer): Promise<number | null> {
  const http = server.httpServer;
  if (!http) return Promise.resolve(null);
  const port = () => { const a = http.address(); return a && typeof a === 'object' ? a.port : null; };
  return http.listening ? Promise.resolve(port()) : new Promise((r) => http.once('listening', () => r(port())));
}

/**
 * Serves the API at /api inside `npm run dev`, `npm run preview` (the built app, for the offline
 * tests) and the Playwright servers: memory store, fictional demo data, emails printed to the
 * terminal. No secrets, no network, nothing sent. `apply: 'serve'` keeps it out of every build.
 *
 * `npm run dev` also keeps the store in private/dev-store-<port>.json (server/dev-store.ts), so a
 * restart keeps Annie's picture reviews and everything else. Reset in the dev bar clears it.
 * Playwright (ANNIE_DEV_PERSIST=0), the unit tests and `vite preview` always start fresh.
 */
export function devApi(): Plugin {
  return {
    name: 'annie-dev-api',
    apply: 'serve',
    configureServer(server) {
      const log = (m: string) => server.config.logger.info(m, { timestamp: false });
      mount(server.middlewares, server.config.root, async (redis, seed) => {
        const port = devPersistEnabled() ? await portOf(server) : null;
        if (port === null) { await seed(); return; }
        const store = persistDevStore(redis, resolve(server.config.root, `private/dev-store-${port}.json`), { log });
        if (!store.loaded) await seed();
        server.httpServer?.once('close', () => store.close());
      });
      log('  API (memory store, demo data, emails print here): /api');
    },
    configurePreviewServer(server) {
      mount(server.middlewares, server.config.root, (_redis, seed) => seed());
      server.config.logger.info('  API (memory store, demo data, emails print here): /api', { timestamp: false });
    },
  };
}
