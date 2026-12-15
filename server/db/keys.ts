// Every Redis key the app uses is built here and nowhere else. The prefix versions the layout:
// a future incompatible change moves to aw:v2: and migrates, instead of mixing shapes.

export const PREFIX = 'aw:v1:';
const k = (...parts: string[]) => PREFIX + parts.join(':');

export const keys = {
  // People
  user: (id: string) => k('user', id),
  userByEmail: (email: string) => k('user-email', email),
  users: () => k('users'),

  // Sign-in. Codes, sessions and invites are stored under hashes, never the raw secret.
  code: (email: string) => k('code', email),
  codeAttempts: (email: string) => k('code-attempts', email),
  codeRate: (email: string) => k('code-rate', email),
  /** Wrong codes for an address (sign-in and email change) in the last day: a hard cap on guessing (Dec 14 2026). */
  codeFailsDay: (email: string) => k('code-fails-day', email),
  /** Sign-in requests from one network address in the last 15 minutes (hashed, never stored as is). */
  ipRate: (ipHash: string) => k('ip-rate', ipHash),
  /** Which stage (production, preview…) a database belongs to: a trial version refuses production's. */
  stage: () => k('stage'),
  // Automatic nightly backups (server/backups.ts): the day the last one was made, a lock while one is being
  // made, and what the last one was (shown in Settings and /api/health).
  backupDay: () => k('backup-day'),
  backupLock: () => k('backup-lock'),
  backupLast: () => k('backup-last'),
  session: (tokenHash: string) => k('session', tokenHash),
  /** A pending email change (Settings → Account), by user id. */
  emailChange: (userId: string) => k('email-change', userId),
  emailChangeAttempts: (userId: string) => k('email-change-attempts', userId),
  invite: (tokenHash: string) => k('invite', tokenHash),
  inviteUsed: (tokenHash: string) => k('invite-used', tokenHash),

  // Annie's bank
  exercise: (id: string) => k('exercise', id),
  exercises: () => k('exercises'),
  /** Annie's review of a picture that has no exercise of its own (block items: block-run…). */
  artReview: (artId: string) => k('art-review', artId),
  artReviews: () => k('art-reviews'),

  // Drafts
  workout: (id: string) => k('workout', id),
  workouts: () => k('workouts'),
  /** SET NX per revision: the compare-and-set that makes concurrent draft saves safe. */
  workoutClaim: (id: string, revision: number) => k('workout', id, 'claim', String(revision)),
  workoutVersion: (id: string) => k('workout', id, 'version'),
  workoutPublished: (id: string) => k('workout', id, 'published'),

  /** The trainer's own templates (Build → Your templates): one document each, and the set of ids. */
  template: (id: string) => k('template', id),
  templates: () => k('templates'),

  // Publications. The document is written once (SET NX) and never again; status lives apart.
  publication: (id: string) => k('pub', id),
  publicationStatus: (id: string) => k('pub', id, 'status'),
  /** Schedule → Move: the day it now runs on ({ date, from, movedAt }). The document itself is never rewritten. */
  publicationDate: (id: string) => k('pub', id, 'date'),
  /** Who has started it (user ids) and how many: "has anyone run it?" before unpublishing. */
  publicationRuns: (id: string) => k('pub', id, 'runs'),
  publicationRunCount: (id: string) => k('pub', id, 'run-count'),
  /** Index sets. Members are `YYYY-MM-DD|pubId` so Today can filter by day before loading snapshots. */
  publications: () => k('pubs'),
  classPublications: () => k('pubs', 'class'),
  personPublications: (userId: string) => k('pubs', 'person', userId),
  idempotency: (key: string) => k('idem', key),

  // Annie's form videos: one record per uploaded file (kept after a replace), and upload tickets
  video: (id: string) => k('video', id),
  videos: () => k('videos'),
  videoUpload: (uploadId: string) => k('video-upload', uploadId),

  // "Report a problem" notes from the Studio (for Paul to paste into Claude)
  problem: (id: string) => k('problem', id),
  problems: () => k('problems'),
  /**
   * A live class (Join live class): the TV's button presses, by the feed's id (an HMAC of the
   * publication id, so only people who could read the workout learn it). shared/live.ts.
   */
  live: (feedId: string) => k('live', feedId),
  /** Studio settings (Settings → Admin): one document, server/settings.ts. */
  settings: () => k('settings'),
  /** Written and read back by /api/health. */
  health: () => k('health'),

  // One-time setup markers
  seeded: (what: string) => k('seeded', what),
} as const;
