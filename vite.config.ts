import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devApi } from './server/dev-plugin';
import { artIndex } from './scripts/vite/art-index';
import { pwa } from './scripts/vite/pwa';

export default defineConfig({
  plugins: [react(), devApi(), artIndex(), pwa()],
  server: { port: 5173 },
  // Shown in Studio problem reports. Vercel sets the commit; locally it says "dev".
  define: { __APP_VERSION__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev').slice(0, 7)) },
  test: { include: ['src/**/*.test.ts', 'shared/**/*.test.ts', 'server/**/*.test.ts', 'scripts/**/*.test.ts', 'sw/**/*.test.ts'] },
} as never);
