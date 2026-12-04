import { z } from 'zod';
import { Id, IsoDateTime, Publication, Role } from '../shared/schema';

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

/** The stored, write-once publication. Its live/unpublished status is stored separately. */
export const PublicationDoc = Publication.omit({ status: true });
export type PublicationDoc = z.infer<typeof PublicationDoc>;

/** Which draft revision was last published, and as which version. */
export const PublishedMeta = z.object({ version: z.number().int().min(1), revision: z.number().int().min(0) });
export type PublishedMeta = z.infer<typeof PublishedMeta>;
