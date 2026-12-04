// Annie's own form videos (uploaded from her phone). Sized for Paul's FREE Vercel plan (Hobby):
// Vercel Blob includes 1 GB of storage and 10 GB of transfer a month. If Paul upgrades,
// change `quotaBytes` here (or set VIDEO_QUOTA_BYTES on the server) and nothing else.

export const VIDEO_LIMITS = {
  /** Total stored video, all files ever uploaded (replaced ones are kept; see docs/open-decisions.md). */
  quotaBytes: 1_000_000_000,
  /** One file. */
  maxFileBytes: 300_000_000,
  /** Warn on the upload screen from this share of the quota. */
  warnAtFraction: 0.8,
  /** iPhone videos are .mov (video/quicktime); others are .mp4. */
  types: ['video/mp4', 'video/quicktime'] as const,
};
export type VideoType = (typeof VIDEO_LIMITS.types)[number];

export const formatMB = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(bytes % 1e9 ? 1 : 0)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`);
export const STORAGE_FULL_MESSAGE = 'Video storage is full. Add a YouTube link instead, or ask Paul about upgrading.';
