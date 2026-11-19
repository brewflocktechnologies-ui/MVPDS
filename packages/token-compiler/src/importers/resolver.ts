/**
 * DTCG Resolver 2025.10 → one DTCG source list per colour mode. Supported subset:
 *   - `sets: { name: { sources: Source[] } }`
 *   - `modifiers: { name: { contexts: { context: Source[] }, default?: context } }`
 *   - `resolutionOrder: Entry[]`, where an entry is `{ "$ref": "#/sets/<name>" }`,
 *     `{ "$ref": "#/modifiers/<name>" }`, or an inline `{ "type": "set" | "modifier", … }`;
 *   - a Source is an inline token document or `{ "$ref": "<file>" }`, looked up in the
 *     `files` map supplied with the input (the compiler never reads the filesystem).
 * Exactly one modifier must have a `light` and/or `dark` context: its contexts become
 * the modes. Every other modifier contributes its `default` context. Later entries
 * override earlier ones (deep merge, as the Resolver specifies).
 */
import { colorModes, type ColorMode } from '@ds/tokens';
import type { DtcgDocument } from './dtcg';

export interface ResolverDocument {
  sets?: Record<string, { sources: unknown[] }>;
  modifiers?: Record<string, ResolverModifier>;
  resolutionOrder: unknown[];
}

interface ResolverModifier {
  contexts: Record<string, unknown[]>;
  default?: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

type Entry = { kind: 'set'; sources: unknown[] } | { kind: 'modifier'; name: string; modifier: ResolverModifier };

function readEntry(doc: ResolverDocument, entry: unknown, index: number): Entry {
  if (!isObject(entry)) throw new Error(`resolutionOrder[${index}] must be an object`);
  if (typeof entry.$ref === 'string') {
    const ref = /^#\/(sets|modifiers)\/([^/]+)$/.exec(entry.$ref);
    if (!ref) throw new Error(`resolutionOrder[${index}]: unsupported $ref "${entry.$ref}" (use #/sets/<name> or #/modifiers/<name>)`);
    const [, group, name] = ref;
    if (group === 'sets') {
      const set = doc.sets?.[name];
      if (!set) throw new Error(`resolutionOrder[${index}]: no set "${name}"`);
      return { kind: 'set', sources: set.sources };
    }
    const modifier = doc.modifiers?.[name];
    if (!modifier) throw new Error(`resolutionOrder[${index}]: no modifier "${name}"`);
    return { kind: 'modifier', name, modifier };
  }
  if (entry.type === 'set' && Array.isArray(entry.sources)) return { kind: 'set', sources: entry.sources };
  if (entry.type === 'modifier' && isObject(entry.contexts)) {
    return { kind: 'modifier', name: String(entry.name ?? `#${index}`), modifier: entry as unknown as ResolverModifier };
  }
  throw new Error(`resolutionOrder[${index}] is neither a $ref nor an inline set or modifier`);
}

function readSources(sources: unknown[], files: Record<string, DtcgDocument>, where: string): DtcgDocument[] {
  if (!Array.isArray(sources)) throw new Error(`${where}: sources must be an array`);
  return sources.map((source, i) => {
    if (!isObject(source)) throw new Error(`${where}[${i}] must be an object`);
    if (typeof source.$ref !== 'string') return source as DtcgDocument;
    const file = files[source.$ref];
    if (!file) throw new Error(`${where}[${i}]: no file "${source.$ref}" was supplied`);
    return file;
  });
}

const isModeModifier = (m: ResolverModifier) => colorModes.some((mode) => mode in m.contexts);

/** Resolves a Resolver document into the ordered source documents of each mode it defines. */
export function resolveModes(doc: ResolverDocument, files: Record<string, DtcgDocument> = {}): Partial<Record<ColorMode, DtcgDocument[]>> {
  if (!Array.isArray(doc.resolutionOrder)) throw new Error('resolver document needs a resolutionOrder array');
  const entries = doc.resolutionOrder.map((e, i) => readEntry(doc, e, i));
  const modeModifiers = entries.filter((e) => e.kind === 'modifier' && isModeModifier(e.modifier));
  if (modeModifiers.length !== 1) {
    throw new Error(`exactly one modifier needs light/dark contexts, found ${modeModifiers.length}`);
  }
  const modes: Partial<Record<ColorMode, DtcgDocument[]>> = {};
  for (const mode of colorModes) {
    if (!(mode in (modeModifiers[0] as Extract<Entry, { kind: 'modifier' }>).modifier.contexts)) continue;
    modes[mode] = entries.flatMap((entry) => {
      if (entry.kind === 'set') return readSources(entry.sources, files, 'set sources');
      const { name, modifier } = entry;
      const context = isModeModifier(modifier) ? mode : modifier.default;
      if (!context || !modifier.contexts[context]) throw new Error(`modifier "${name}" has no default context`);
      return readSources(modifier.contexts[context], files, `modifier "${name}" context "${context}"`);
    });
  }
  return modes;
}
