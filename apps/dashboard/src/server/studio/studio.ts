/**
 * The Design System Studio's operations for one tenant: drafts, mapping,
 * contrast fixes, fonts, publish and rollback, plus tenant onboarding.
 *
 * Framework-free (no Next imports), so Server Actions, the recompile CLI and
 * unit tests drive the same code. Callers validate request input first
 * (validation.ts); this layer checks what needs state: the draft's source
 * paths, the gate (through the compiler's own `publish`), existing versions.
 */
import { canonicalTokenNames, type ColorMode, type DesignSystem, type DesignSystemStore } from '@ds/tokens';
import { compileDesignSystem, publish, type CompileResult } from '@ds/token-compiler';
import { DEFAULT_TENANT, tenantProblems, type Tenant, type TenantRegistry } from '../../tenants';
import type { FontStackId } from '../../studio/options';
import type { FontStore } from './fonts';
import { compileInputFor, mappingFor, mergePins, sourcePaths } from './inputs';
import type { FontRef, StudioDraft, StudioInput, StudioRepository, VersionRecord } from './repository';
import { DEFAULT_BUMP, nextVersion, sortVersionsDescending, type PublishBump } from './versions';

/** An expected failure with a message for the user (bad state, not a bug). */
export class StudioError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StudioError';
  }
}

export interface StudioDeps {
  store: DesignSystemStore;
  repository: StudioRepository;
  fonts: FontStore;
  /** Presets a draft may extend. */
  presets: readonly DesignSystem[];
  tenants: TenantRegistry;
  /** Called after a system's `current` pointer moved (publish, rollback, recompile). */
  onCurrentChanged?: (systemId: string) => void;
  now?: () => Date;
}

export interface DraftCompile {
  draft: StudioDraft;
  /** Compiled as the version a minor publish would get. */
  result: CompileResult;
}

export interface VersionRow {
  version: string;
  current: boolean;
  /** Absent for versions published outside the Studio. */
  record?: Pick<VersionRecord, 'publishedAt' | 'canonicalVersion' | 'reason'>;
}

const canonicalNames = new Set<string>(canonicalTokenNames);
const withoutTimestamp = ({ updatedAt: _, ...input }: StudioDraft): StudioInput => input;

export function createStudio({ store, repository, fonts, presets, tenants, onCurrentChanged, now = () => new Date() }: StudioDeps) {
  const compile = (tenant: Tenant, version: string, input: StudioInput) =>
    compileDesignSystem(compileInputFor(tenant, version, input), { presets });

  async function requireDraft(tenant: Tenant): Promise<StudioDraft> {
    const draft = await repository.getDraft(tenant.id);
    if (!draft) throw new StudioError('Start a draft first: pick a template, use the brand wizard or import a design system.');
    return draft;
  }

  const saveDraft = (tenant: Tenant, input: StudioInput) => repository.saveDraft(tenant.id, { ...input, updatedAt: now().toISOString() });

  async function compileAsNextVersion(tenant: Tenant, draft: StudioDraft): Promise<DraftCompile> {
    const version = nextVersion(await store.listVersions(tenant.id), DEFAULT_BUMP);
    return { draft, result: await compile(tenant, version, draft) };
  }

  return {
    /** The draft compiled as the next version, or undefined when there is no draft. */
    async compileDraft(tenant: Tenant): Promise<DraftCompile | undefined> {
      const draft = await repository.getDraft(tenant.id);
      return draft && compileAsNextVersion(tenant, draft);
    },

    /** Compiles an input without saving it (the seed wizard's live preview). */
    preview: (tenant: Tenant, input: StudioInput) => compile(tenant, '0.0.0', input),

    /** Replaces the draft's source. Pins and mapping belonged to the old source and are dropped; the font is kept. */
    async startDraft(tenant: Tenant, input: StudioInput): Promise<void> {
      const font = (await repository.getDraft(tenant.id))?.font;
      await saveDraft(tenant, { ...input, ...(font ? { font } : {}) });
    },

    /** Maps the draft's non-canonical source paths (`{ path: canonical name }`); unlisted paths stay unmapped. */
    async setMapping(tenant: Tenant, choices: Record<string, string>): Promise<void> {
      const draft = await requireDraft(tenant);
      const { other } = sourcePaths(draft.source);
      if (other.length === 0) throw new StudioError('This draft has no unmapped source tokens.');
      const targets = new Map<string, string>();
      for (const [path, canonical] of Object.entries(choices)) {
        if (!other.includes(path)) throw new StudioError(`"${path}" is not an unmapped token of this source.`);
        if (!canonicalNames.has(canonical)) throw new StudioError(`"${canonical}" is not a canonical token.`);
        const taken = targets.get(canonical);
        if (taken) throw new StudioError(`"${taken}" and "${path}" are both mapped to ${canonical}.`);
        targets.set(canonical, path);
      }
      await saveDraft(tenant, { ...withoutTimestamp(draft), mapping: mappingFor(draft.source, choices) });
    },

    /** Pins the compiler's joint fix plan: every patched value at once. */
    async applyAllFixes(tenant: Tenant): Promise<void> {
      const draft = await requireDraft(tenant);
      const { result } = await compileAsNextVersion(tenant, draft);
      const fix = result.report.fix;
      if (!fix) throw new StudioError('Every contrast pair already passes: there is nothing to fix.');
      await saveDraft(tenant, { ...withoutTimestamp(draft), pins: mergePins(draft.pins, fix.patches) });
    },

    /** Pins the suggestion for one failing pair. The value comes from the compiler, never from the request. */
    async applyFix(tenant: Tenant, pair: { mode: ColorMode; fg: string; bg: string }): Promise<void> {
      const draft = await requireDraft(tenant);
      const { result } = await compileAsNextVersion(tenant, draft);
      const suggestion = result.report.suggestions.find((s) => s.mode === pair.mode && s.fg === pair.fg && s.bg === pair.bg);
      if (!suggestion) throw new StudioError(`No suggested fix for ${pair.fg} on ${pair.bg} (${pair.mode}); it may already pass.`);
      await saveDraft(tenant, { ...withoutTimestamp(draft), pins: mergePins(draft.pins, { [pair.mode]: { [suggestion.token]: suggestion.suggested } }) });
    },

    /** Stores a validated WOFF2 file and makes it the draft's base font family. */
    async setFont(tenant: Tenant, font: { name: string; fallback: FontStackId; bytes: Uint8Array }): Promise<void> {
      const draft = await requireDraft(tenant);
      const sha256 = await fonts.put(tenant.id, font.bytes);
      const ref: FontRef = { name: font.name, sha256, fallback: font.fallback, attestedAt: now().toISOString() };
      await saveDraft(tenant, { ...withoutTimestamp(draft), font: ref });
    },

    /**
     * Publishes the draft as the next `bump` version through the compiler's gated
     * `publish` (throws `PublishBlockedError` when the gate fails), records its
     * input, and makes it the tenant's design system.
     */
    async publish(tenant: Tenant, bump: PublishBump): Promise<string> {
      const draft = await requireDraft(tenant);
      const version = nextVersion(await store.listVersions(tenant.id), bump);
      const input = withoutTimestamp(draft);
      const { system } = await publish(store, compileInputFor(tenant, version, input), { presets });
      await repository.saveVersion(tenant.id, {
        version,
        publishedAt: now().toISOString(),
        canonicalVersion: system!.manifest.canonicalVersion,
        reason: 'publish',
        input,
      });
      if (tenant.systemId !== tenant.id) {
        await repository.saveTenant({ ...tenant, systemId: tenant.id });
        tenants.invalidate();
      }
      onCurrentChanged?.(tenant.id);
      return version;
    },

    /** Points the tenant's design system at an already published version. */
    async rollback(tenant: Tenant, version: string): Promise<void> {
      if (!(await store.listVersions(tenant.id)).includes(version)) throw new StudioError(`${version} is not a published version.`);
      await store.setCurrent(tenant.id, version);
      onCurrentChanged?.(tenant.id);
    },

    /** Published versions, newest first, with the current one marked. */
    async versions(tenant: Tenant): Promise<VersionRow[]> {
      const [versions, current] = await Promise.all([store.listVersions(tenant.id), store.getCurrent(tenant.id)]);
      return Promise.all(
        sortVersionsDescending(versions).map(async (version) => {
          const record = await repository.getVersion(tenant.id, version);
          return {
            version,
            current: version === current,
            ...(record ? { record: { publishedAt: record.publishedAt, canonicalVersion: record.canonicalVersion, reason: record.reason } } : {}),
          };
        }),
      );
    },

    /** Registers a tenant host. It renders the platform default until its first publish. */
    async createTenant(fields: Pick<Tenant, 'id' | 'name' | 'host'>): Promise<Tenant> {
      const tenant: Tenant = { ...fields, systemId: DEFAULT_TENANT.systemId };
      const problem = Object.values(tenantProblems(tenant))[0];
      if (problem) throw new StudioError(problem);
      const all = await tenants.all();
      if (all.some((t) => t.id === tenant.id)) throw new StudioError(`A tenant with the id "${tenant.id}" already exists.`);
      if (all.some((t) => t.host === tenant.host)) throw new StudioError(`The host ${tenant.host} already belongs to a tenant.`);
      await repository.saveTenant(tenant);
      tenants.invalidate();
      return tenant;
    },
  };
}

export type Studio = ReturnType<typeof createStudio>;
