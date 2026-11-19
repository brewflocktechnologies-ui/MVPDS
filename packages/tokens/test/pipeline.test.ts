import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canonicalDomains,
  canonicalTokenNames,
  canonicalTokens,
  colorModes,
  contrastPairs,
  contrastRatio,
  cssVarName,
  tenantList,
  tenantOverrides,
  themeList,
  themeTokens,
} from '../src/index';
import {
  assertCompleteCanonical,
  fluent2Adapter,
  material3Adapter,
  mergeDtcg,
  mixHex,
  type DtcgTree,
} from '../src/adapters';

const root = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const json = (rel: string) => JSON.parse(read(rel)) as DtcgTree;
const themeSource = (id: string, mode: string) =>
  mergeDtcg(json(`sources/${id}/base.tokens.json`), json(`sources/${id}/${mode}.tokens.json`));

const themeIdsList = themeList.map((t) => t.id);
const matrix = themeIdsList.flatMap((theme) => colorModes.map((mode) => [theme, mode] as const));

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

describe('Style Dictionary output', () => {
  it.each(matrix)('%s.%s theme JSON is complete', (id, mode) => {
    expect(Object.keys(themeTokens[id][mode]).sort()).toEqual([...canonicalTokenNames].sort());
  });

  it.each(matrix)('%s.%s theme CSS declares every canonical variable under a mode selector', (id, mode) => {
    const css = read(`dist/css/${id}.${mode}.css`);
    expect(css).toContain(`[data-ds-theme="${id}"][data-ds-mode="${mode}"]`);
    for (const name of canonicalTokenNames) expect(css).toContain(`${cssVarName(name)}:`);
  });

  it('themes are genuinely different in each mode', () => {
    for (const mode of colorModes) {
      const maps = themeIdsList.map((id) => themeTokens[id][mode]);
      for (const key of ['color.brand.background', 'radius.control', 'font.family.base'] as const) {
        expect(new Set(maps.map((m) => m[key])).size, `${mode} ${key}`).toBe(3);
      }
    }
  });

  it.each(themeIdsList)('%s dark differs from light only in colour and elevation', (id) => {
    const { light, dark } = themeTokens[id];
    const changed = canonicalTokenNames.filter((n) => light[n] !== dark[n]);
    expect(changed.length).toBeGreaterThan(10);
    for (const name of changed) expect(name, name).toMatch(/^(color\.|shadow\.)/);
    expect(dark['color.surface.canvas']).not.toBe(light['color.surface.canvas']);
  });

  it('tenants define overrides for every mode, using canonical names only', () => {
    expect(Object.keys(tenantOverrides.platform.light)).toHaveLength(0);
    expect(Object.keys(tenantOverrides.platform.dark)).toHaveLength(0);
    for (const t of tenantList) {
      for (const mode of colorModes) {
        for (const key of Object.keys(tenantOverrides[t.id][mode])) expect(canonicalTokenNames).toContain(key);
      }
      expect(Object.keys(tenantOverrides[t.id].light).sort()).toEqual(Object.keys(tenantOverrides[t.id].dark).sort());
    }
    expect(tenantOverrides.acme.dark['color.brand.foreground']).not.toBe(tenantOverrides.acme.light['color.brand.foreground']);
  });
});

/**
 * Known contrast shortfalls inherited verbatim from a vendor's official palette.
 * We keep vendor fidelity rather than silently altering values; each entry is
 * a documented, reviewable exception with its measured ratio.
 */
const vendorExceptions: Record<string, { ratio: number; reason: string }> = {
  // Fluent 2 webDarkTheme: colorStatusDangerForeground1 (cranberry tint30 #DC626D)
  // on colorNeutralBackground1 (#292929) measures 4.16:1 in Fluent itself.
  'fluent2/dark/color.status.danger.foreground/color.surface.card': { ratio: 4.16, reason: 'Fluent 2 official dark palette' },
};

describe('WCAG AA contrast for every theme × mode × tenant', () => {
  const cases = matrix.flatMap(([theme, mode]) => tenantList.map((t) => [theme, mode, t.id] as const));
  it.each(cases)('%s / %s / %s', (theme, mode, tenant) => {
    const tokens = { ...themeTokens[theme][mode], ...tenantOverrides[tenant][mode] } as Record<string, string>;
    const failures = contrastPairs
      .map((p) => ({ ...p, ratio: contrastRatio(tokens[p.fg], tokens[p.bg]) }))
      .filter((p) => {
        const exception = vendorExceptions[`${theme}/${mode}/${p.fg}/${p.bg}`];
        // An exception only covers the exact documented ratio; any regression still fails.
        return p.ratio < p.min && !(exception && p.ratio >= exception.ratio - 0.01);
      })
      .map((p) => `${p.fg} on ${p.bg}: ${p.ratio.toFixed(2)} < ${p.min}`);
    expect(failures).toEqual([]);
  });
});
