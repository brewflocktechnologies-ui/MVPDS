/**
 * DTCG Format 2025.10 importer. Supported subset:
 *   - groups (nested objects), tokens (objects with `$value`), `$`-prefixed metadata ignored;
 *   - `$type` on a token or inherited from the nearest group that declares one;
 *   - aliases: a `$value` (or a member of a composite value) that is exactly `{group.token}`,
 *     resolved recursively with cycle detection; an alias without `$type` takes its target's;
 *   - value types color, dimension, duration, fontFamily, fontWeight, number, shadow and
 *     cubicBezier, as strings or as the 2025.10 structured objects (see dtcg-values.ts).
 * Not supported: `$extends` group inheritance, JSON-pointer `$ref` aliases, composite types
 * with no canonical slot (typography, border, transition, gradient, strokeStyle).
 *
 * Modes come from one document (or a list deep-merged in order) per mode, or from a
 * Resolver document (resolver.ts). Mapping: source paths that ARE canonical names map
 * directly; a user mapping `{ canonicalName: sourcePath }` replaces that.
 */
import { canonicalTokenNames, canonicalTokens, colorModes, type ColorMode } from '@ds/tokens';
import { mergeDtcg, type DtcgTree } from '@ds/tokens/adapters';
import { dtcgValueToCss } from './dtcg-values';
import { emptyImport, unmappedOf, type ImportedMode, type ImportResult, type Issue } from './types';

/** A DTCG document: nested groups and tokens. */
export type DtcgDocument = { [key: string]: unknown };

/** One document, or several deep-merged in order (e.g. a base set then a mode set). */
export type DtcgModeSource = DtcgDocument | DtcgDocument[];

/** `{ canonical name: source token path }` */
export type TokenMapping = Record<string, string>;

interface RawToken {
  path: string;
  type?: string;
  value: unknown;
}

const canonicalTypes = new Map<string, string>(canonicalTokens.map((d) => [d.name, d.type]));
const isObject = (v: unknown): v is DtcgDocument => typeof v === 'object' && v !== null && !Array.isArray(v);
const ALIAS = /^\{([^{}]+)\}$/;

/** Flattens a document into `path → token`, applying `$type` inheritance. */
function collectTokens(doc: DtcgDocument, errors: Issue[]): Map<string, RawToken> {
  const tokens = new Map<string, RawToken>();
  const walk = (node: DtcgDocument, path: string[], inherited: string | undefined) => {
    const groupType = typeof node.$type === 'string' ? node.$type : inherited;
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$')) continue;
      const childPath = [...path, key];
      if (/[{}.]/.test(key)) {
        errors.push({ token: childPath.join('.'), reason: 'DTCG names must not contain "{", "}" or "."' });
        continue;
      }
      if (!isObject(child)) {
        errors.push({ token: childPath.join('.'), reason: 'expected a group or a token object' });
        continue;
      }
      if ('$value' in child) {
        const type = typeof child.$type === 'string' ? child.$type : groupType;
        tokens.set(childPath.join('.'), { path: childPath.join('.'), type, value: child.$value });
      } else {
        walk(child, childPath, groupType);
      }
    }
  };
  walk(doc, [], undefined);
  return tokens;
}

/** Resolves aliases in a value (whole value, or members of a composite), detecting cycles. */
function resolveAliases(token: RawToken, tokens: Map<string, RawToken>): { value: unknown; type?: string } {
  const resolve = (value: unknown, chain: string[]): { value: unknown; type?: string } => {
    if (typeof value === 'string') {
      const alias = ALIAS.exec(value);
      if (!alias) return { value };
      const target = tokens.get(alias[1]);
      if (!target) throw new Error(`alias {${alias[1]}} points at no token`);
      if (chain.includes(target.path)) throw new Error(`alias cycle: ${[...chain, target.path].join(' → ')}`);
      const inner = resolve(target.value, [...chain, target.path]);
      return { value: inner.value, type: target.type ?? inner.type };
    }
    if (Array.isArray(value)) return { value: value.map((v) => resolve(v, chain).value) };
    if (isObject(value)) return { value: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v, chain).value])) };
    return { value };
  };
  const resolved = resolve(token.value, [token.path]);
  return { value: resolved.value, type: token.type ?? resolved.type };
}

const asList = (source: DtcgModeSource) => (Array.isArray(source) ? source : [source]);

/** Imports DTCG documents per mode. */
export function importDtcg(modes: Partial<Record<ColorMode, DtcgModeSource>>, mapping?: TokenMapping): ImportResult {
  const result = emptyImport();
  const known = new Set<string>(canonicalTokenNames);
  if (mapping) {
    for (const name of Object.keys(mapping)) if (!known.has(name)) result.errors.push({ token: name, reason: 'mapping targets an unknown canonical token' });
  }
  const pairs: [string, string][] = mapping
    ? Object.entries(mapping).filter(([name]) => known.has(name))
    : canonicalTokenNames.map((n) => [n, n]);
  const seen: string[] = [];
  const used = new Set<string>();

  for (const mode of colorModes) {
    const source = modes[mode];
    if (!source) continue;
    const docErrors: Issue[] = [];
    const tokens = collectTokens(mergeDtcg(...(asList(source) as DtcgTree[])) as DtcgDocument, docErrors);
    result.errors.push(...docErrors.map((e) => ({ ...e, mode })));
    seen.push(...tokens.keys());
    const imported: ImportedMode = {};
    for (const [canonical, path] of pairs) {
      const token = tokens.get(path);
      if (!token) continue;
      used.add(path);
      try {
        const { value, type } = resolveAliases(token, tokens);
        // A token without a declared type is read as the canonical slot's type.
        const css = dtcgValueToCss(type ?? canonicalTypes.get(canonical)!, value);
        if (css.ok) imported[canonical] = { value: css.css, source: path, ...(type ? { sourceType: type } : {}) };
        else result.errors.push({ token: path, mode, reason: css.reason });
      } catch (err) {
        result.errors.push({ token: path, mode, reason: (err as Error).message });
      }
    }
    result.modes[mode] = imported;
  }

  if (mapping) {
    for (const [canonical, path] of pairs) {
      if (!used.has(path)) result.errors.push({ token: canonical, value: path, reason: `mapping points at "${path}", which no mode defines` });
    }
  }
  result.unmapped = unmappedOf(seen, used);
  return result;
}
