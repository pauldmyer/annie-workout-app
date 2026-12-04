import { getRequestListener } from '@hono/node-server';
import type { Plugin } from 'vite';
import { createApp } from './app';
import { devConfig } from './config';
import { MemoryRedis } from './db/memory';
import { Repo } from './db/repo';
import { ConsoleEmailSender, MemoryOutbox } from './email';
import { seedDemo } from './seed';
import { LocalVideoStore } from './videos';
import { resolve } from 'node:path';

/**
 * Serves the API at /api inside `npm run dev` (and the Playwright server): memory store,
 * fictional demo data, emails printed to the terminal. No secrets, no network, nothing sent.
 * `apply: 'serve'` keeps it out of every production build.
 */
export function devApi(): Plugin {
  return {
    name: 'annie-dev-api',
    apply: 'serve',
    async configureServer(server) {
      const redis = new MemoryRedis();
      const config = devConfig();
      // Annie's form videos go to .local-uploads/ (git-ignored), served at /api/dev/files.
      const videos = new LocalVideoStore(resolve(server.config.root, '.local-uploads'));
      const app = createApp({ redis, email: new MemoryOutbox(new ConsoleEmailSender()), now: () => new Date(), config, storeName: 'memory', videos });
      await seedDemo(new Repo(redis), config.trainerEmails, new Date());
      const listener = getRequestListener(app.fetch);
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/') || req.url === '/api') void listener(req, res);
        else next();
      });
      server.config.logger.info('  API (memory store, demo data, emails print here): /api', { timestamp: false });
    },
  };
}
