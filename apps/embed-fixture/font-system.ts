/**
 * A fixture design system with a web font (`fontdemo`): Fluent 2 plus an
 * authored `font.family.base`, with the font in its manifest. Published at
 * startup by `./publish-font-system`. The font file (Geist, OFL; see
 * fixtures/fonts/OFL.txt) is served content-addressed at
 * /fonts/fontdemo/<sha256>.woff2.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const FONT_SYSTEM = 'fontdemo';
export const FONT_FAMILY = `ds-${FONT_SYSTEM}-sans`;
export const FONT_SYSTEM_VERSION = '1.0.0';
const FONT_FILE = fileURLToPath(new URL('./fixtures/fonts/geist-latin.woff2', import.meta.url));
/** Where the published system and its font live; our origin serves `ds/` and `fonts/` from here. */
export const GENERATED_ROOT = fileURLToPath(new URL('./generated/', import.meta.url));

export const fontFile = (): Buffer => readFileSync(FONT_FILE);
export const fontSha = (): string => createHash('sha256').update(fontFile()).digest('hex');
export const fontPath = (): string => `/fonts/${FONT_SYSTEM}/${fontSha()}.woff2`;
