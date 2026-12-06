import { getRequestListener } from '@hono/node-server';
import type { Connect, Logger, Plugin } from 'vite';
import { createApp } from './app';
import { devConfig } from './config';
import { MemoryRedis } from './db/memory';
import { Repo } from './db/repo';
import { ConsoleEmailSender, MemoryOutbox } from './email';
import { seedDemo } from './seed';
import { LocalVideoStore } from './videos';
import { resolve } from 'node:path';

/** The API on a memory store with the demo data, mounted on a Vite server's middleware stack. */
async function mount(middlewares: Connect.Server, root: string, logger: Logger) {
  const redis = new MemoryRedis();
  const config = devConfig();
  // Annie's form videos go to .local-uploads/ (git-ignored), served at /api/dev/files.
  const videos = new LocalVideoStore(resolve(root, '.local-uploads'));
  const app = createApp({ redis, email: new MemoryOutbox(new ConsoleEmailSender()), now: () => new Date(), config, storeName: 'memory', videos });
  await seedDemo(new Repo(redis), config.trainerEmails, new Date());
  const listener = getRequestListener(app.fetch);
  middlewares.use((req, res, next) => {
    if (req.url?.startsWith('/api/') || req.url === '/api') void listener(req, res);
    else next();
  });
  logger.info('  API (memory store, demo data, emails print here): /api', { timestamp: false });
}

/**
 * Serves the API at /api inside `npm run dev`, `npm run preview` (the built app, for the offline
 * tests) and the Playwright servers: memory store, fictional demo data, emails printed to the
 * terminal. No secrets, no network, nothing sent. `apply: 'serve'` keeps it out of every build.
 */
export function devApi(): Plugin {
  return {
    name: 'annie-dev-api',
    apply: 'serve',
    configureServer: (server) => mount(server.middlewares, server.config.root, server.config.logger),
    configurePreviewServer: (server) => mount(server.middlewares, server.config.root, server.config.logger),
  };
}
