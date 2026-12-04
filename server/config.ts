import { VIDEO_LIMITS } from '../shared/video-limits';
// Server settings. Anything that is an open decision (docs/open-decisions.md) is a value here,
// not a constant buried in a route, so it can change without touching the logic.

export interface Config {
  /** HMAC key for sign-in codes. Production must set AUTH_SECRET (Luke adds it in step 7). */
  authSecret: string;
  /** Secure cookies. On in production (HTTPS); off for `npm run dev` over the LAN. */
  cookieSecure: boolean;
  /** Base URL for links in emails. Production must set APP_URL. */
  appUrl?: string;
  /** Emails that get the trainer role (Annie). Production: TRAINER_EMAILS. */
  trainerEmails: string[];
  /** Mounts /api/dev/* (seed, login-as, outbox). Never true in production. */
  devTools: boolean;

  sessionDays: number;
  sessionRefreshHours: number;
  inviteDays: number;
  codeTtlSeconds: number;
  codeMaxAttempts: number;
  /** Code requests allowed per email per window. */
  codeRequestsPerWindow: number;
  codeRequestWindowSeconds: number;

  /** Open decision #13 (Paul): how many past class workouts clients see. */
  recentClassWorkouts: number;
  /** Open decision #13: how far back "Just for you" reaches, in days. */
  justForYouDaysBack: number;
  /** Load Annie's five card workouts into Past workouts once (her real content; safe in production). */
  seedPastCards: boolean;
  /** Annie's form videos: total storage allowed and one file's limit (shared/video-limits.ts). */
  videoQuotaBytes: number;
  videoMaxFileBytes: number;
}

export const DEFAULTS = {
  sessionDays: 180,
  sessionRefreshHours: 24,
  inviteDays: 7,
  codeTtlSeconds: 10 * 60,
  codeMaxAttempts: 5,
  codeRequestsPerWindow: 5,
  codeRequestWindowSeconds: 15 * 60,
  recentClassWorkouts: 5,
  justForYouDaysBack: 7,
  seedPastCards: true,
  videoQuotaBytes: VIDEO_LIMITS.quotaBytes,
  videoMaxFileBytes: VIDEO_LIMITS.maxFileBytes,
} satisfies Partial<Config>;

const DEV_SECRET = 'dev-only-secret-not-for-production';

/** Production config from the environment. Refuses to start without the secrets it needs. */
export function configFromEnv(env: Record<string, string | undefined>): Config {
  const production = env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';
  const authSecret = env.AUTH_SECRET ?? (production ? '' : DEV_SECRET);
  if (production && authSecret.length < 32) throw new Error('AUTH_SECRET (32+ chars) is required in production.');
  if (production && !env.APP_URL) throw new Error('APP_URL is required in production.');
  return {
    ...DEFAULTS,
    authSecret,
    cookieSecure: production,
    appUrl: env.APP_URL,
    ...(env.VIDEO_QUOTA_BYTES ? { videoQuotaBytes: Number(env.VIDEO_QUOTA_BYTES) } : {}),
    trainerEmails: (env.TRAINER_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
    devTools: false,
  };
}

/** Config for `npm run dev`, Playwright and unit tests. Fictional people only. */
export function devConfig(overrides: Partial<Config> = {}): Config {
  return {
    ...DEFAULTS,
    authSecret: DEV_SECRET,
    cookieSecure: false,
    trainerEmails: ['annie@example.com'],
    devTools: true,
    ...overrides,
  };
}
