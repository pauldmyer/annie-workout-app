import type { z } from 'zod';
import type * as S from './schema';

// Core domain types, inferred from the zod schemas in ./schema.ts. Shared by Studio, Today,
// the timer and the API. Field documentation lives on the schemas.

export type Group = z.infer<typeof S.Group>;
export type Equipment = z.infer<typeof S.Equipment>;
export type Category = z.infer<typeof S.Category>;
export type Sides = z.infer<typeof S.Sides>;
export type ArtKey = z.infer<typeof S.ArtKey>;
export type ArtGear = z.infer<typeof S.ArtGear>;
export type ArtProp = z.infer<typeof S.ArtProp>;
export type ArtJoint = z.infer<typeof S.ArtJoint>;
export type ArtData = z.infer<typeof S.ArtData>;
export type ArtReview = z.infer<typeof S.ArtReview>;
export type SectionKind = z.infer<typeof S.SectionKind>;
export type Exercise = z.infer<typeof S.Exercise>;
export type MoveRef = z.infer<typeof S.MoveRef>;
export type BlockItem = z.infer<typeof S.BlockItem>;
export type Block = z.infer<typeof S.Block>;
export type Section = z.infer<typeof S.Section>;
export type Workout = z.infer<typeof S.Workout>;
export type Step = z.infer<typeof S.Step>;
export type Audience = z.infer<typeof S.Audience>;
export type Snapshot = z.infer<typeof S.Snapshot>;
export type PublicPublication = z.infer<typeof S.PublicPublication>;
export type Publication = z.infer<typeof S.Publication>;
export type Client = z.infer<typeof S.Client>;
export type Invite = z.infer<typeof S.Invite>;
export type Session = z.infer<typeof S.Session>;
export type Role = z.infer<typeof S.Role>;
export type Viewer = z.infer<typeof S.Viewer>;
export type ArtVisibility = z.infer<typeof S.ArtVisibility>;
export type AppSettings = z.infer<typeof S.AppSettings>;
export type AppSettingsPatch = z.infer<typeof S.AppSettingsPatch>;
export type ClientAppSettings = z.infer<typeof S.ClientAppSettings>;
export type ClassGroup = z.infer<typeof S.ClassGroup>;
export type MyTemplate = z.infer<typeof S.MyTemplate>;
