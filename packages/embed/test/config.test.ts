import { describe, expect, it } from 'vitest';
import { cdnBase, panelUrl, pointerUrl, readEmbedConfig, readPanelParams, tokensUrl } from '../src/config';

const list = (...origins: string[]) => Object.assign([...origins], { contains: (o: string) => origins.includes(o), item: (i: number) => origins[i] ?? null }) as unknown as DOMStringList;

describe('loader config (data-* attributes)', () => {
  it('reads system, mode and dir, defaulting mode to system', () => {
    expect(readEmbedConfig({ system: 'acme--fluent2' })).toEqual({ system: 'acme--fluent2', mode: 'system', dir: undefined });
    expect(readEmbedConfig({ system: 'default', mode: 'dark', dir: 'rtl' })).toEqual({ system: 'default', mode: 'dark', dir: 'rtl' });
  });

  it.each([
    [{}],
    [{ system: '../../etc' }],
    [{ system: 'Acme' }],
    [{ system: 'acme', mode: 'sepia' }],
    [{ system: 'acme', dir: 'auto' }],
  ])('rejects %j', (dataset) => {
    expect(() => readEmbedConfig(dataset as DOMStringMap)).toThrow();
  });
});

describe('CDN layout', () => {
  const base = cdnBase('https://cdn.example/embed/v1/loader.js');

  it('resolves the base from the loader URL', () => {
    expect(base.href).toBe('https://cdn.example/');
    expect(cdnBase('https://cdn.example/sub/embed/v1/loader.js?x=1').href).toBe('https://cdn.example/sub/');
  });

  it('builds pointer, token and panel URLs', () => {
    expect(pointerUrl(base, 'acme').href).toBe('https://cdn.example/ds/acme/current.json');
    expect(tokensUrl(base, 'acme', '1.2.3', 'tokens.json').href).toBe('https://cdn.example/ds/acme/1.2.3/tokens.json');
    expect(() => tokensUrl(base, 'acme', '../x', 'tokens.css')).toThrow();
    const url = panelUrl(base, { system: 'acme', version: '1.2.3', mode: 'dark', dir: 'rtl', origin: 'https://shop.example' });
    expect(url.origin + url.pathname).toBe('https://cdn.example/embed/v1/panel.html');
    expect(Object.fromEntries(url.searchParams)).toEqual({ system: 'acme', version: '1.2.3', mode: 'dark', dir: 'rtl', origin: 'https://shop.example' });
  });
});

describe('panel params', () => {
  const search = '?system=acme&version=1.2.3&mode=light&origin=https%3A%2F%2Fshop.example';

  it('reads and validates the URL, checking the claimed origin against the real parent', () => {
    expect(readPanelParams({ search, ancestorOrigins: list('https://shop.example') })).toEqual({
      system: 'acme',
      version: '1.2.3',
      mode: 'light',
      dir: undefined,
      origin: 'https://shop.example',
    });
    expect(() => readPanelParams({ search, ancestorOrigins: list('https://evil.example') })).toThrow(/parent origin/);
  });

  it.each([
    ['a bad system', search.replace('acme', 'ACME')],
    ['a bad version', search.replace('1.2.3', 'latest')],
    ['mode=system (the loader resolves it)', search.replace('light', 'system')],
    ['an origin with a path', search.replace('shop.example', 'shop.example%2Fpath')],
    ['a non-http origin', search.replace('https%3A%2F%2Fshop.example', 'javascript%3Aalert(1)')],
    ['a missing origin', '?system=acme&version=1.2.3&mode=light'],
  ])('rejects %s', (_case, query) => {
    expect(() => readPanelParams({ search: query })).toThrow();
  });
});
