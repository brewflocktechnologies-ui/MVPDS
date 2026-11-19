/** Minimal DTCG helpers shared by adapters and the build. */
import { canonicalTokenNames, canonicalTokens, type CanonicalTokenMap } from '../canonical';

export type DtcgValue = string | number;
export interface DtcgTree {
  [key: string]: DtcgTree | DtcgValue | undefined;
}

/** Flattens a DTCG tree into `{ 'a.b.c': $value }`, skipping `$`-prefixed metadata. */
export function flattenDtcg(tree: DtcgTree, prefix: string[] = []): Record<string, DtcgValue> {
  const out: Record<string, DtcgValue> = {};
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith('$') || node === undefined || typeof node !== 'object') continue;
    const path = [...prefix, key];
    if ('$value' in node) {
      out[path.join('.')] = node.$value as DtcgValue;
    } else {
      Object.assign(out, flattenDtcg(node, path));
    }
  }
  return out;
}

/**
 * Deep-merges DTCG trees (later wins). Used to layer a mode file (light/dark)
 * over a theme's mode-independent base file before running its adapter.
 */
export function mergeDtcg(...trees: DtcgTree[]): DtcgTree {
  const out: DtcgTree = {};
  for (const tree of trees) {
    for (const [key, node] of Object.entries(tree)) {
      const prev = out[key];
      const isGroup = (n: unknown): n is DtcgTree => typeof n === 'object' && n !== null && !('$value' in n);
      out[key] = isGroup(prev) && isGroup(node) ? mergeDtcg(prev, node) : node;
    }
  }
  return out;
}

/** Builds a DTCG tree from a flat canonical map, typed from the canonical schema. */
export function canonicalToDtcg(map: Partial<CanonicalTokenMap>): DtcgTree {
  const typeOf = new Map(canonicalTokens.map((d) => [d.name, d]));
  const root: DtcgTree = {};
  for (const [name, value] of Object.entries(map)) {
    const def = typeOf.get(name as never);
    if (!def) throw new Error(`Not a canonical token: ${name}`);
    const parts = name.split('.');
    let node = root;
    for (const part of parts.slice(0, -1)) {
      node = (node[part] ??= {}) as DtcgTree;
    }
    node[parts[parts.length - 1]] = {
      $value: value as string,
      $type: def.type,
      $description: `${def.description} (seed: Fluent 2 ${def.seed})`,
    };
  }
  return root;
}

/** Returns a lookup that throws on missing source tokens, so adapters fail loudly. */
export function sourceLookup(tree: DtcgTree, sourceName: string) {
  const flat = flattenDtcg(tree);
  return (path: string): string => {
    const value = flat[path];
    if (value === undefined) throw new Error(`[${sourceName} adapter] missing source token "${path}"`);
    return String(value);
  };
}

/** Checks an adapter's output covers exactly the canonical contract. */
export function assertCompleteCanonical(map: Record<string, string>, label: string): asserts map is CanonicalTokenMap {
  const expected = new Set<string>(canonicalTokenNames);
  const missing = canonicalTokenNames.filter((n) => map[n] === undefined || map[n] === '');
  const extra = Object.keys(map).filter((n) => !expected.has(n));
  if (missing.length || extra.length) {
    throw new Error(
      `[${label}] canonical contract violated.` +
        (missing.length ? ` Missing: ${missing.join(', ')}.` : '') +
        (extra.length ? ` Unknown: ${extra.join(', ')}.` : ''),
    );
  }
}

export function assertPartialCanonical(map: Record<string, string>, label: string): void {
  const expected = new Set<string>(canonicalTokenNames);
  const extra = Object.keys(map).filter((n) => !expected.has(n));
  if (extra.length) throw new Error(`[${label}] unknown canonical tokens: ${extra.join(', ')}`);
}

/**
 * Alpha-composites `overlay` at `amount` (0..1) over `base`, both #RRGGBB.
 * Used to express Material state layers (hover 8%, pressed 10%…) as solid colours.
 */
export function mixHex(base: string, overlay: string, amount: number): string {
  const parse = (hex: string) => {
    const h = hex.replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`mixHex expects #RRGGBB, got "${hex}"`);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const a = parse(base);
  const b = parse(overlay);
  const mixed = a.map((c, i) => Math.round(c * (1 - amount) + b[i] * amount));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
