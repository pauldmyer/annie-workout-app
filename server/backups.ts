// Automatic nightly backups (Luke, Dec 15 2026): every night the app saves the same file "Download a
// backup" gives (annie-workouts-<date>.json) to a PRIVATE Vercel Blob store, and keeps the newest 30.
// Trainers download them from Settings → Data and status. Backups hold clients' names and emails, so they
// never go in the public video store. Local runs and tests keep them in memory.

/** One saved backup: the file name, its size and when it was saved. */
export interface BackupFile {
  name: string;
  sizeBytes: number;
  at: string;
}

export interface BackupStore {
  readonly name: 'memory' | 'blob';
  put(name: string, body: string): Promise<void>;
  /** Newest first. */
  list(): Promise<BackupFile[]>;
  get(name: string): Promise<string | null>;
  remove(names: string[]): Promise<void>;
}

/** How many nightly backups are kept. */
export const BACKUPS_KEPT = 30;

/** The only names a backup can have, so a download link can never point anywhere else. */
export const BACKUP_NAME = /^annie-workouts-\d{4}-\d{2}-\d{2}\.json$/;
export const backupName = (date: string) => `annie-workouts-${date}.json`;

export class MemoryBackupStore implements BackupStore {
  readonly name = 'memory' as const;
  private files = new Map<string, { body: string; at: string }>();
  constructor(private now: () => Date = () => new Date()) {}
  async put(name: string, body: string) {
    this.files.set(name, { body, at: this.now().toISOString() });
  }
  async list() {
    return [...this.files].map(([name, f]) => ({ name, sizeBytes: Buffer.byteLength(f.body), at: f.at })).sort((a, b) => b.name.localeCompare(a.name));
  }
  async get(name: string) {
    return this.files.get(name)?.body ?? null;
  }
  async remove(names: string[]) {
    for (const n of names) this.files.delete(n);
  }
  /** Dev and tests: the demo reset (POST /api/dev/seed) starts with no backups. */
  clear() {
    this.files.clear();
  }
}

/**
 * Production: the private Blob store connected to the project with the prefix BACKUPS. Vercel gives it
 * either a store id (signed in with Vercel's short-lived OIDC token, the default) or a read-write token
 * (if that box was ticked); both work. Every file sits under the stage's folder (production/, preview/)
 * so a trial version's demo backups never mix with the live app's.
 */
export class BlobBackupStore implements BackupStore {
  readonly name = 'blob' as const;
  constructor(private auth: { token?: string; storeId?: string; oidcToken?: string }, private folder: string) {}
  private opts() {
    return this.auth.token ? { token: this.auth.token } : { storeId: this.auth.storeId, ...(this.auth.oidcToken ? { oidcToken: this.auth.oidcToken } : {}) };
  }
  private path(name: string) {
    return `${this.folder}/${name}`;
  }
  async put(name: string, body: string) {
    const { put } = await import('@vercel/blob');
    await put(this.path(name), body, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', ...this.opts() });
  }
  async list() {
    const { list } = await import('@vercel/blob');
    const out: BackupFile[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: `${this.folder}/`, cursor, ...this.opts() });
      for (const b of page.blobs) {
        const name = b.pathname.slice(this.folder.length + 1);
        if (BACKUP_NAME.test(name)) out.push({ name, sizeBytes: b.size, at: new Date(b.uploadedAt).toISOString() });
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return out.sort((a, b) => b.name.localeCompare(a.name));
  }
  async get(name: string) {
    const { get } = await import('@vercel/blob');
    const r = await get(this.path(name), { access: 'private', useCache: false, ...this.opts() });
    if (!r || r.statusCode !== 200) return null;
    return await new Response(r.stream).text();
  }
  async remove(names: string[]) {
    if (!names.length) return;
    const { del } = await import('@vercel/blob');
    await del(names.map((n) => this.path(n)), this.opts());
  }
}

/** The backups the store should no longer keep: everything after the newest BACKUPS_KEPT. */
export function overflow(files: BackupFile[], kept = BACKUPS_KEPT): string[] {
  return [...files].sort((a, b) => b.name.localeCompare(a.name)).slice(kept).map((f) => f.name);
}
