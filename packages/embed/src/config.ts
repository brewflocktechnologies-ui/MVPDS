/**
 * Embed configuration and CDN layout, shared by the loader (host page) and
 * the panel (our origin). Everything read from a page or a URL is validated.
 *
 * CDN layout (relative to the CDN base, i.e. the directory above `embed/`):
 *   embed/v1/loader.js                 short TTL
 *   embed/v1/panel.html                short TTL
 *   embed/v1/assets/*-<hash>.js        immutable
 *   ds/<system>/current.json           { "version": … }, short TTL (60 s)
 *   ds/<system>/<version>/tokens.*     immutable
 */
import {
  assertValidSystemId,
  assertValidVersion,
  colorModePreferences,
  type CanonicalTokenMap,
  type ColorMode,
  type ColorModePreference,
} from '@ds/tokens';

export type Direction = 'ltr' | 'rtl';

/** The loader's `data-*` attributes. */
export interface EmbedConfig {
  /** Design system id, e.g. `acme--fluent2`. */
  system: string;
  /** `light`, `dark`, or `system` (follow `prefers-color-scheme`, live). Default `system`. */
  mode: ColorModePreference;
  /** Text direction of the widget. Default: inherit the page's. */
  dir?: Direction;
}

/** What the panel gets in its URL. */
export interface PanelParams {
  system: string;
  version: string;
  mode: ColorMode;
  dir?: Direction;
  /** Origin of the host page, the only parent the panel talks to. */
  origin: string;
}

export const EMBED_PATH = 'embed/v1/';

const isDirection = (value: unknown): value is Direction => value === 'ltr' || value === 'rtl';

function readDirection(value: string | null | undefined): Direction | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (!isDirection(value)) throw new Error(`[ds-chat] invalid dir "${value}" (ltr or rtl)`);
  return value;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** `https:`, or `http:` only on a local development host. */
function isSecureOrLocal(url: URL): boolean {
  return url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));
}

/** An https origin (http only for localhost), exactly as `URL#origin` serialises it. */
export function assertValidOrigin(origin: string): void {
  let parsed: URL | undefined;
  try {
    parsed = new URL(origin);
  } catch {
    parsed = undefined;
  }
  if (!parsed || parsed.origin !== origin || !isSecureOrLocal(parsed)) {
    throw new Error(`[ds-chat] invalid origin "${origin}" (https only, except localhost)`);
  }
}

/** Reads `data-system`, `data-mode` and `data-dir` from the loader's script element. */
export function readEmbedConfig(dataset: DOMStringMap): EmbedConfig {
  const system = dataset.system ?? '';
  assertValidSystemId(system);
  const mode = (dataset.mode || 'system') as ColorModePreference;
  if (!colorModePreferences.includes(mode)) throw new Error(`[ds-chat] invalid data-mode "${mode}"`);
  return { system, mode, dir: readDirection(dataset.dir) };
}

/** The CDN base: two levels above the loader (`<base>/embed/v1/loader.js`). https only, except localhost. */
export function cdnBase(loaderUrl: string): URL {
  const base = new URL('../../', loaderUrl);
  if (!isSecureOrLocal(base)) throw new Error(`[ds-chat] the embed must be served over https (got ${base.origin})`);
  return base;
}

export const pointerUrl = (base: URL, system: string) => new URL(`ds/${system}/current.json`, base);

export function tokensUrl(base: URL, system: string, version: string, file: 'tokens.json' | 'tokens.css'): URL {
  assertValidSystemId(system);
  assertValidVersion(version);
  return new URL(`ds/${system}/${version}/${file}`, base);
}

export function panelUrl(base: URL, params: PanelParams): URL {
  const url = new URL(`${EMBED_PATH}panel.html`, base);
  url.searchParams.set('system', params.system);
  url.searchParams.set('version', params.version);
  url.searchParams.set('mode', params.mode);
  if (params.dir) url.searchParams.set('dir', params.dir);
  url.searchParams.set('origin', params.origin);
  return url;
}

/** Where the panel learns who its parent really is. */
export interface PanelContext {
  search: string;
  /** `location.ancestorOrigins` (Chromium, WebKit). */
  ancestorOrigins?: DOMStringList;
  /** `document.referrer`: the parent's URL or origin (Firefox has no `ancestorOrigins`). */
  referrer?: string;
}

/** The parent's real origin, if the browser tells us: `ancestorOrigins`, else the referrer. */
function parentOrigin({ ancestorOrigins, referrer }: PanelContext): string | undefined {
  if (ancestorOrigins && ancestorOrigins.length > 0) return ancestorOrigins[0];
  if (!referrer) return undefined;
  try {
    return new URL(referrer).origin;
  } catch {
    return undefined;
  }
}

/**
 * Reads and validates the panel's URL parameters. The claimed host origin must
 * match the real parent (`ancestorOrigins`, or the referrer where that is
 * missing). A parent that sends no referrer (`Referrer-Policy: no-referrer`)
 * can't be checked here; `frame-ancestors` still limits who can frame the
 * panel, and Phase 3 binds the session token to the origin.
 */
export function readPanelParams(context: PanelContext): PanelParams {
  const query = new URLSearchParams(context.search);
  const system = query.get('system') ?? '';
  const version = query.get('version') ?? '';
  const mode = query.get('mode');
  const origin = query.get('origin') ?? '';
  assertValidSystemId(system);
  assertValidVersion(version);
  if (mode !== 'light' && mode !== 'dark') throw new Error(`[ds-chat] invalid mode "${mode}"`);
  assertValidOrigin(origin);
  const parent = parentOrigin(context);
  if (parent !== undefined && parent !== origin) throw new Error(`[ds-chat] parent origin ${parent} is not ${origin}`);
  return { system, version, mode, dir: readDirection(query.get('dir')), origin };
}

/** Same as `colorModes` in @ds/tokens; local so the loader doesn't pull in the canonical table. */
const MODES: readonly ColorMode[] = ['light', 'dark'];

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** `{ light: { name: value }, dark: { … } }` with string values; names are validated when applied. */
export function assertTokensShape(data: unknown, source: string): asserts data is Record<ColorMode, CanonicalTokenMap> {
  const valid =
    isRecord(data) &&
    MODES.every((mode) => {
      const map = data[mode];
      return isRecord(map) && Object.keys(map).length > 0 && Object.values(map).every((v) => typeof v === 'string');
    });
  if (!valid) throw new Error(`[ds-chat] ${source} is not a tokens.json (expected string maps for ${MODES.join(' and ')})`);
}
