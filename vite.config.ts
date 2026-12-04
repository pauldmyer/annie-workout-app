import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devApi } from './server/dev-plugin';

export default defineConfig({
  plugins: [react(), devApi()],
  server: { port: 5173 },
  test: { include: ['src/**/*.test.ts', 'shared/**/*.test.ts', 'server/**/*.test.ts'] },
} as never);
