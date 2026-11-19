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
import type { TenantRecord } from '../../tenants';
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

/** Thrown by `withLock` when another holder keeps the tenant's lock past the wait limit. */
export class LockTimeoutError extends Error {
  constructor(tenantId: string) {
    super(`Timed out waiting for the Studio lock of "${tenantId}"`);
    this.name = 'LockTimeoutError';
  }
}

export interface StudioRepository {
  /** Stored tenant records (the registry merges them over the seed). */
  listTenants(): Promise<TenantRecord[]>;
  /** A cheap fingerprint of the tenant records, which changes whenever they do (undefined: none stored). */
  tenantsStamp(): Promise<string | undefined>;
  /**
   * Creates the record with this id, or updates the fields given (so a seed tenant's
   * record holds only its overrides, e.g. `{ id, systemId }`).
   */
  saveTenant(record: TenantRecord): Promise<void>;
  getDraft(tenantId: string): Promise<StudioDraft | undefined>;
  saveDraft(tenantId: string, draft: StudioDraft): Promise<void>;
  getVersion(tenantId: string, version: string): Promise<VersionRecord | undefined>;
  /** Immutable: throws if this version already has a record. */
  saveVersion(tenantId: string, record: VersionRecord): Promise<void>;
  /**
   * Runs `work` while holding the tenant's exclusive lock, across requests, workers and
   * processes (publish, rollback and recompile take it). Throws `LockTimeoutError` if it
   * cannot be acquired in time.
   */
  withLock<T>(tenantId: string, work: () => Promise<T>): Promise<T>;
}
