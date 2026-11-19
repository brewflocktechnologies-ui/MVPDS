/**
 * Loader ⇄ panel postMessage protocol (versioned).
 *
 * The in-page loader (host origin) and the conversation panel (an iframe on
 * our origin) exchange flat, typed messages:
 *
 *   { protocol: 'ds-chat', version: 1, type: 'mode', mode: 'dark' }
 *
 * Receivers accept a message only when it comes from the exact expected origin
 * AND window (`event.source`), and it matches the schema for its type exactly
 * (no unknown types, missing or extra fields). Anything else is ignored.
 * Senders always name the exact target origin, never `*`.
 */
import type { ColorMode } from '@ds/tokens';

export const PROTOCOL = 'ds-chat';
export const PROTOCOL_VERSION = 1;

/** Loader → panel. */
export type LoaderMessage =
  | { type: 'open' } // the panel was opened: move focus in
  | { type: 'mode'; mode: ColorMode } // resolved colour mode changed
  | { type: 'auth'; token: string }; // session token (stub; a short-lived JWT in Phase 3)

/** Panel → loader. */
export type PanelMessage =
  | { type: 'ready' } // tokens applied and UI rendered
  | { type: 'close' } // user closed the panel (button or Escape)
  | { type: 'resize'; inlineSize: number; blockSize: number } // preferred size in CSS pixels
  | { type: 'token-request' }; // needs a (fresh) session token

export type Envelope<M> = M & { protocol: typeof PROTOCOL; version: typeof PROTOCOL_VERSION };

type FieldCheck = (value: unknown) => boolean;
type Schema<M extends { type: string }> = { [T in M['type']]: Record<Exclude<keyof Extract<M, { type: T }>, 'type'>, FieldCheck> };

const isMode: FieldCheck = (v) => v === 'light' || v === 'dark';
/** A CSS pixel size the loader can sensibly lay out. */
const isSize: FieldCheck = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 4096;
/** Opaque bearer token: printable, no whitespace, bounded. */
const isToken: FieldCheck = (v) => typeof v === 'string' && /^[\x21-\x7e]{1,8192}$/.test(v);

const loaderSchema: Schema<LoaderMessage> = {
  open: {},
  mode: { mode: isMode },
  auth: { token: isToken },
};

const panelSchema: Schema<PanelMessage> = {
  ready: {},
  close: {},
  resize: { inlineSize: isSize, blockSize: isSize },
  'token-request': {},
};

const ENVELOPE_KEYS = new Set(['protocol', 'version', 'type']);
const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

function parse<M extends { type: string }>(schema: Schema<M>, data: unknown): M | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const message = data as Record<string, unknown>;
  if (message.protocol !== PROTOCOL || message.version !== PROTOCOL_VERSION) return undefined;
  if (typeof message.type !== 'string' || !hasOwn(schema, message.type)) return undefined;
  const fields = schema[message.type as M['type']] as Record<string, FieldCheck>;
  const keys = Object.keys(message).filter((key) => !ENVELOPE_KEYS.has(key));
  if (keys.length !== Object.keys(fields).length) return undefined;
  if (!keys.every((key) => hasOwn(fields, key) && fields[key](message[key]))) return undefined;
  const { protocol: _p, version: _v, ...rest } = message;
  return rest as M;
}

/** Validates a message the panel received. */
export const parseLoaderMessage = (data: unknown): LoaderMessage | undefined => parse(loaderSchema, data);
/** Validates a message the loader received. */
export const parsePanelMessage = (data: unknown): PanelMessage | undefined => parse(panelSchema, data);

export function envelope<M extends { type: string }>(message: M): Envelope<M> {
  return { protocol: PROTOCOL, version: PROTOCOL_VERSION, ...message };
}

export const isAuthToken = (value: unknown): value is string => isToken(value);

/**
 * Listens for protocol messages from exactly one window on exactly one origin.
 * `source` is read per message (an iframe's `contentWindow` changes on reload).
 * Returns a function that stops listening.
 */
export function listen<M>(
  from: { origin: string; source: () => MessageEventSource | null | undefined },
  parseMessage: (data: unknown) => M | undefined,
  onMessage: (message: M) => void,
): () => void {
  const handler = (event: MessageEvent) => {
    const source = from.source();
    if (!source || event.source !== source || event.origin !== from.origin) return;
    const message = parseMessage(event.data);
    if (message) onMessage(message);
  };
  window.addEventListener('message', handler);
  return () => window.removeEventListener('message', handler);
}
