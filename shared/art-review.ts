import type { ArtVisibility, Exercise } from './types';

// Annie's review of each picture, and who gets to see a picture.
// Stored on the exercise as `artReview` ({ status: 'pending' | 'mine' | 'change', note, at, v }).
// `v` is the picture version she looked at (shared/art-registry.ts → artVersion). When Claude
// redraws a picture its version changes, so the review falls back to "pending" by itself.

export type ArtStatus = 'pending' | 'approved' | 'changes-requested';
export type StoredArtReview = NonNullable<Exercise['artReview']>;
/** What clients receive per exercise: just enough to decide whether to show the picture. */
export type ArtReviewView = { status: StoredArtReview['status']; v?: string };

/**
 * Which pictures clients (and the class TV) see: a stored setting since Dec 2026 (Studio → Settings →
 * Admin → Pictures; server/settings.ts), sent to every signed-in app. This is its default.
 * docs/open-decisions.md → A6.
 */
export type { ArtVisibility };
export const DEFAULT_ART_VISIBILITY: ArtVisibility = 'all-except-changes-requested';

/** The status of the picture as drawn NOW. A review of an older drawing counts as pending. */
export function artStatus(review: ArtReviewView | undefined, currentVersion: string | undefined): ArtStatus {
  if (!review || review.status === 'pending') return 'pending';
  // Reviews saved before versions existed (v missing) were of the first six drawings, all since redrawn.
  if (!currentVersion || review.v !== currentVersion) return 'pending';
  return review.status === 'mine' ? 'approved' : 'changes-requested';
}

/** True if this was reviewed, but for an older drawing (Studio says "Redrawn since your note"). */
export const reviewIsStale = (review: ArtReviewView | undefined, currentVersion: string | undefined) =>
  !!review && review.status !== 'pending' && review.v !== currentVersion;

export function clientSeesArt(status: ArtStatus, setting: ArtVisibility): boolean {
  return setting === 'approved-only' ? status === 'approved' : status !== 'changes-requested';
}

/** The review views to send with publications: only the exercises they use. */
export function reviewViewsFor(bank: Exercise[], exerciseIds: Iterable<string>): Record<string, ArtReviewView> {
  const want = new Set(exerciseIds);
  const out: Record<string, ArtReviewView> = {};
  for (const e of bank) if (want.has(e.id) && e.artReview) out[e.id] = { status: e.artReview.status, v: e.artReview.v };
  return out;
}
