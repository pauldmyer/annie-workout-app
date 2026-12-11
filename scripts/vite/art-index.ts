import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import { ArtData } from '../../shared/schema';
import { artVersion } from '../../shared/art-version';
import type { ArtData as Art } from '../../shared/types';

// `virtual:art-index`: which exercises have a picture, each picture's version (for Annie's review),
// its block items, and the URL of its data file. Client screens load a picture only when they show
// it (src/ui/art-store.ts), so a client never downloads every picture, and a workout can cache
// exactly the pictures it uses for offline.
//
//  - build: every picture becomes its own file, assets/art-<id>-<hash>.json (schema defaults applied).
//    The hash changes only when the drawing changes, so the files can be cached forever.
//  - dev and tests: the same data from /__art/<id>.json, rebuilt when a picture file changes.

const ID = 'virtual:art-index';
const RESOLVED = '\0' + ID;
const DEV_PREFIX = '/__art/';

export interface ArtIndexEntry { v: string; url: string; blockItems?: string[]; alt?: string }

function readAll(dir: string, warn: (m: string) => void): { file: string; art: Art }[] {
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().flatMap((f) => {
    const file = join(dir, f);
    const r = ArtData.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    if (!r.success) { warn(`[art] ${f} is not a valid picture file and is skipped`); return []; }
    return [{ file, art: r.data }];
  });
}

export function artIndex(): Plugin {
  let dir = '';
  let serve = true;
  let byId = new Map<string, Art>();
  return {
    name: 'annie-art-index',
    configResolved(c) {
      dir = resolve(c.root, 'shared/art');
      serve = c.command === 'serve';
    },
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return;
      const entries = readAll(dir, (m) => this.warn(m));
      byId = new Map(entries.map((e) => [e.art.exerciseId, e.art]));
      const rows = entries.map(({ file, art }) => {
        this.addWatchFile(file);
        const v = artVersion(art);
        const url = serve
          ? JSON.stringify(`${DEV_PREFIX}${art.exerciseId}.json?v=${v}`)
          : `import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: 'asset', name: `art-${art.exerciseId}.json`, source: JSON.stringify(art) })}`;
        const blocks = art.blockItems?.length ? `, blockItems: ${JSON.stringify(art.blockItems)}` : '';
        const alt = art.alternate ? `, alt: ${JSON.stringify(art.alternate)}` : '';
        return `  ${JSON.stringify(art.exerciseId)}: { v: ${JSON.stringify(v)}, url: ${url}${blocks}${alt} }`;
      });
      return `export const ART_INDEX = {\n${rows.join(',\n')}\n};\n`;
    },
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith(DEV_PREFIX)) return next();
        const id = decodeURIComponent(req.url.slice(DEV_PREFIX.length).replace(/\.json(\?.*)?$/, ''));
        const art = byId.get(id) ?? readAll(dir, () => {}).find((e) => e.art.exerciseId === id)?.art;
        if (!art) { res.statusCode = 404; return res.end('Not found'); }
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(art));
      });
      // A picture added, redrawn or removed: rebuild the index and reload the page.
      const changed = (file: string) => {
        if (!file.startsWith(dir) || !file.endsWith('.json')) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.add(dir);
      server.watcher.on('add', changed).on('unlink', changed).on('change', changed);
    },
  };
}
