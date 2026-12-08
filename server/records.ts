import { z } from 'zod';
import { Id, IsoDate, IsoDateTime, Publication, Role } from '../shared/schema';

// Documents only the server stores. Shared shapes live in shared/schema.ts.

/** A person who can sign in. The role lives here and only here. */
export const User = z.object({
  id: Id,
  email: z.email(),
  name: z.string().max(120),
  role: Role,
  inMainClass: z.boolean(),
  createdAt: IsoDateTime,
  /** Set when the person first verifies their email (through an invite, or as a trainer). */
  joinedAt: IsoDateTime.optional(),
  /** Hash of the current invite token, until it is used. */
  inviteHash: z.string().optional(),
  inviteExpiresAt: IsoDateTime.optional(),
  /** Sessions started under an older epoch are over ("Sign out of all devices"). Missing = 0. */
  sessionEpoch: z.number().int().min(0).optional(),
  /** A client who was given trainer access: removing it makes them a client again. */
  wasClient: z.boolean().optional(),
  /** Trainers: when they finished or skipped the Studio's welcome (shown once per account). Missing = not yet. */
  welcomedAt: IsoDateTime.optional(),
});
export type User = z.infer<typeof User>;

/** A pending 6-digit sign-in code (HMAC of the code, never the code). */
export const CodeRecord = z.object({
  hash: z.string(),
  createdAt: IsoDateTime,
  /** Present when the code confirms an invite rather than a normal sign-in. */
  inviteHash: z.string().optional(),
});
export type CodeRecord = z.infer<typeof CodeRecord>;

/** A pending email change: the code went to the NEW address (HMAC of the code, never the code). */
export const EmailChange = z.object({ email: z.email(), hash: z.string(), createdAt: IsoDateTime });
export type EmailChange = z.infer<typeof EmailChange>;

/** The stored, write-once publication. Its live/unpublished status is stored separately. */
export const PublicationDoc = Publication.omit({ status: true });
export type PublicationDoc = z.infer<typeof PublicationDoc>;

/** A publication moved to another day (Schedule → Move). `from`: the day it was first published for. */
export const MovedDate = z.object({ date: IsoDate, from: IsoDate, movedAt: IsoDateTime });
export type MovedDate = z.infer<typeof MovedDate>;

/** Which draft revision was last published, and as which version. */
export const PublishedMeta = z.object({ version: z.number().int().min(1), revision: z.number().int().min(0) });
export type PublishedMeta = z.infer<typeof PublishedMeta>;

/** One uploaded video file. Never deleted when replaced: published snapshots may still use it. */
export const VideoRecord = z.object({
  id: Id,
  exerciseId: Id,
  pathname: z.string(),
  url: z.string(),
  contentType: z.enum(['video/mp4', 'video/quicktime']),
  sizeBytes: z.number().int().min(1),
  durationSec: z.number().min(0).optional(),
  uploadedAt: IsoDateTime,
  /** When Annie replaced or removed it (the file stays until a later cleanup finds no publication using it). */
  replacedAt: IsoDateTime.optional(),
});
export type VideoRecord = z.infer<typeof VideoRecord>;

/** A one-time upload ticket: exactly this type, at most this size, for this exercise. */
export const UploadTicket = z.object({
  exerciseId: Id,
  pathname: z.string(),
  contentType: z.enum(['video/mp4', 'video/quicktime']),
  sizeBytes: z.number().int().min(1),
  createdAt: IsoDateTime,
});
