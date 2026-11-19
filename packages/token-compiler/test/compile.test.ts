import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { canonicalToDtcg } from '@ds/tokens/adapters';
import { FsDesignSystemStore } from '@ds/tokens/store';
import { contrastRatio, presetList, type CanonicalTokenMap } from '@ds/tokens';
import { colorRoles, compileDesignSystem, importPreset, mcuSpecVersion, publish, PublishBlockedError, type CompileInput, type DtcgDocument } from '../src';
import { presetById, presets, presetSource, staticArtifacts } from './fixtures';

const compile = (input: CompileInput) => compileDesignSystem(input, { presets });
const dtcg = (map: Partial<CanonicalTokenMap>) => canonicalToDtcg(map, { descriptions: false }) as DtcgDocument;
const meta = { id: 'tenant', label: 'Tenant', version: '1.0.0' };

describe('compiler output for the presets is byte-equal to the static build', () => {
  it.each(presetList.map((p) => [p.id, p.label]))('%s', async (id, label) => {
    const { version, artifacts } = staticArtifacts(id);
    const result = await compile({ id, label, version, source: { format: 'preset', preset: id, modes: presetSource(id) } });
    expect(result.report.errors).toEqual([]);
    expect(result.report.passed).toBe(true);
    expect(result.artifacts).toEqual(artifacts);
  });
});

describe('preset importer', () => {
  it('runs the vendor adapter per mode and turns its failures into diagnostics', () => {
    const light = importPreset('material3', { light: presetSource('material3').light });
    expect(light.errors).toEqual([]);
    expect(light.modes.light!['color.brand.background']).toEqual({ value: '#6750A4', source: 'material3:color.brand.background' });
    expect(light.modes.dark).toBeUndefined();
    const broken = importPreset('material3', { light: [{ md: { sys: {} } }] });
    expect(broken.errors[0]).toMatchObject({ token: 'material3', mode: 'light', reason: expect.stringMatching(/missing source token/) });
    expect(importPreset('carbon', {}).errors[0].reason).toMatch(/no preset adapter "carbon"/);
  });

  it('a tenant-edited vendor source is sanitized like any other import', async () => {
    const [base, mode] = presetSource('fluent2').light;
    const edited = structuredClone(mode) as { fluent: { color: Record<string, { $value: string }> } };
    edited.fluent.color.colorBrandBackground.$value = 'expression(alert(1))';
    const result = await compile({ ...meta, source: { format: 'preset', preset: 'fluent2', modes: { light: [base, edited as DtcgDocument] } } });
    expect(result.report.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ token: 'color.brand.background', reason: 'expression() is not allowed (from fluent2:color.brand.background)' })]),
    );
  });
});

describe('compileDesignSystem', () => {
  it('fills a partial system from its extends preset and records origins and provenance', async () => {
    const result = await compile({
      ...meta,
      extends: 'fluent2',
      source: { format: 'dtcg', modes: { light: dtcg({ 'color.brand.background': '#C2410C', 'radius.medium': '6px' }) } },
    });
    const { system, report } = result;
    expect(report.errors).toEqual([]);
    expect(system!.manifest).toMatchObject({ id: 'tenant', extends: 'fluent2', version: '1.0.0' });
    const { origins, generators } = system!.manifest;
    expect(origins.light['color.brand.background']).toBe('authored');
    // Mode-independent tokens of a light-only source are authored in dark too.
    expect(origins.dark['radius.medium']).toBe('authored');
    expect(system!.tokens.dark['radius.medium']).toBe('6px');
    // Dark is generated from light; hover/pressed are generated from the authored fill.
    expect(origins.dark['color.brand.background']).toBe('generated');
    expect(origins.light['color.brand.background-hover']).toBe('generated');
    expect(generators!.light!['color.brand.background-hover']).toMatchObject({ rule: 'brand-state', mcuSpecVersion });
    expect(origins.light['font.family.base']).toBe('base');
    expect(system!.tokens.light['font.family.base']).toBe(presetById('fluent2').tokens.light['font.family.base']);
    expect(report.provenance.light.authored).toBe(2);
    expect(report.provenance.light.generated).toBe(2);
    expect(report.mcuSpecVersion).toBe(mcuSpecVersion);
  });

  it('generates dark from an authored light set (hue and chroma kept, tone mapped to the dark role)', async () => {
    const light = { ...presetById('default').tokens.light, 'color.brand.background': '#7C3AED' };
    const result = await compile({ ...meta, source: { format: 'dtcg', modes: { light: dtcg(light) } } });
    expect(result.report.errors).toEqual([]);
    const { tokens, origins, generators } = { ...result.system!, ...result.system!.manifest };
    for (const name of Object.keys(colorRoles)) {
      expect(origins.dark[name as keyof typeof origins.dark], name).toBe('generated');
      expect(generators!.dark![name as keyof typeof origins.dark]).toMatchObject({ rule: 'dark-from-light', inputs: { source: name, light: light[name as keyof typeof light] } });
    }
    expect(tokens.dark['color.surface.card']).not.toBe(tokens.light['color.surface.card']);
    expect(contrastRatio(tokens.dark['color.foreground.1'], tokens.dark['color.surface.card'])).toBeGreaterThan(7);
    expect(result.report.passed).toBe(true);
  });

  it('authored values survive regeneration', async () => {
    const authoredDark = { 'color.brand.foreground': '#FDBA74', 'color.brand.background-hover': '#9A3412' };
    const input = (brand: string): CompileInput => ({
      ...meta,
      extends: 'default',
      source: { format: 'dtcg', modes: { light: dtcg({ 'color.brand.background': brand, 'color.brand.foreground': brand }), dark: dtcg(authoredDark) } },
      generate: { darkFromLight: true },
    });
    const first = (await compile(input('#C2410C'))).system!;
    const second = (await compile(input('#1D4ED8'))).system!;
    for (const system of [first, second]) {
      for (const [name, value] of Object.entries(authoredDark)) {
        expect(system.tokens.dark[name as keyof CanonicalTokenMap]).toBe(value);
        expect(system.manifest.origins.dark[name as keyof CanonicalTokenMap]).toBe('authored');
        expect(system.manifest.generators?.dark?.[name as keyof CanonicalTokenMap]).toBeUndefined();
      }
    }
    // Regeneration did rewrite the generated values.
    expect(second.tokens.dark['color.brand.background']).not.toBe(first.tokens.dark['color.brand.background']);
    expect(second.tokens.dark['color.brand.background-pressed']).not.toBe(first.tokens.dark['color.brand.background-pressed']);
  });

  it('compiles brand basics into a complete system that passes the gate', async () => {
    const result = await compile({
      ...meta,
      extends: 'default',
      source: { format: 'seed', seed: { primary: 'oklch(0.55 0.2 260)', fontFamily: "'IBM Plex Sans', sans-serif", corner: 'pill', density: 'compact' } },
    });
    expect(result.report.errors).toEqual([]);
    expect(result.report.passed).toBe(true);
    expect(result.system!.tokens.light).toMatchObject({ 'radius.control': '9999px', 'size.unit': '4px', 'font.family.base': "'IBM Plex Sans', sans-serif" });
    expect(result.artifacts!['tokens.css']).toContain('[data-ds-system="tenant"][data-ds-mode="dark"]');
  });

  it('reports sanitizer, type and completeness errors specifically', async () => {
    const result = await compile({
      ...meta,
      source: {
        format: 'dtcg',
        modes: { light: { color: { brand: { background: { $type: 'color', $value: 'url(https://evil.example/x)' } } }, radius: { medium: { $type: 'color', $value: '#FFFFFF' } } } },
      },
    });
    expect(result.system).toBeUndefined();
    expect(result.report.passed).toBe(false);
    expect(result.report.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ token: 'color.brand.background', mode: 'light', value: 'url(https://evil.example/x)', reason: expect.stringMatching(/url\(\) is not allowed/) }),
        expect.objectContaining({ token: 'radius.medium', reason: expect.stringMatching(/\$type "color" does not match canonical type "dimension"/) }),
        expect.objectContaining({ token: 'font.size.300', mode: 'dark', reason: expect.stringMatching(/^missing/) }),
      ]),
    );
  });

  it('rejects rem, invalid ids and unknown presets', async () => {
    const result = await compile({
      id: '../evil',
      label: 'x',
      version: '1',
      extends: 'bootstrap',
      source: { format: 'dtcg', modes: { light: dtcg({ 'radius.medium': '0.5rem' }) } },
    });
    const tokens = result.report.errors.map((e) => e.token);
    expect(tokens).toEqual(expect.arrayContaining(['id', 'version', 'extends', 'radius.medium']));
    expect(result.report.errors.find((e) => e.token === 'radius.medium')!.reason).toMatch(/only px lengths are allowed: rem/);
  });

  it('suggests the nearest passing tone for a failing pair, and the suggestion passes', async () => {
    const result = await compile({
      ...meta,
      extends: 'default',
      source: { format: 'dtcg', modes: { light: dtcg({ 'color.brand.foreground': '#7DD3FC' }), dark: dtcg({}) } },
    });
    expect(result.report.passed).toBe(false);
    expect(result.report.errors).toEqual([]);
    const failure = result.report.contrast.find((r) => !r.pass)!;
    expect(failure).toMatchObject({ fg: 'color.brand.foreground', bg: 'color.surface.card', mode: 'light' });
    const [suggestion] = result.report.suggestions;
    expect(suggestion).toMatchObject({ token: 'color.brand.foreground', current: '#7DD3FC', mode: 'light' });
    expect(suggestion.suggestedRatio).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(suggestion.suggested, result.system!.tokens.light['color.surface.card'])).toBeGreaterThanOrEqual(4.5);
    expect(suggestion.tone.to).toBeLessThan(suggestion.tone.from);
  });

  it('vendor exceptions apply to unmodified preset values only', async () => {
    // Fluent's dark danger text passes on the preset and on a tenant that leaves it alone…
    const untouched = await compile({ ...meta, extends: 'fluent2', source: { format: 'dtcg', modes: { light: dtcg({}), dark: dtcg({}) } } });
    expect(untouched.report.passed).toBe(true);
    // …but a tenant that authors the same value owns it, and gets a suggestion.
    const value = presetById('fluent2').tokens.dark['color.status.danger.foreground'];
    const authored = await compile({
      ...meta,
      extends: 'fluent2',
      source: { format: 'dtcg', modes: { light: dtcg({}), dark: dtcg({ 'color.status.danger.foreground': value }) } },
    });
    expect(authored.report.passed).toBe(false);
    expect(authored.report.suggestions[0]).toMatchObject({ token: 'color.status.danger.foreground', mode: 'dark' });
  });
});

describe('publish', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ds-compiler-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const store = new FsDesignSystemStore(dir);

  it('is blocked when the gate fails, and nothing is written', async () => {
    const failing = await compile({
      ...meta,
      extends: 'default',
      source: { format: 'dtcg', modes: { light: dtcg({ 'color.foreground.1': '#EEEEEE' }), dark: dtcg({}) } },
    });
    await expect(publish(store, failing)).rejects.toBeInstanceOf(PublishBlockedError);
    await expect(publish(store, failing)).rejects.toThrow(/publish blocked: 0 error\(s\), [1-9]\d* contrast failure/);
    expect(await store.listVersions('tenant')).toEqual([]);
  });

  it('publishes a passing version and points current at it', async () => {
    const passing = await compile({ ...meta, extends: 'default', source: { format: 'dtcg', modes: { light: dtcg({}), dark: dtcg({}) } } });
    await publish(store, passing);
    expect(await store.getCurrent('tenant')).toBe('1.0.0');
    expect(await store.getVersion('tenant', '1.0.0')).toEqual(passing.artifacts);
  });
});
