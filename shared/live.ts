import { z } from 'zod';

// "Join live class" (Luke, Dec 14 2026): phones follow the class TV's timer.
//
// The TV (a trainer running "Run on TV") sends each button press to the server with the time it
// happened, in the server's clock. A phone that joins reads the list of presses and replays it
// through its own copy of the timer engine, so it lands exactly where the TV is, then keeps running
// on its own clock. Phones re-read the list about once a second; a new press means replaying again.
// Rules: docs/timing-rules.md → "Live class".

/** The TV's button presses. "start" opens a fresh session; "resume" is Start after a pause. */
export const LiveAction = z.enum(['start', 'pause', 'resume', 'skip', 'back', 'addRest']);
export type LiveAction = z.infer<typeof LiveAction>;

/** The TV's exact place: the step, and the milliseconds left in it. */
export const LivePlace = z.object({ index: z.number().int().min(0).max(5000), left: z.number().positive().max(24 * 3600_000) });
export type LivePlace = z.infer<typeof LivePlace>;

/**
 * One press: what, and when (milliseconds, server clock). A Resume also says where the TV is, so
 * phones land there even if an earlier press never arrived (the TV's phone closed the app: Dec 23 2026).
 */
export const LivePress = z.object({ a: LiveAction, t: z.number().int().nonnegative(), place: LivePlace.optional() });
export type LivePress = z.infer<typeof LivePress>;

/** The most presses one session keeps (a 60-minute class has a few dozen). */
export const LIVE_MAX_PRESSES = 2000;

/** A live class: one per publication, replaced when the TV starts again. */
export const LiveSession = z.object({
  /** Changes on every fresh start, so phones know to start over. */
  id: z.string().min(1).max(64),
  pubId: z.string().min(1).max(64),
  /** The trainer running the TV. */
  by: z.string().min(1).max(64),
  presses: z.array(LivePress).max(LIVE_MAX_PRESSES),
});
export type LiveSession = z.infer<typeof LiveSession>;

/** What phones read: no publication, no people, only the presses. */
export const LiveFeed = z.object({ session: z.object({ id: z.string(), presses: z.array(LivePress) }).nullable() });
export type LiveFeed = z.infer<typeof LiveFeed>;

export const LIVE = {
  /** A session is forgotten this long after its last press. */
  ttlSeconds: 4 * 3600,
  /** How often a joined phone reads the presses. */
  pollMs: 1000,
  /** How long the feed may be served from Vercel's cache: at most one database read per second per class. */
  cacheSeconds: 1,
  /** A press's own time is trusted if it's this close to the server's clock (else the server's time is used). */
  maxSkewMs: 10_000,
} as const;
