import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  assertValidDeriveRules,
  canonicalDomains,
  canonicalTokenNames,
  canonicalTokens,
  canonicalVersion,
  colorModes,
  contrastPairs,
  contrastRatio,
  cssVarName,
  deriveMissing,
  deriveRules,
  fixtureSystemId,
  parseArtifacts,
  parseFixtureSystemId,
  presetList,
  rootTokenNames,
  systemSelector,
  systemWithoutModeSelector,
  tenantList,
} from '../src/index';
import { builtInSystems, findSystem, presetTokens } from '../src/catalog';
import {
  assertCompleteCanonical,
  fluent2Adapter,
  material3Adapter,
  mergeDtcg,
  mixHex,
  type DtcgTree,
} from '../src/adapters';
import { FsDesignSystemStore } from '../src/store-fs';

const root = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const json = (rel: string) => JSON.parse(read(rel)) as DtcgTree;
const themeSource = (id: string, mode: string) =>
  mergeDtcg(json(`sources/${id}/base.tokens.json`), json(`sources/${id}/${mode}.tokens.json`));
const flatValues = (tree: DtcgTree, prefix = ''): Record<string, string> =>
  Object.entries(tree).reduce<Record<string, string>>((acc, [k, v]) => {
    if (k.startsWith('$') || typeof v !== 'object' || v === null) return acc;
    const path = prefix ? `${prefix}.${k}` : k;
    return '$value' in v ? { ...acc, [path]: String(v.$value) } : { ...acc, ...flatValues(v as DtcgTree, path) };
  }, {});

const presetIds = presetList.map((p) => p.id);
const systemModes = builtInSystems.flatMap((s) => colorModes.map((mode) => [s.manifest.id, mode] as const));

describe('canonical schema', () => {
  it('has unique names and covers every architecture domain', () => {
    expect(new Set(canonicalTokenNames).size).toBe(canonicalTokenNames.length);
    for (const domain of canonicalDomains) {
      expect(canonicalTokens.some((t) => t.domain === domain), domain).toBe(true);
    }
  });

  it('maps names to --ds-* CSS variables', () => {
    expect(cssVarName('color.brand.background-hover')).toBe('--ds-color-brand-background-hover');
    expect(cssVarName('font.size.300')).toBe('--ds-font-size-300');
  });

  it('is versioned, and every token is either derivable or a root token', () => {
    expect(canonicalVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(() => assertValidDeriveRules()).not.toThrow();
    expect(rootTokenNames.length + Object.keys(deriveRules).length).toBe(canonicalTokenNames.length);
  });

  it('tokens added after 1.0.0 are derivable, so older design systems keep compiling', () => {
    const later = canonicalTokens.filter((t) => t.since !== '1.0.0');
    expect(later.map((t) => t.name)).toEqual(
      expect.arrayContaining(['size.unit', 'color.status.success.border', 'color.status.warning.border']),
    );
    for (const t of later) expect(deriveRules, t.name).toHaveProperty([t.name]);
  });

  it('derive rules chain to a fixed point and never overwrite authored values', () => {
    const { tokens, derived } = deriveMissing({ 'radius.medium': '6px', 'radius.input': '2px' });
    expect(tokens['radius.control']).toBe('6px');
    expect(tokens['radius.input']).toBe('2px');
    expect(derived).toContain('radius.control');
    expect(derived).not.toContain('radius.input');
  });
});

describe('adapters', () => {
  it.each(colorModes)('material3 adapter produces the complete canonical set (%s)', (mode) => {
    const map = material3Adapter(themeSource('material3', mode));
    expect(Object.keys(map).sort()).toEqual([...canonicalTokenNames].sort());
    expect(map['color.brand.background']).toBe(mode === 'light' ? '#6750A4' : '#D0BCFF');
    expect(map['radius.control']).toBe('9999px');
    expect(map['size.input-height']).toBe('56px');
  });

  it.each(colorModes)('fluent2 adapter produces the complete canonical set (%s)', (mode) => {
    const map = fluent2Adapter(themeSource('fluent2', mode));
    expect(Object.keys(map).sort()).toEqual([...canonicalTokenNames].sort());
    expect(map['color.brand.background']).toBe(mode === 'light' ? '#0F6CBD' : '#115EA3');
    expect(map['radius.control']).toBe('4px');
    expect(map['size.unit']).toBe('4px');
  });

  it('adapters fail loudly when a source token is missing', () => {
    expect(() => material3Adapter(json('sources/material3/base.tokens.json'))).toThrow(/missing source token/);
  });

  it('contract check rejects incomplete tokens', () => {
    expect(() => assertCompleteCanonical({ 'color.brand.background': '#000000' }, 't')).toThrow(/Missing/);
  });

  it('mergeDtcg layers a mode file over a base file', () => {
    const merged = mergeDtcg(
      { a: { $type: 'color', x: { $value: '#000000' }, y: { $value: '#111111' } } },
      { a: { x: { $value: '#FFFFFF' } } },
    );
    expect(merged).toEqual({ a: { $type: 'color', x: { $value: '#FFFFFF' }, y: { $value: '#111111' } } });
  });

  it('mixHex composites Material state layers', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mixHex('#6750A4', '#FFFFFF', 0)).toBe('#6750A4');
  });
});

describe('design systems (frozen output format)', () => {
  it('builds every preset and every tenant over every preset', () => {
    const fixtures = tenantList.filter((t) => t.id !== 'platform');
    expect(builtInSystems).toHaveLength(presetIds.length * (1 + fixtures.length));
    for (const preset of presetIds) {
      for (const tenant of tenantList) expect(findSystem(fixtureSystemId(tenant.id, preset)), `${tenant.id}/${preset}`).toBeDefined();
    }
  });

  it.each(systemModes)('%s.%s is a complete canonical set', (id, mode) => {
    expect(Object.keys(findSystem(id)!.tokens[mode]).sort()).toEqual([...canonicalTokenNames].sort());
  });

  it.each(builtInSystems.map((s) => s.manifest.id))('%s tokens.css declares every variable for every mode', (id) => {
    const { version } = JSON.parse(read(`dist/ds/${id}/current.json`)) as { version: string };
    const css = read(`dist/ds/${id}/${version}/tokens.css`);
    for (const mode of colorModes) {
      expect(css).toContain(systemSelector(id, mode));
    }
    // No-JS / OS-following fallback: light for an element without data-ds-mode, dark under the media query.
    expect(css).toContain(`, ${systemWithoutModeSelector(id)} {`);
    expect(css).toMatch(new RegExp(`@media \\(prefers-color-scheme: dark\\) \\{\\s*${systemWithoutModeSelector(id).replace(/[[\]()]/g, '\\$&')} \\{`));
    expect(css).not.toContain('/*');
    for (const name of canonicalTokenNames) {
      expect(css.split(`${cssVarName(name)}:`).length - 1, name).toBe(colorModes.length + 1);
    }
  });

  it('artifacts round-trip and manifests record canonical version and origins', () => {
    const id = 'acme--fluent2';
    const { version } = JSON.parse(read(`dist/ds/${id}/current.json`)) as { version: string };
    const files = ['tokens.css', 'tokens.json', 'manifest.json'] as const;
    const artifacts = Object.fromEntries(files.map((f) => [f, read(`dist/ds/${id}/${version}/${f}`)]));
    const system = parseArtifacts(artifacts as never);
    expect(system).toEqual(findSystem(id));
    expect(system.manifest).toMatchObject({ id, extends: 'fluent2', canonicalVersion, modes: [...colorModes] });
  });

  it('presets are genuinely different in each mode', () => {
    for (const mode of colorModes) {
      const maps = presetIds.map((id) => presetTokens[id][mode]);
      for (const key of ['color.brand.background', 'radius.control', 'font.family.base'] as const) {
        expect(new Set(maps.map((m) => m[key])).size, `${mode} ${key}`).toBe(3);
      }
    }
  });

  it.each(presetIds)('%s dark differs from light only in colour and elevation', (id) => {
    const { light, dark } = presetTokens[id];
    const changed = canonicalTokenNames.filter((n) => light[n] !== dark[n]);
    expect(changed.length).toBeGreaterThan(10);
    for (const name of changed) expect(name, name).toMatch(/^(color\.|shadow\.)/);
    expect(dark['color.surface.canvas']).not.toBe(light['color.surface.canvas']);
  });

  it('fixture tenants author exactly their source overrides; the rest comes from the preset', () => {
    for (const tenant of tenantList.filter((t) => t.id !== 'platform')) {
      for (const mode of colorModes) {
        const source = flatValues(json(`tenants/${tenant.id}/${mode}.tokens.json`));
        for (const preset of presetIds) {
          const system = findSystem(fixtureSystemId(tenant.id, preset))!;
          const authored = Object.entries(system.manifest.origins[mode]).filter(([, o]) => o === 'authored').map(([n]) => n);
          expect(authored.sort()).toEqual(Object.keys(source).sort());
          expect(system.tokens[mode]).toEqual({ ...presetTokens[preset][mode], ...source });
        }
      }
    }
    const acme = findSystem('acme--default')!;
    expect(acme.tokens.dark['color.brand.foreground']).not.toBe(acme.tokens.light['color.brand.foreground']);
  });

  it('derive rules never override a value the base preset sets (authored > base > derived)', () => {
    // acme authors brand + focus only; Fluent's own radius.surface (medium, not large) and status borders survive.
    const acme = findSystem('acme--fluent2')!;
    expect(acme.tokens.light['radius.surface']).toBe(presetTokens.fluent2.light['radius.surface']);
    expect(Object.values(acme.manifest.origins.light)).not.toContain('derived');
    // Presets record derived gaps: Material has no success/warning border source.
    expect(findSystem('material3')!.manifest.origins.light['color.status.success.border']).toBe('derived');
  });

  it('tokens.json is byte-stable: keys follow the canonical schema order', () => {
    for (const system of builtInSystems) {
      for (const mode of colorModes) expect(Object.keys(system.tokens[mode])).toEqual(canonicalTokenNames);
    }
  });

  it('fixture ids round-trip', () => {
    expect(fixtureSystemId('platform', 'fluent2')).toBe('fluent2');
    expect(parseFixtureSystemId('acme--material3')).toEqual({ tenant: 'acme', preset: 'material3' });
    expect(parseFixtureSystemId('default')).toEqual({ tenant: 'platform', preset: 'default' });
  });
});

describe('DesignSystemStore (filesystem)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ds-store-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const store = new FsDesignSystemStore(dir, 'https://cdn.example/ds');
  const artifactsFor = (id: string, version: string, css = ':root{}') => ({
    'tokens.css': css,
    'tokens.json': '{}',
    'manifest.json': JSON.stringify({ id, version }),
  });
  const artifacts = artifactsFor('acme', '1.0.0');

  it('publishes immutable versions and moves the current pointer', async () => {
    await store.publishVersion('acme', '1.0.0', artifacts);
    await expect(store.publishVersion('acme', '1.0.0', artifacts)).rejects.toThrow(/immutable/);
    await store.publishVersion('acme', '1.0.1', artifactsFor('acme', '1.0.1', ':root{--x:1}'));
    await store.setCurrent('acme', '1.0.1');
    expect(await store.getCurrent('acme')).toBe('1.0.1');
    await store.setCurrent('acme', '1.0.0'); // rollback = move the pointer
    expect(await store.getCurrent('acme')).toBe('1.0.0');
    expect(await store.listVersions('acme')).toEqual(['1.0.0', '1.0.1']);
    expect(store.assetUrl('acme', '1.0.1', 'tokens.css')).toBe('https://cdn.example/ds/acme/1.0.1/tokens.css');
    expect((await store.getVersion('acme', '1.0.1'))?.['tokens.css']).toBe(':root{--x:1}');
  });

  it('refuses pointers to unpublished versions and unsafe ids or versions', async () => {
    await expect(store.setCurrent('acme', '9.9.9')).rejects.toThrow(/unpublished/);
    await expect(store.publishVersion('../etc', '1.0.0', artifacts)).rejects.toThrow(/Invalid design-system id/);
    await expect(store.publishVersion('acme', '../1', artifacts)).rejects.toThrow(/Invalid design-system version/);
    await expect(store.publishVersion('acme', '1.0.', artifacts)).rejects.toThrow(/Invalid design-system version/);
    await expect(store.publishVersion('nul', '1.0.0', artifacts)).rejects.toThrow(/Invalid design-system id/);
  });

  it('a rejected publish burns nothing: incomplete or mismatched artifacts leave the version free', async () => {
    const { 'manifest.json': _omit, ...incomplete } = artifactsFor('acme', '3.0.0');
    await expect(store.publishVersion('acme', '3.0.0', incomplete as never)).rejects.toThrow(/Missing artifact manifest.json/);
    await expect(store.publishVersion('acme', '3.0.0', artifactsFor('acme', '9.9.9'))).rejects.toThrow(/describes acme@9.9.9/);
    expect(await store.getVersion('acme', '3.0.0')).toBeUndefined();
    await store.publishVersion('acme', '3.0.0', artifactsFor('acme', '3.0.0'));
    expect(await store.listVersions('acme')).toContain('3.0.0');
  });

  it('keeps drafts separate and builds asset URLs', async () => {
    await store.saveDraft('acme', artifacts);
    expect(await store.getDraft('acme')).toEqual(artifacts);
    expect(await store.getVersion('acme', '2.0.0')).toBeUndefined();
    expect(store.assetUrl('acme', '1.0.0', 'tokens.css')).toBe('https://cdn.example/ds/acme/1.0.0/tokens.css');
  });
});

/**
 * Known contrast shortfalls inherited verbatim from a vendor's official palette.
 * We keep vendor fidelity rather than silently altering values; each entry is
 * a documented, reviewable exception with its measured ratio, and it only
 * applies while the value still comes from the unmodified preset.
 */
const vendorExceptions: Record<string, { ratio: number; reason: string }> = {
  // Fluent 2 webDarkTheme: colorStatusDangerForeground1 (cranberry tint30 #DC626D)
  // on colorNeutralBackground1 (#292929) measures 4.16:1 in Fluent itself.
  'fluent2/dark/color.status.danger.foreground/color.surface.card': { ratio: 4.16, reason: 'Fluent 2 official dark palette' },
};

describe('WCAG AA contrast for every design system × mode', () => {
  it.each(systemModes)('%s / %s', (id, mode) => {
    const system = findSystem(id)!;
    const preset = system.manifest.extends ?? id;
    const tokens = system.tokens[mode] as Record<string, string>;
    const failures = contrastPairs
      .map((p) => ({ ...p, ratio: contrastRatio(tokens[p.fg], tokens[p.bg]) }))
      .filter((p) => {
        const exception = vendorExceptions[`${preset}/${mode}/${p.fg}/${p.bg}`];
        // Presets own their values; a tenant system only inherits the exception for values still taken from the base.
        const unmodified = !system.manifest.extends || [p.fg, p.bg].every((n) => system.manifest.origins[mode][n as never] === 'base');
        // An exception only covers the exact documented ratio on preset values; any regression still fails.
        return p.ratio < p.min && !(exception && unmodified && p.ratio >= exception.ratio - 0.01);
      })
      .map((p) => `${p.fg} on ${p.bg}: ${p.ratio.toFixed(2)} < ${p.min}`);
    expect(failures).toEqual([]);
  });
});
