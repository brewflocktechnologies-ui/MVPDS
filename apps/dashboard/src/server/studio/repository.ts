/**
 * Studio persistence. Published artifacts are frozen output and do not carry the
 * input they were compiled from, so the Studio keeps that input here: per tenant
 * a mutable draft, and an immutable record per published version (what the
 * recompile on a canonical minor replays). Tenant records live here too, so the
 * tenant registry is data (see tenants.ts).
 *
 * The storage vendor is deferred (proposal 001 §0): everything goes through
 * `StudioRepository`; `FsStudioRepository` (fs-repository.ts) is the first implementation.
 */
import type { CompileInput, ImportInput, ModeValues, TokenMapping } from '@ds/token-compiler';
import type { Tenant } from '../../tenants';
import type { FontStackId } from '../../studio/options';

/** How the draft was started (UI provenance; the compiler only sees `source`). */
export const studioFlows = ['template', 'seed', 'dtcg', 'shadcn'] as const;
export type StudioFlow = (typeof studioFlows)[number];

/** An uploaded web font: the file is in the font store under its SHA-256. */
export interface FontRef {
  /** Display name; the CSS family is namespaced as `ds-<tenant>-<slug of name>`. */
  name: string;
  sha256: string;
  /** System stack used until (and if) the font loads. */
  fallback: FontStackId;
  /** When the uploader attested a web-embedding licence. */
  attestedAt: string;
}

/** Everything needed to compile a tenant's design system again. */
export interface StudioInput {
  flow: StudioFlow;
  /** Preset whose values fill what the source does not provide. */
  extends?: string;
  source: ImportInput;
  /** DTCG sources: `{ canonical name: source path }`, identity entries included. */
  mapping?: TokenMapping;
  generate?: CompileInput['generate'];
  /** Values the tenant pinned (contrast fixes): authored, so regeneration keeps them. */
  pins?: ModeValues;
  font?: FontRef;
}

export interface StudioDraft extends StudioInput {
  updatedAt: string;
}

export interface VersionRecord {
  version: string;
  publishedAt: string;
  /** The canonical contract version it was compiled against. */
  canonicalVersion: string;
  reason: 'publish' | 'recompile';
  input: StudioInput;
}

export interface StudioRepository {
  /** Stored tenant records (the registry merges them over the seed). */
  listTenants(): Promise<Tenant[]>;
  /** Creates or replaces the record with this id. */
  saveTenant(tenant: Tenant): Promise<void>;
  getDraft(tenantId: string): Promise<StudioDraft | undefined>;
  saveDraft(tenantId: string, draft: StudioDraft): Promise<void>;
  getVersion(tenantId: string, version: string): Promise<VersionRecord | undefined>;
  /** Immutable: throws if this version already has a record. */
  saveVersion(tenantId: string, record: VersionRecord): Promise<void>;
}
