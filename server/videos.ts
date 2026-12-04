import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

// Where Annie's form videos live. The phone uploads STRAIGHT to storage; the API only issues a
// one-time ticket (trainer only) and then confirms what arrived. Old files are never deleted
// here: a published snapshot may still point at a replaced video.

export type UploadTarget =
  | { driver: 'local'; method: 'PUT'; url: string }
  | { driver: 'blob'; clientToken: string; pathname: string };

export interface VideoStore {
  name: 'local' | 'blob';
  /** Ticket for one upload of exactly this type and at most this size. */
  prepare(input: { uploadId: string; pathname: string; contentType: string; maxBytes: number; origin: string }): Promise<UploadTarget>;
  /** What actually arrived: its public URL and real size, or null if nothing did. */
  confirm(input: { pathname: string; origin: string }): Promise<{ url: string; sizeBytes: number } | null>;
}

/**
 * Dev and tests: files under a local folder (.local-uploads/ in `npm run dev`), uploaded with a
 * PUT to /api/dev/files/upload/:uploadId and served from /api/dev/files/<pathname>.
 */
export class LocalVideoStore implements VideoStore {
  name = 'local' as const;
  /** uploadId → what that ticket allows. */
  readonly tickets = new Map<string, { pathname: string; contentType: string; maxBytes: number }>();
  constructor(readonly dir: string) {}
  private pathFor(pathname: string) {
    const p = normalize(join(this.dir, pathname));
    if (!p.startsWith(normalize(this.dir))) throw new Error('Bad path');
    return p;
  }
  async prepare({ uploadId, pathname, contentType, maxBytes, origin }: Parameters<VideoStore['prepare']>[0]): Promise<UploadTarget> {
    this.tickets.set(uploadId, { pathname, contentType, maxBytes });
    return { driver: 'local', method: 'PUT', url: `${origin}/api/dev/files/upload/${uploadId}` };
  }
  async confirm({ pathname, origin }: Parameters<VideoStore['confirm']>[0]) {
    const p = this.pathFor(pathname);
    if (!existsSync(p)) return null;
    return { url: `${origin}/api/dev/files/${pathname}`, sizeBytes: statSync(p).size };
  }
  /** The dev "storage" receiving the phone's upload. Enforces the ticket's type and size. */
  receive(uploadId: string, contentType: string, body: Uint8Array): { ok: true } | { ok: false; status: 400 | 404 | 413 | 415; error: string } {
    const t = this.tickets.get(uploadId);
    if (!t) return { ok: false, status: 404, error: 'Not found' };
    if (contentType.split(';')[0] !== t.contentType) return { ok: false, status: 415, error: 'Wrong video type for this upload' };
    if (body.byteLength > t.maxBytes) return { ok: false, status: 413, error: 'Larger than this upload allows' };
    const p = this.pathFor(t.pathname);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, body);
    this.tickets.delete(uploadId);
    return { ok: true };
  }
  /** Serve a stored file, with Range support (Safari needs it to play video). */
  serve(pathname: string, range: string | undefined): Response {
    const p = this.pathFor(pathname);
    if (!existsSync(p)) return new Response('Not found', { status: 404 });
    const size = statSync(p).size;
    const type = p.endsWith('.mov') ? 'video/quicktime' : 'video/mp4';
    const m = range && /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m) {
      const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
      const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      return new Response(nodeStream(p, start, end), { status: 206, headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' } });
    }
    return new Response(nodeStream(p, 0, size - 1), { headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
  }
}

function nodeStream(path: string, start: number, end: number): ReadableStream<Uint8Array> {
  const s = createReadStream(path, { start, end });
  return new ReadableStream({
    start(controller) {
      s.on('data', (chunk) => controller.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : new Uint8Array(chunk)));
      s.on('end', () => controller.close());
      s.on('error', (e) => controller.error(e));
    },
    cancel() { s.destroy(); },
  });
}

/**
 * Production (HANDOFF step 7): Vercel Blob in Paul's Vercel project, with the
 * BLOB_READ_WRITE_TOKEN Vercel adds when the Blob store is connected. Public, unguessable URLs
 * (see docs/open-decisions.md, "public vs private video storage"). Not exercised locally.
 */
export class BlobVideoStore implements VideoStore {
  name = 'blob' as const;
  constructor(private token: string) {}
  async prepare({ pathname, contentType, maxBytes }: Parameters<VideoStore['prepare']>[0]): Promise<UploadTarget> {
    const { generateClientTokenFromReadWriteToken } = await import('@vercel/blob/client');
    const clientToken = await generateClientTokenFromReadWriteToken({
      token: this.token,
      pathname,
      allowedContentTypes: [contentType],
      maximumSizeInBytes: maxBytes,
      validUntil: Date.now() + 60 * 60 * 1000,
      addRandomSuffix: false,
    });
    return { driver: 'blob', clientToken, pathname };
  }
  async confirm({ pathname }: Parameters<VideoStore['confirm']>[0]) {
    const { head } = await import('@vercel/blob');
    try {
      const h = await head(pathname, { token: this.token });
      return { url: h.url, sizeBytes: h.size };
    } catch {
      return null;
    }
  }
}
