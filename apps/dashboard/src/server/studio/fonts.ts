/**
 * Tenant web fonts (proposal 001 §3.4): `.woff2` only, at most 2 MB, uploaded
 * with a licence attestation, stored content-addressed in the font store and
 * served immutable from our origin. Families are namespaced `ds-<tenant>-<name>`
 * so they never collide with a host page's `@font-face`.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assertValidSystemId } from '@ds/tokens';
import { fontStacks } from '../../studio/options';
import type { FontRef } from './repository';

export const MAX_FONT_BYTES = 2 * 1024 * 1024;
/** WOFF2 signature (`wOF2`) and header size: signature, flavor, then the total length as uint32 BE. */
const WOFF2_SIGNATURE = [0x77, 0x4f, 0x46, 0x32];
const WOFF2_HEADER_BYTES = 48;
/** A display name: letters, digits, spaces and dashes, starting with a letter. */
export const FONT_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9 -]{0,39}$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

/** Why `bytes` is not an acceptable font file, or undefined. Checks the content, never the file name or MIME type. */
export function woff2Problem(bytes: Uint8Array): string | undefined {
  if (bytes.byteLength === 0) return 'The file is empty.';
  if (bytes.byteLength > MAX_FONT_BYTES) return `The file is larger than ${MAX_FONT_BYTES / 1024 / 1024} MB.`;
  if (bytes.byteLength < WOFF2_HEADER_BYTES || WOFF2_SIGNATURE.some((b, i) => bytes[i] !== b)) {
    return 'The file is not a WOFF2 font (it must start with the wOF2 signature).';
  }
  const declared = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(8);
  if (declared !== bytes.byteLength) return 'The WOFF2 header does not match the file length (truncated or corrupt).';
  return undefined;
}

/** `ds-acme-brand-sans`: the tenant-namespaced CSS family of an uploaded font. */
export function fontFamilyName(tenantId: string, fontName: string): string {
  assertValidSystemId(tenantId);
  if (!FONT_NAME_PATTERN.test(fontName)) throw new Error(`Invalid font name "${fontName}"`);
  return `ds-${tenantId}-${fontName.trim().toLowerCase().replace(/[\s-]+/g, '-')}`;
}

/** The `font.family.base` value: the namespaced family, then its fallback stack. */
export function fontFamilyValue(tenantId: string, font: FontRef): string {
  return `"${fontFamilyName(tenantId, font.name)}", ${fontStacks[font.fallback].stack}`;
}

/** `/fonts/<tenant>/<sha256>.woff2` */
export function fontUrl(tenantId: string, sha256: string): string {
  assertValidSystemId(tenantId);
  if (!SHA256_PATTERN.test(sha256)) throw new Error('Invalid font hash');
  return `/fonts/${tenantId}/${sha256}.woff2`;
}

/** The `@font-face` rule for a tenant font. Every part is validated, so it is safe to inline. */
export function fontFaceCss(tenantId: string, font: FontRef): string {
  return `@font-face{font-family:"${fontFamilyName(tenantId, font.name)}";src:url("${fontUrl(tenantId, font.sha256)}") format("woff2");font-display:swap}`;
}

/** Content-addressed font files. Vendor deferred, like the design-system store. */
export interface FontStore {
  /** Stores a validated WOFF2 file; returns its SHA-256 (hex). Idempotent. */
  put(tenantId: string, bytes: Uint8Array): Promise<string>;
  get(tenantId: string, sha256: string): Promise<Uint8Array | undefined>;
}

/** `<root>/<tenant>/<sha256>.woff2` (the root is `fonts/` under the store root). */
export class FsFontStore implements FontStore {
  constructor(private readonly root: string) {}

  #file(tenantId: string, sha256: string) {
    assertValidSystemId(tenantId);
    if (!SHA256_PATTERN.test(sha256)) throw new Error('Invalid font hash');
    return join(this.root, tenantId, `${sha256}.woff2`);
  }

  async put(tenantId: string, bytes: Uint8Array): Promise<string> {
    const problem = woff2Problem(bytes);
    if (problem) throw new Error(problem);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const file = this.#file(tenantId, sha256);
    if (await stat(file).catch(() => undefined)) return sha256;
    await mkdir(join(this.root, tenantId), { recursive: true });
    const tmp = `${file}.tmp-${randomUUID()}`;
    try {
      await writeFile(tmp, bytes);
      await rename(tmp, file);
    } catch (err) {
      await rm(tmp, { force: true });
      throw err;
    }
    return sha256;
  }

  async get(tenantId: string, sha256: string): Promise<Uint8Array | undefined> {
    try {
      return await readFile(this.#file(tenantId, sha256));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw err;
    }
  }
}
