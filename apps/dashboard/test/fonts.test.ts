import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sanitizeValue } from '@ds/token-compiler';
import { fontFaceCss, fontFamilyName, fontFamilyValue, FsFontStore, MAX_FONT_BYTES, woff2Problem } from '../src/server/studio/fonts';
import type { FontRef } from '../src/server/studio/repository';
import { woff2Bytes } from './helpers';

const font: FontRef = { name: 'Brand Sans', sha256: 'a'.repeat(64), fallback: 'system', attestedAt: '2026-11-20T10:00:00.000Z' };

describe('WOFF2 validation (by content)', () => {
  it('accepts the wOF2 signature with a matching length', () => {
    expect(woff2Problem(woff2Bytes())).toBeUndefined();
  });

  it('rejects bad magic bytes (a TTF, WOFF 1 or anything renamed to .woff2)', () => {
    const woff1 = woff2Bytes();
    woff1.set([0x77, 0x4f, 0x46, 0x46]);
    expect(woff2Problem(woff1)).toMatch(/not a WOFF2 font/);
    const ttf = woff2Bytes();
    ttf.set([0x00, 0x01, 0x00, 0x00]);
    expect(woff2Problem(ttf)).toMatch(/not a WOFF2 font/);
    expect(woff2Problem(new TextEncoder().encode('<svg onload=alert(1)>'.padEnd(64)))).toMatch(/not a WOFF2 font/);
  });

  it('rejects files over 2 MB, empty files and truncated headers', () => {
    expect(woff2Problem(woff2Bytes(MAX_FONT_BYTES + 4))).toMatch(/larger than 2 MB/);
    expect(woff2Problem(new Uint8Array())).toMatch(/empty/);
    expect(woff2Problem(woff2Bytes(64).slice(0, 32))).toMatch(/not a WOFF2 font/);
    const lying = woff2Bytes(64);
    new DataView(lying.buffer).setUint32(8, 4096);
    expect(woff2Problem(lying)).toMatch(/does not match the file length/);
  });
});

describe('font families', () => {
  it('namespaces the family per tenant', () => {
    expect(fontFamilyName('initech', 'Brand Sans')).toBe('ds-initech-brand-sans');
    expect(() => fontFamilyName('initech', 'x"; } body { color: red')).toThrow(/Invalid font name/);
    expect(() => fontFamilyName('../x', 'Brand')).toThrow(/Invalid design-system id/);
  });

  it('font.family.base passes the compiler sanitizer: the namespaced family, then the fallback stack', () => {
    const value = fontFamilyValue('initech', font);
    expect(value.startsWith('"ds-initech-brand-sans", system-ui')).toBe(true);
    expect(sanitizeValue('fontFamily', value)).toMatchObject({ ok: true });
  });

  it('@font-face uses font-display: swap and our immutable URL', () => {
    expect(fontFaceCss('initech', font)).toBe(
      `@font-face{font-family:"ds-initech-brand-sans";src:url("/fonts/initech/${'a'.repeat(64)}.woff2") format("woff2");font-display:swap}`,
    );
    expect(() => fontFaceCss('initech', { ...font, sha256: '../../etc/passwd' })).toThrow(/Invalid font hash/);
  });
});

describe('FsFontStore', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ds-fonts-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const store = new FsFontStore(dir);

  it('stores content-addressed files under <tenant>/<sha256>.woff2, idempotently', async () => {
    const sha = await store.put('initech', woff2Bytes());
    expect(sha).toMatch(/^[0-9a-f]{64}$/);
    expect(await store.put('initech', woff2Bytes())).toBe(sha);
    expect(readdirSync(join(dir, 'initech'))).toEqual([`${sha}.woff2`]);
    expect(await store.get('initech', sha)).toEqual(Buffer.from(woff2Bytes()));
    expect(await store.get('initech', 'b'.repeat(64))).toBeUndefined();
  });

  it('never writes an invalid file and never builds a path from bad ids or hashes', async () => {
    await expect(store.put('initech', new Uint8Array(64))).rejects.toThrow(/not a WOFF2 font/);
    await expect(store.put('../escape', woff2Bytes())).rejects.toThrow(/Invalid design-system id/);
    await expect(store.get('initech', '../../secret')).rejects.toThrow(/Invalid font hash/);
  });
});
