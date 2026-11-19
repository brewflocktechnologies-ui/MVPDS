import { describe, expect, it } from 'vitest';
import { assertTokensShape, cdnBase, panelUrl, pointerUrl, readEmbedConfig, readPanelParams, tokensUrl } from '../src/config';
import { acceptSessionToken } from '../src/panel/session';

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
    expect(cdnBase('http://localhost:5175/embed/v1/loader.js').href).toBe('http://localhost:5175/');
    expect(() => cdnBase('http://cdn.example/embed/v1/loader.js')).toThrow(/https/);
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

  it('falls back to the referrer when the browser has no ancestorOrigins (Firefox)', () => {
    expect(readPanelParams({ search, referrer: 'https://shop.example/checkout?x=1' }).origin).toBe('https://shop.example');
    expect(readPanelParams({ search, referrer: 'https://shop.example/' }).origin).toBe('https://shop.example');
    expect(() => readPanelParams({ search, referrer: 'https://evil.example/' })).toThrow(/parent origin/);
    expect(() => readPanelParams({ search, ancestorOrigins: list(), referrer: 'https://evil.example/' })).toThrow(/parent origin/);
    // No referrer at all (no-referrer policy): can't be checked here; frame-ancestors still applies.
    expect(readPanelParams({ search, referrer: '' }).origin).toBe('https://shop.example');
  });

  it('requires https origins, except on localhost', () => {
    const local = '?system=acme&version=1.2.3&mode=light&origin=http%3A%2F%2Flocalhost%3A5174';
    expect(readPanelParams({ search: local }).origin).toBe('http://localhost:5174');
    expect(() => readPanelParams({ search: search.replace('https', 'http') })).toThrow(/https/);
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

describe('tokens.json shape', () => {
  it('accepts string maps for both modes', () => {
    const map = { 'color.brand.background': '#0f6cbd' };
    expect(() => assertTokensShape({ light: map, dark: map }, 'tokens.json')).not.toThrow();
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a missing mode', { light: { a: 'b' } }],
    ['an empty mode', { light: { a: 'b' }, dark: {} }],
    ['a non-string value', { light: { a: 'b' }, dark: { a: 1 } }],
    ['an HTML error page', '<html>404</html>'],
  ])('rejects %s with a clear error', (_case, data) => {
    expect(() => assertTokensShape(data, '/ds/acme/1.0.0/tokens.json')).toThrow(/\/ds\/acme\/1\.0\.0\/tokens\.json is not a tokens\.json/);
  });
});

describe('session token hook (stub until Phase 3)', () => {
  it('accepts a non-empty token for the bound origin', () => {
    expect(acceptSessionToken('stub-session-token', 'https://shop.example')).toBe(true);
    expect(acceptSessionToken('', 'https://shop.example')).toBe(false);
  });
});
