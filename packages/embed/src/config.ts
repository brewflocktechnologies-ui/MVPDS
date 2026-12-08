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
 *   api/embed/session                  the panel's session check (POST, never cached)
 */
import {
  assertValidSystemId,
  assertValidVersion,
  colorModePreferences,
  type CanonicalTokenMap,
  type ColorMode,
  type ColorModePreference,
} from '@ds/tokens';
import { assertValidOrigin, isSecureOrLocal } from './origin';

export type Direction = 'ltr' | 'rtl';

/** The loader's `data-*` attributes. */
export interface EmbedConfig {
  /** Design system id, e.g. `acme`. */
  system: string;
  /** `light`, `dark`, or `system` (follow `prefers-color-scheme`, live). Default `system`. */
  mode: ColorModePreference;
  /** Text direction of the widget. Default: inherit the page's. */
  dir?: Direction;
  /** The launcher's hint (`data-hint` and `data-hint-*`); absent without `data-hint`. */
  hint?: EmbedHint;
  /** The greeting above the launcher (`data-greet` and `data-greet-*`); absent without a text or heading. */
  greeting?: EmbedGreeting;
}

/**
 * The launcher hint, from the loader's `data-hint-*` attributes: the same names and values as the
 * `hint-*` attributes of `ds-chat-launcher`. Its look comes from the design system's tokens. It retires
 * when the visitor first opens the chat.
 */
export interface EmbedHint {
  text: string;
  trigger: 'hover' | 'always';
  placement: 'start' | 'end' | 'top' | 'bottom';
  arrow: boolean;
  tone: 'inverse' | 'surface' | 'brand';
  shape: 'rounded' | 'bubble' | 'pill';
  size: 'sm' | 'md';
  outline: boolean;
  elevation: 'none' | 'low' | 'medium' | 'high';
}

/** Longest hint, in characters: a short greeting, not a message. */
export const HINT_MAX_LENGTH = 120;

/**
 * The greeting, from the loader's `data-greet-*` attributes: the same names and values as the
 * attributes of `ds-greet-window`. Its look comes from the design system's tokens. It opens `delay`
 * seconds after the widget loads and retires when the visitor opens the chat, dismisses it or sends
 * a message.
 */
export interface EmbedGreeting {
  heading: string;
  text: string;
  /** Seconds after the widget loads before the greeting opens. */
  delay: number;
  /** Registry icon name (checked against the registry by the widget). */
  icon: string;
  /** An image for the media slot instead of the icon (https, http only on localhost). */
  image?: string;
  mediaSize: 'md' | 'sm' | 'lg';
  mediaAlign: 'start' | 'center' | 'end';
  mediaMotion: 'none' | 'pulse' | 'bounce' | 'float' | 'wiggle';
  textAlign: 'start' | 'center' | 'end';
  dismissPlacement: 'inside' | 'outside';
  /** Adds a first-message field. */
  input: boolean;
  inputLayout: 'joined' | 'separated';
  inputPlacement: 'inside' | 'below';
  /** Seconds after the greeting opens before the field appears. */
  inputDelay: number;
  placeholder: string;
}

/** Longest greeting heading, text and placeholder, in characters. */
export const GREET_HEADING_MAX_LENGTH = 120;
export const GREET_TEXT_MAX_LENGTH = 200;
export const GREET_PLACEHOLDER_MAX_LENGTH = 80;
/** Longest greeting delay, in seconds. */
export const GREET_MAX_DELAY_SEC = 60;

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

/** One of `values` (the first is the default when the attribute is absent or empty). */
function readChoice<T extends string>(dataset: DOMStringMap, key: string, attribute: string, values: readonly T[]): T {
  const value = dataset[key];
  if (value === undefined || value === '') return values[0]!;
  if (!(values as readonly string[]).includes(value)) throw new Error(`[ds-chat] invalid ${attribute} "${value}" (${values.join(', ')})`);
  return value as T;
}

/** A boolean attribute: absent gives `fallback`; present (or `true`) is on; `false` is off. */
function readFlag(dataset: DOMStringMap, key: string, attribute: string, fallback: boolean): boolean {
  const value = dataset[key];
  if (value === undefined) return fallback;
  if (value === '' || value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`[ds-chat] invalid ${attribute} "${value}" (true or false)`);
}

function readHint(dataset: DOMStringMap): EmbedHint | undefined {
  const text = (dataset.hint ?? '').trim();
  if (!text) return undefined;
  if (text.length > HINT_MAX_LENGTH) throw new Error(`[ds-chat] data-hint is longer than ${HINT_MAX_LENGTH} characters`);
  return {
    text,
    trigger: readChoice(dataset, 'hintTrigger', 'data-hint-trigger', ['hover', 'always']),
    placement: readChoice(dataset, 'hintPlacement', 'data-hint-placement', ['start', 'end', 'top', 'bottom']),
    arrow: readFlag(dataset, 'hintArrow', 'data-hint-arrow', true),
    tone: readChoice(dataset, 'hintTone', 'data-hint-tone', ['inverse', 'surface', 'brand']),
    shape: readChoice(dataset, 'hintShape', 'data-hint-shape', ['rounded', 'bubble', 'pill']),
    size: readChoice(dataset, 'hintSize', 'data-hint-size', ['sm', 'md']),
    outline: readFlag(dataset, 'hintOutline', 'data-hint-outline', false),
    elevation: readChoice(dataset, 'hintElevation', 'data-hint-elevation', ['medium', 'none', 'low', 'high']),
  };
}

/** Trimmed text, at most `max` characters (absent: `fallback`). */
function readText(dataset: DOMStringMap, key: string, attribute: string, max: number, fallback = ''): string {
  const value = dataset[key];
  if (value === undefined) return fallback;
  const text = value.trim();
  if (text.length > max) throw new Error(`[ds-chat] ${attribute} is longer than ${max} characters`);
  return text;
}

/** Seconds, from 0 to `GREET_MAX_DELAY_SEC` (absent or empty: `fallback`). */
function readSeconds(dataset: DOMStringMap, key: string, attribute: string, fallback: number): number {
  const value = dataset[key];
  if (value === undefined || value.trim() === '') return fallback;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > GREET_MAX_DELAY_SEC) {
    throw new Error(`[ds-chat] invalid ${attribute} "${value}" (seconds, 0 to ${GREET_MAX_DELAY_SEC})`);
  }
  return seconds;
}

const ICON_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function readImage(dataset: DOMStringMap): string | undefined {
  const value = (dataset.greetImage ?? '').trim();
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`[ds-chat] invalid data-greet-image "${value}" (an absolute URL)`);
  }
  if (!isSecureOrLocal(url)) throw new Error(`[ds-chat] invalid data-greet-image "${value}" (https only, except localhost)`);
  return url.href;
}

function readGreeting(dataset: DOMStringMap): EmbedGreeting | undefined {
  const heading = readText(dataset, 'greetHeading', 'data-greet-heading', GREET_HEADING_MAX_LENGTH);
  const text = readText(dataset, 'greet', 'data-greet', GREET_TEXT_MAX_LENGTH);
  if (!heading && !text) return undefined;
  const icon = readText(dataset, 'greetIcon', 'data-greet-icon', GREET_HEADING_MAX_LENGTH) || 'sparkles';
  if (!ICON_NAME.test(icon)) throw new Error(`[ds-chat] invalid data-greet-icon "${icon}" (a registry icon name)`);
  const image = readImage(dataset);
  return {
    heading,
    text,
    delay: readSeconds(dataset, 'greetDelay', 'data-greet-delay', 2),
    icon,
    ...(image ? { image } : {}),
    mediaSize: readChoice(dataset, 'greetMediaSize', 'data-greet-media-size', ['md', 'sm', 'lg']),
    mediaAlign: readChoice(dataset, 'greetMediaAlign', 'data-greet-media-align', ['start', 'center', 'end']),
    mediaMotion: readChoice(dataset, 'greetMediaMotion', 'data-greet-media-motion', ['none', 'pulse', 'bounce', 'float', 'wiggle']),
    textAlign: readChoice(dataset, 'greetTextAlign', 'data-greet-text-align', ['start', 'center', 'end']),
    dismissPlacement: readChoice(dataset, 'greetDismissPlacement', 'data-greet-dismiss-placement', ['inside', 'outside']),
    input: readFlag(dataset, 'greetInput', 'data-greet-input', false),
    inputLayout: readChoice(dataset, 'greetInputLayout', 'data-greet-input-layout', ['joined', 'separated']),
    inputPlacement: readChoice(dataset, 'greetInputPlacement', 'data-greet-input-placement', ['inside', 'below']),
    inputDelay: readSeconds(dataset, 'greetInputDelay', 'data-greet-input-delay', 0),
    placeholder: readText(dataset, 'greetPlaceholder', 'data-greet-placeholder', GREET_PLACEHOLDER_MAX_LENGTH) || 'Write your message…',
  };
}

/**
 * Reads `data-system`, `data-mode`, `data-dir`, the hint (`data-hint`, `data-hint-*`) and the
 * greeting (`data-greet`, `data-greet-*`) from the loader's script element.
 */
export function readEmbedConfig(dataset: DOMStringMap): EmbedConfig {
  const system = dataset.system ?? '';
  assertValidSystemId(system);
  const mode = (dataset.mode || 'system') as ColorModePreference;
  if (!colorModePreferences.includes(mode)) throw new Error(`[ds-chat] invalid data-mode "${mode}"`);
  const hint = readHint(dataset);
  const greeting = readGreeting(dataset);
  return { system, mode, dir: readDirection(dataset.dir), ...(hint ? { hint } : {}), ...(greeting ? { greeting } : {}) };
}

/** The CDN base: two levels above the loader (`<base>/embed/v1/loader.js`). https only, except localhost. */
export function cdnBase(loaderUrl: string): URL {
  const base = new URL('../../', loaderUrl);
  if (!isSecureOrLocal(base)) throw new Error(`[ds-chat] the embed must be served over https (got ${base.origin})`);
  return base;
}

/** The panel's session endpoint, on our origin (the panel's CSP allows `connect-src 'self'` only). */
export const sessionUrl = (base: URL) => new URL('api/embed/session', base);

export const pointerUrl =(base: URL, system: string) => new URL(`ds/${system}/current.json`, base);

export function tokensUrl(base: URL, system: string, version: string, file: 'tokens.json' | 'tokens.css' | 'manifest.json'): URL {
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
 * can't be checked here; `frame-ancestors` still limits the parent to the
 * tenant's allowed origins, and the session token must be bound to the
 * claimed origin (`panel/session.ts`).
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

/**
 * Same as `colorModes` in @ds/tokens. Kept local: `canonical.ts` computes
 * `canonicalTokenNames` with a top-level `.map()`, which Rollup must keep even
 * with `"sideEffects"` set, so importing `colorModes` adds the whole canonical
 * table to the loader (1.25 → 2.74 KB gz).
 */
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
