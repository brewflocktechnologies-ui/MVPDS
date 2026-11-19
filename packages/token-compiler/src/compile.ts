/**
 * compileDesignSystem: tenant input → complete, gated design system in the frozen format.
 *
 *   import (importers/) → sanitize + type check (values/sanitize.ts)
 *   → generate (seed / dark-from-light / brand-state) → layer: authored > generated > base > derived
 *   → completeness → assemble + emit (`@ds/tokens/compile`, the static build's own code)
 *   → contrast gate with suggestions (gate.ts)
 *
 * The publish gate passes only with no errors (steps 1–3) and no contrast failure (step 4).
 */
import {
  assertValidSystemId,
  assertValidVersion,
  canonicalTokens,
  colorModes,
  type CanonicalTokenName,
  type ColorMode,
  type ContrastResult,
  type DesignSystem,
  type DesignSystemArtifacts,
  type DesignSystemStore,
  type GeneratorProvenance,
  type TokenOrigin,
} from '@ds/tokens';
import { artifactsFor, assembleSystem, missingTokens, modeRecord, type ModeLayers } from '@ds/tokens/compile';
import { contrastGate, type Suggestion } from './gate';
import { generateBrandStates, generateDarkFromLight, generateFromSeed, type GeneratedMode } from './generate/generator';
import { mcuSpecVersion } from './generate/palette';
import { importSource, type ImportInput, type ImportResult, type Issue, type TokenMapping } from './importers';
import { sanitizeValue } from './values/sanitize';

export interface CompileInput {
  id: string;
  label: string;
  version: string;
  /** Preset whose values fill what the source does not provide. */
  extends?: string;
  source: ImportInput;
  /** DTCG sources: `{ canonical name: source path }`. */
  mapping?: TokenMapping;
  generate?: {
    /** Generate every dark colour not authored in dark from its light value. Default: when the source has no dark mode. */
    darkFromLight?: boolean;
  };
}

export interface CompileOptions {
  /** Presets that `extends` may name (e.g. the built-ins from `@ds/tokens/catalog`). */
  presets: readonly DesignSystem[];
}

export interface CompileReport {
  /** The publish gate: no errors and every contrast pair passes. */
  passed: boolean;
  errors: Issue[];
  warnings: Issue[];
  /** Source tokens with no canonical slot. */
  unmapped: string[];
  contrast: ContrastResult[];
  suggestions: Suggestion[];
  /** Per mode, how many tokens came from each origin. */
  provenance: Record<ColorMode, Record<TokenOrigin, number>>;
  mcuSpecVersion: string;
}

export interface CompileResult {
  /** Absent when the input cannot produce a complete system (invalid id/version, missing tokens). */
  system?: DesignSystem;
  artifacts?: DesignSystemArtifacts;
  report: CompileReport;
}

type ModeValues = Record<string, string>;

const definitions = new Map<string, (typeof canonicalTokens)[number]>(canonicalTokens.map((d) => [d.name, d]));
/** Colour and elevation vary by mode; everything else is shared between modes. */
const isModeDependent = (name: string) => ['color', 'shadow'].includes(definitions.get(name)?.type ?? '');

/** Gate steps 1–2: allow-list and type/unit check every imported value against its canonical type. */
function sanitizeImport(imported: ImportResult, errors: Issue[]): Partial<Record<ColorMode, ModeValues>> {
  const authored: Partial<Record<ColorMode, ModeValues>> = {};
  for (const mode of colorModes) {
    const tokens = imported.modes[mode];
    if (!tokens) continue;
    const values: ModeValues = {};
    for (const [name, token] of Object.entries(tokens)) {
      const def = definitions.get(name);
      const issue = (reason: string) => errors.push({ token: name, value: String(token.value), mode, reason: `${reason} (from ${token.source})` });
      if (!def) issue('not a canonical token');
      else if (token.sourceType && token.sourceType !== def.type) issue(`source $type "${token.sourceType}" does not match canonical type "${def.type}"`);
      else {
        const sanitized = sanitizeValue(def.type, token.value);
        if (sanitized.ok) values[name] = sanitized.value;
        else issue(sanitized.reason);
      }
    }
    authored[mode] = values;
  }
  // A single-mode source still authors the mode-independent tokens (type, spacing, radius…) of both modes.
  const present = colorModes.filter((m) => authored[m]);
  if (present.length === 1) {
    const shared = Object.fromEntries(Object.entries(authored[present[0]]!).filter(([n]) => !isModeDependent(n)));
    for (const mode of colorModes) authored[mode] ??= shared;
  }
  return authored;
}

/** Generated layers per mode (never for authored tokens) and their provenance. */
function generate(
  input: CompileInput,
  imported: ImportResult,
  authored: Record<ColorMode, ModeValues>,
  base: Record<ColorMode, ModeValues> | undefined,
  errors: Issue[],
): Record<ColorMode, GeneratedMode> {
  const layers = modeRecord((): GeneratedMode => ({}));
  if (input.source.format === 'seed') {
    const seeded = generateFromSeed(input.source.seed);
    errors.push(...seeded.errors);
    for (const mode of colorModes) Object.assign(layers[mode], seeded.modes[mode]);
  }
  const darkFromLight = input.generate?.darkFromLight ?? (input.source.format !== 'seed' && imported.modes.dark === undefined);
  // Light first: dark-from-light maps light's authored AND generated values.
  for (const mode of colorModes) {
    if (mode === 'dark' && darkFromLight) {
      const light = { ...Object.fromEntries(Object.entries(layers.light).map(([n, g]) => [n, g!.value])), ...authored.light };
      Object.assign(layers.dark, generateDarkFromLight(light));
    }
    const fill = authored[mode]['color.brand.background'];
    const onBrand =
      authored[mode]['color.foreground.on-brand'] ?? layers[mode]['color.foreground.on-brand']?.value ?? base?.[mode]['color.foreground.on-brand'];
    if (fill && onBrand) Object.assign(layers[mode], generateBrandStates(fill, onBrand));
    for (const name of Object.keys(authored[mode])) delete layers[mode][name as CanonicalTokenName];
  }
  return layers;
}

function provenanceSummary(system: DesignSystem): CompileReport['provenance'] {
  return modeRecord((mode) => {
    const counts: Record<TokenOrigin, number> = { authored: 0, generated: 0, base: 0, derived: 0 };
    for (const origin of Object.values(system.manifest.origins[mode])) counts[origin]++;
    return counts;
  });
}

function validateMeta(input: CompileInput, presets: readonly DesignSystem[], errors: Issue[]): DesignSystem | undefined {
  for (const [token, check] of [['id', () => assertValidSystemId(input.id)], ['version', () => assertValidVersion(input.version)]] as const) {
    try {
      check();
    } catch (err) {
      errors.push({ token, value: String(input[token]), reason: (err as Error).message });
    }
  }
  if (input.extends === undefined) return undefined;
  const preset = presets.find((p) => p.manifest.id === input.extends && !p.manifest.extends);
  if (!preset) errors.push({ token: 'extends', value: input.extends, reason: `no preset "${input.extends}"` });
  return preset;
}

export async function compileDesignSystem(input: CompileInput, { presets }: CompileOptions): Promise<CompileResult> {
  const errors: Issue[] = [];
  const preset = validateMeta(input, presets, errors);
  const metaValid = errors.length === 0;
  const imported = importSource(input.source, input.mapping);
  errors.push(...imported.errors);

  const sanitized = sanitizeImport(imported, errors);
  const authored = modeRecord((m) => sanitized[m] ?? {});
  const base = preset?.tokens as Record<ColorMode, ModeValues> | undefined;
  const generated = generate(input, imported, authored, base, errors);
  const layers = modeRecord(
    (m): ModeLayers => ({
      authored: authored[m],
      generated: Object.fromEntries(Object.entries(generated[m]).map(([n, g]) => [n, g!.value])),
      ...(preset ? { base: preset.tokens[m] } : {}),
    }),
  );
  const missing = colorModes.flatMap((mode) => missingTokens(layers[mode]).map((token) => ({ mode, token })));
  for (const { mode, token } of missing) {
    errors.push({ token, mode, reason: 'missing: not authored, generated, derivable or in the extends preset' });
  }

  const report: CompileReport = {
    passed: false,
    errors,
    warnings: imported.warnings,
    unmapped: imported.unmapped,
    contrast: [],
    suggestions: [],
    provenance: modeRecord(() => ({ authored: 0, generated: 0, base: 0, derived: 0 })),
    mcuSpecVersion,
  };
  if (!metaValid || missing.length) return { report };

  const generators = modeRecord((m) =>
    Object.fromEntries(Object.entries(generated[m]).map(([n, g]) => [n, g!.provenance])) as Partial<Record<CanonicalTokenName, GeneratorProvenance>>,
  );
  const meta = { id: input.id, label: input.label, version: input.version, ...(preset ? { extends: preset.manifest.id } : {}), generators };
  const system = assembleSystem(meta, layers);
  const gate = contrastGate(system);
  Object.assign(report, {
    passed: errors.length === 0 && gate.passed,
    contrast: gate.results,
    suggestions: gate.suggestions,
    provenance: provenanceSummary(system),
  });
  return { system, artifacts: await artifactsFor(system), report };
}

/** Thrown by `publish` when the gate has not passed; carries the report. */
export class PublishBlockedError extends Error {
  constructor(readonly report: CompileReport) {
    const failures = report.contrast.filter((r) => !r.pass).length;
    super(`publish blocked: ${report.errors.length} error(s), ${failures} contrast failure(s)`);
    this.name = 'PublishBlockedError';
  }
}

/** Publishes a compiled version and points `current` at it, only if the gate passed. */
export async function publish(store: DesignSystemStore, result: CompileResult): Promise<void> {
  const { system, artifacts, report } = result;
  if (!report.passed || !system || !artifacts) throw new PublishBlockedError(report);
  await store.publishVersion(system.manifest.id, system.manifest.version, artifacts);
  await store.setCurrent(system.manifest.id, system.manifest.version);
}
