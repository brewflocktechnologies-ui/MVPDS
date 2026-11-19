/**
 * Design systems: the unit the platform compiles, stores and serves.
 *
 * A design system is a COMPLETE canonical token set for every colour mode, so
 * the runtime never layers anything: one attribute, `data-ds-system`, selects
 * it and `data-ds-mode` selects the mode. Presets (Default, Material 3,
 * Fluent 2) are design systems; so is every tenant's published version.
 *
 * Frozen output format (proposal 001 §2.3). Each version is three files:
 *   tokens.css     all modes, scoped [data-ds-system="<id>"][data-ds-mode="<mode>"].
 *                  An element with data-ds-system but no data-ds-mode follows the OS
 *                  (light, or dark under prefers-color-scheme: dark), so `system` mode
 *                  works without JavaScript. The `default` system's light block also
 *                  matches :root, so an unattributed page is still themed.
 *   tokens.json    { "<mode>": { "<canonical name>": "<value>" } }, canonical order
 *   manifest.json  DesignSystemManifest
 * stored at /ds/<id>/<version>/, with /ds/<id>/current.json → { "version": … }.
 * Token order follows the canonical schema, so output is byte-stable.
 *
 * Browser-safe: no Node imports here (the filesystem store is `@ds/tokens/store`).
 */
import type { CanonicalTokenMap, CanonicalTokenName, ColorMode } from './canonical';
import type { ContrastSummary } from './contrast';

export const SYSTEM_ATTRIBUTE = 'data-ds-system';
export const MODE_ATTRIBUTE = 'data-ds-mode';

/** Where a resolved value came from, in precedence order (highest first). */
export type TokenOrigin = 'authored' | 'generated' | 'derived' | 'base';

/** How a `generated` token was produced, so regeneration is reproducible. */
export interface GeneratorProvenance {
  /** Generator rule id, e.g. `seed-role` or `dark-from-light`. */
  rule: string;
  /** The inputs the rule read (seed colours, source token, palette hue/chroma, tone). */
  inputs: Record<string, string | number>;
  /** `@material/material-color-utilities` spec version the HCT maths followed. */
  mcuSpecVersion: string;
}

export interface DesignSystemManifest {
  /** Lowercase, digits and dashes: safe as a path segment and an attribute value. */
  id: string;
  label: string;
  version: string;
  canonicalVersion: string;
  /** Preset whose values fill tokens the system does not author. Absent for presets. */
  extends?: string;
  modes: ColorMode[];
  /** Per mode, per token: where the value came from. */
  origins: Record<ColorMode, Record<CanonicalTokenName, TokenOrigin>>;
  /** Per mode, provenance of every `generated` token. Absent when nothing was generated. */
  generators?: Partial<Record<ColorMode, Partial<Record<CanonicalTokenName, GeneratorProvenance>>>>;
  /** Per mode, the WCAG contrast report at compile time (proposal 001 §2.3). */
  contrast?: Record<ColorMode, ContrastSummary>;
}

export interface DesignSystem {
  manifest: DesignSystemManifest;
  tokens: Record<ColorMode, CanonicalTokenMap>;
}

/** The three files of one design-system version. */
export interface DesignSystemArtifacts {
  'tokens.css': string;
  'tokens.json': string;
  'manifest.json': string;
}

export const artifactNames = ['tokens.css', 'tokens.json', 'manifest.json'] as const;
export type ArtifactName = (typeof artifactNames)[number];

/**
 * Storage for design-system drafts and immutable published versions.
 * The vendor (database, object storage, CDN) is deferred; Phase 0b ships a
 * filesystem implementation (`@ds/tokens/store`).
 */
export interface DesignSystemStore {
  saveDraft(id: string, artifacts: DesignSystemArtifacts): Promise<void>;
  getDraft(id: string): Promise<DesignSystemArtifacts | undefined>;
  /** Writes an immutable version. Throws if that version already exists. */
  publishVersion(id: string, version: string, artifacts: DesignSystemArtifacts): Promise<void>;
  getVersion(id: string, version: string): Promise<DesignSystemArtifacts | undefined>;
  listVersions(id: string): Promise<string[]>;
  /** The version `/ds/<id>/current.json` points at (short-TTL pointer; rollback moves it). */
  getCurrent(id: string): Promise<string | undefined>;
  setCurrent(id: string, version: string): Promise<void>;
  /** Public URL of an artifact, e.g. `/ds/acme/2026.11.3/tokens.css`. */
  assetUrl(id: string, version: string, file: ArtifactName): string;
}

// Lowercase only, ends alphanumeric. `--` is allowed: fixture ids are `<tenant>--<preset>`.
const ID_PATTERN = /^[a-z0-9]+(?:-{1,2}[a-z0-9]+)*$/;
// Strict semver with an optional lowercase prerelease; never ends in a dot.
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9a-z]+(?:\.[0-9a-z]+)*)?$/;
// Windows reserves these names in every directory.
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;

export function assertValidSystemId(id: string): void {
  if (!ID_PATTERN.test(id) || RESERVED.test(id) || id.length > 64) {
    throw new Error(`Invalid design-system id "${id}" (lowercase letters, digits and dashes, max 64)`);
  }
}

export function assertValidVersion(version: string): void {
  if (!VERSION_PATTERN.test(version)) throw new Error(`Invalid design-system version "${version}" (use semver, e.g. 2026.11.3)`);
}

/** `[data-ds-system="acme"][data-ds-mode="dark"]` */
export function systemSelector(id: string, mode: ColorMode): string {
  assertValidSystemId(id);
  return `[${SYSTEM_ATTRIBUTE}="${id}"][${MODE_ATTRIBUTE}="${mode}"]`;
}

/** `[data-ds-system="acme"]:not([data-ds-mode])`: a system whose mode follows the OS without JavaScript. */
export function systemWithoutModeSelector(id: string): string {
  assertValidSystemId(id);
  return `[${SYSTEM_ATTRIBUTE}="${id}"]:not([${MODE_ATTRIBUTE}])`;
}

/** Fixture systems compile a tenant over a preset. `platform` has no overrides, so it is the preset itself. */
export function fixtureSystemId(tenant: string, preset: string): string {
  return tenant === 'platform' ? preset : `${tenant}--${preset}`;
}

export function parseFixtureSystemId(id: string): { tenant: string; preset: string } {
  const at = id.indexOf('--');
  return at === -1 ? { tenant: 'platform', preset: id } : { tenant: id.slice(0, at), preset: id.slice(at + 2) };
}

export function parseArtifacts(artifacts: DesignSystemArtifacts): DesignSystem {
  return {
    manifest: JSON.parse(artifacts['manifest.json']) as DesignSystemManifest,
    tokens: JSON.parse(artifacts['tokens.json']) as Record<ColorMode, CanonicalTokenMap>,
  };
}
