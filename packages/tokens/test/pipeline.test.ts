import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canonicalDomains,
  canonicalTokenNames,
  canonicalTokens,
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
  mixHex,
  type DtcgTree,
} from '../src/adapters';

const root = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const json = (rel: string) => JSON.parse(read(rel)) as DtcgTree;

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
  it('material3 adapter produces the complete canonical set from md.sys vocabulary', () => {
    const map = material3Adapter(json('sources/material3.tokens.json'));
    expect(Object.keys(map).sort()).toEqual([...canonicalTokenNames].sort());
    expect(map['color.brand.background']).toBe('#6750A4');
    expect(map['radius.control']).toBe('9999px');
    expect(map['size.input-height']).toBe('56px');
  });

  it('fluent2 adapter produces the complete canonical set from Fluent alias tokens', () => {
    const map = fluent2Adapter(json('sources/fluent2.tokens.json'));
    expect(Object.keys(map).sort()).toEqual([...canonicalTokenNames].sort());
    expect(map['color.brand.background']).toBe('#0F6CBD');
    expect(map['radius.control']).toBe('4px');
  });

  it('adapters fail loudly when a source token is missing', () => {
    const broken = json('sources/material3.tokens.json');
    delete ((broken.md as DtcgTree).sys as DtcgTree).color;
    expect(() => material3Adapter(broken)).toThrow(/missing source token/);
  });

  it('contract check rejects incomplete or unknown tokens', () => {
    expect(() => assertCompleteCanonical({ 'color.brand.background': '#000000' }, 't')).toThrow(/Missing/);
  });

  it('mixHex composites Material state layers', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mixHex('#6750A4', '#FFFFFF', 0)).toBe('#6750A4');
  });
});

describe('Style Dictionary output', () => {
  it.each(themeList.map((t) => t.id))('%s theme JSON is complete', (id) => {
    expect(Object.keys(themeTokens[id]).sort()).toEqual([...canonicalTokenNames].sort());
  });

  it.each(themeList.map((t) => t.id))('%s theme CSS declares every canonical variable', (id) => {
    const css = read(`dist/css/${id}.css`);
    for (const name of canonicalTokenNames) expect(css).toContain(`${cssVarName(name)}:`);
  });

  it('themes are genuinely different', () => {
    const [a, b, c] = themeList.map((t) => themeTokens[t.id]);
    for (const key of ['color.brand.background', 'radius.control', 'font.family.base'] as const) {
      expect(new Set([a[key], b[key], c[key]]).size, key).toBe(3);
    }
  });

  it('tenants only override canonical tokens', () => {
    expect(Object.keys(tenantOverrides.platform)).toHaveLength(0);
    for (const t of tenantList) {
      for (const key of Object.keys(tenantOverrides[t.id])) expect(canonicalTokenNames).toContain(key);
    }
    expect(tenantOverrides.acme['color.brand.background']).toBeDefined();
  });
});
