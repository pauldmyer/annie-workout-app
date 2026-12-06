import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { MemoryRedis, MemorySnapshot } from './db/memory';

// `npm run dev` only: keep the memory store in a file, so stopping and starting the dev server
// keeps everything: Annie's picture reviews and notes, drafts, publications, who is signed in.
// The file is under private/ (git-ignored) and holds only fictional demo people and what was
// done with them in development. Reset (the dev bar, after a confirmation) still clears it all.
// Never used by Playwright, the unit tests or `vite preview`, which always start fresh.

export interface DevStore {
  /** True if the store was loaded from the file (so the demo data must not be seeded again). */
  loaded: boolean;
  /** Write now (before exit, or in tests). */
  flush(): void;
  /** Stop saving (the server is closing). Writes anything pending first. */
  close(): void;
}

/** Is saving on? On for `npm run dev`; off under Vitest or with ANNIE_DEV_PERSIST=0 (Playwright). */
export function devPersistEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return !env.VITEST && env.ANNIE_DEV_PERSIST !== '0';
}

/**
 * Load `file` into `redis` if it exists and is readable, then save after every change (batched over
 * `delayMs`) and once more when the process exits. A damaged file is set aside, not trusted.
 */
export function persistDevStore(redis: MemoryRedis, file: string, opts: { delayMs?: number; log?: (m: string) => void } = {}): DevStore {
  const delay = opts.delayMs ?? 250;
  const log = opts.log ?? (() => {});
  let loaded = false;
  if (existsSync(file)) {
    try {
      redis.restore(JSON.parse(readFileSync(file, 'utf8')) as MemorySnapshot);
      loaded = true;
      log(`  Dev data loaded from ${file} (Reset in the dev bar clears it)`);
    } catch {
      renameSync(file, `${file}.damaged-${Date.now()}`);
      log(`  ${file} couldn't be read; set it aside and starting fresh`);
    }
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  const write = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(redis.snapshot()));
    renameSync(tmp, file); // never a half-written file
  };
  const dirty = () => { if (!closed && !timer) timer = setTimeout(write, delay); };
  const onExit = () => { if (timer) write(); };
  redis.onChange = dirty;
  process.on('exit', onExit);
  return {
    loaded,
    flush: write,
    close() {
      if (closed) return;
      if (timer) write();
      closed = true;
      redis.onChange = null;
      process.off('exit', onExit);
    },
  };
}
