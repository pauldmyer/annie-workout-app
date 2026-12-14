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
  /**
   * Trial versions only (VERCEL_ENV=preview with DEMO_MODE=1): the sign-in screen shows the code
   * ("Test version: your code is 123456"), for the fictional example.com people only. Never in
   * production: configFromEnv refuses DEMO_MODE there, and depsFromEnv checks this again.
   */
  showCodeOnScreen: boolean;

  sessionDays: number;
  sessionRefreshHours: number;
  inviteDays: number;
  codeTtlSeconds: number;
  codeMaxAttempts: number;
  /** Code requests allowed per email per window. */
  codeRequestsPerWindow: number;
  codeRequestWindowSeconds: number;
  /**
   * Wrong codes allowed for one address in a day, across every code sent (Dec 14 2026, security sweep).
   * Five tries per code and five codes per 15 minutes would otherwise allow ~2,400 guesses a day.
   */
  codeFailsPerDay: number;
  /** Sign-in requests (code, verify, invite accept) from one network address per 15 minutes. */
  authRequestsPerIp: number;

  /** Open decision #13 (Paul): how many past class workouts clients see. */
  recentClassWorkouts: number;
  /** Open decision #13: how far back "Just for you" reaches, in days. */
  justForYouDaysBack: number;
  /** Load Annie's five card workouts into Past workouts once (her real content; safe in production). */
  seedPastCards: boolean;
  /**
   * "Send email to clients" (Settings → Admin) until a trainer changes it. OFF in production: the
   * pre-launch safety switch. On in development and trial versions, which never send real email,
   * so the fictional demo clients can sign in there.
   */
  emailToClientsDefault: boolean;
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
  codeFailsPerDay: 15,
  authRequestsPerIp: 60,
  recentClassWorkouts: 2, // Luke, Dec 9 2026: the last 2 (was 5)
  justForYouDaysBack: 7,
  seedPastCards: true,
  showCodeOnScreen: false,
  videoQuotaBytes: VIDEO_LIMITS.quotaBytes,
  videoMaxFileBytes: VIDEO_LIMITS.maxFileBytes,
} satisfies Partial<Config>;

const DEV_SECRET = 'dev-only-secret-not-for-production';

/** Where the API is running: Vercel's VERCEL_ENV, or NODE_ENV when not on Vercel. */
export type Stage = 'production' | 'preview' | 'development';
export function stageOf(env: Record<string, string | undefined>): Stage {
  if (env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview') return env.VERCEL_ENV;
  if (env.VERCEL_ENV === 'development') return 'development';
  return env.NODE_ENV === 'production' ? 'production' : 'development';
}

/**
 * Config from the environment (the Vercel function, server/vercel-function.ts). Refuses to start without what
 * it needs, with a message that names the setting (never its value):
 *  - production: AUTH_SECRET, APP_URL and TRAINER_EMAILS
 *  - trial versions (preview): AUTH_SECRET; the address is the trial version's own. With
 *    DEMO_MODE=1 (preview only) the fictional demo people are used and Annie is annie@example.com.
 */
export function configFromEnv(env: Record<string, string | undefined>): Config {
  const stage = stageOf(env);
  const deployed = stage !== 'development';
  const demo = env.DEMO_MODE === '1';
  if (demo && stage === 'production') throw new Error('DEMO_MODE is for trial versions only; remove it from Production.');
  const authSecret = env.AUTH_SECRET ?? (deployed ? '' : DEV_SECRET);
  if (deployed && authSecret.length < 32) throw new Error(`AUTH_SECRET (32+ characters) is required (${stage}).`);
  const host = env.VERCEL_BRANCH_URL ?? env.VERCEL_URL;
  const appUrl = env.APP_URL ?? (stage === 'preview' && host ? `https://${host}` : undefined);
  if (stage === 'production' && !env.APP_URL) throw new Error('APP_URL is required in production.');
  const trainerEmails = (env.TRAINER_EMAILS ?? (demo ? 'annie@example.com' : '')).split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (stage === 'production' && !trainerEmails.length) throw new Error('TRAINER_EMAILS is required in production (Annie’s address).');
  return {
    ...DEFAULTS,
    authSecret,
    cookieSecure: deployed,
    appUrl,
    ...(env.VIDEO_QUOTA_BYTES ? { videoQuotaBytes: Number(env.VIDEO_QUOTA_BYTES) } : {}),
    trainerEmails,
    devTools: false,
    showCodeOnScreen: demo && stage === 'preview',
    emailToClientsDefault: stage !== 'production',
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
    emailToClientsDefault: true,
    ...overrides,
  };
}
