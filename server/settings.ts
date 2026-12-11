import { DEFAULT_ART_VISIBILITY } from '../shared/art-review';
import { AppSettings, StoredAppSettings } from '../shared/schema';
import type { AppSettings as AppSettingsT, Block, ClientAppSettings } from '../shared/types';
import { DEFAULT_REST_SECONDS, DEFAULT_WORK_SECONDS, TIMER_DEFAULTS, WARMUP } from '../shared/template-defaults';
import { defaultStretches, defaultWarmup } from '../shared/templates';
import type { Config } from './config';
import { keys } from './db/keys';
import { parseStored } from './db/repo';
import type { RedisLike } from './db/redis';

// The Studio's settings (Settings → Admin): one document in the store. Every field is optional
// when stored, so a database from before Settings existed, or an older backup, still loads: a
// missing field is its default. Only trainers change it (server/app.ts → PUT /api/settings).

export function defaultSettings(config: Config): AppSettingsT {
  return {
    emailToClients: config.emailToClientsDefault,
    artVisibility: DEFAULT_ART_VISIBILITY,
    contactEmail: config.trainerEmails[0] ?? null,
    classSchedule: { days: [], time: null },
    clientsSeeUpcoming: 'this-week', // Luke, Dec 9 2026 (was off)
    classWorkouts: 'everyone', // Luke, Dec 10 2026: no one is assigned to a class
    workoutDefaults: { work: DEFAULT_WORK_SECONDS, rest: DEFAULT_REST_SECONDS },
    // Until Annie changes them in Settings: the built-in warm-up (Paul, Dec 8 2026) and the 14 stretches.
    warmup: stableIds(defaultWarmup(), 'warmup'),
    warmupOnFriday: WARMUP.onFriday,
    stretches: stableIds(defaultStretches(), 'stretches'),
    timerDefaults: { countdownSeconds: TIMER_DEFAULTS.countdownSeconds, countdownStyle: TIMER_DEFAULTS.countdownStyle },
  };
}

export async function readSettings(redis: RedisLike, config: Config): Promise<AppSettingsT> {
  const raw = await redis.get(keys.settings());
  const stored = raw ? parseStored(StoredAppSettings, raw, keys.settings()) : {};
  const { updatedAt: _a, updatedBy: _b, ...fields } = stored;
  return AppSettings.parse({ ...defaultSettings(config), ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) });
}

export async function writeSettings(redis: RedisLike, next: AppSettingsT, by: string, at: string) {
  await redis.set(keys.settings(), JSON.stringify(StoredAppSettings.parse({ ...AppSettings.parse(next), updatedAt: at, updatedBy: by })));
}

/** What a signed-in person's app gets. The contact address only while email to clients is on. */
export const clientSettings = (s: AppSettingsT): ClientAppSettings => ({
  artVisibility: s.artVisibility,
  contactEmail: s.emailToClients ? s.contactEmail : null,
  timerDefaults: s.timerDefaults,
});

/** The built-in routines get the same ids on every read, so an open Settings page doesn't see a "change". */
function stableIds(b: Block, prefix: string): Block {
  return { ...b, id: `${prefix}`, items: b.items.map((it, i) => ({ ...it, id: `${prefix}-${i + 1}` })) };
}
