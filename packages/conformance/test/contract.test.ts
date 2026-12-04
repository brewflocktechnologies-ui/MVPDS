/**
 * Component contract (src/contract.ts): every token it lists is canonical, and
 * every registered library's styles for a component reference each of them.
 */
import { describe, expect, it } from 'vitest';
import { canonicalTokenNames, cssVarName } from '@ds/tokens/canonical';
import { componentContract, contractComponentNames, contractNamesFor, contractTokens, type ContractApi } from '../src/contract';
import { componentLibraries, type ComponentLibrary } from '../src/libraries';
import { kindOf, libraryFile, read, stripComments } from './scan';
import { utilitiesFor } from './tailwind';

describe('component contract', () => {
  it('lists Button, Input and Card for every library, and the chat launcher for Lit only', () => {
    expect([...contractComponentNames].sort()).toEqual(['Button', 'Card', 'ChatLauncher', 'Input']);
    expect(contractNamesFor('react').sort()).toEqual(['Button', 'Card', 'Input']);
    expect(contractNamesFor('lit').sort()).toEqual(['Button', 'Card', 'ChatLauncher', 'Input']);
    const ids = new Set(componentLibraries.map((lib) => lib.id));
    for (const name of contractComponentNames) for (const id of componentContract[name].libraries ?? []) expect(ids, `${name}: ${id}`).toContain(id);
  });

  it('every contract token exists in the canonical list', () => {
    const canonical = new Set<string>(canonicalTokenNames);
    const unknown = contractComponentNames.flatMap((name) =>
      Object.entries(componentContract[name].parts).flatMap(([part, tokens]) =>
        tokens.filter((t) => !canonical.has(t)).map((t) => `${name}.${part}: ${t}`),
      ),
    );
    expect(unknown).toEqual([]);
  });

  it('every component has a root-level part with tokens and declares at least one state', () => {
    for (const name of contractComponentNames) {
      expect(contractTokens(name).length, name).toBeGreaterThan(0);
      expect(componentContract[name].states.length, name).toBeGreaterThan(0);
    }
  });
});

const cases = componentLibraries.flatMap((lib) => contractNamesFor(lib.id).map((name) => [lib.id, name, lib] as const));

/**
 * The CSS a component's styles produce. CSS / css-in-TS libraries: the style
 * sources themselves. Tailwind libraries: the utilities Tailwind generates for
 * the classes in those sources, compiled against the library's token theme, so a
 * token counts only when a class the component actually uses resolves to it.
 */
async function componentCss(lib: ComponentLibrary, paths: string[]): Promise<string> {
  const files = paths.map((path) => libraryFile(lib, path));
  if (lib.tailwind) return utilitiesFor(lib, files);
  return files.map((file) => stripComments(read(file), kindOf(file))).join('\n');
}

describe('libraries implement the contract tokens', () => {
  it.each(cases)('library "%s": %s styles reference every contract token', async (_id, name, lib) => {
    const entry = lib.components[name]!;
    expect(entry.styles.length, `${name} lists no style files`).toBeGreaterThan(0);
    const styles = await componentCss(lib, entry.styles);
    expect(styles, `${name} style files are empty or missing`).not.toBe('');
    const missing = contractTokens(name).filter((token) => {
      const v = cssVarName(token).replace(/[-.]/g, (c) => `\\${c}`);
      return !new RegExp(`${v}(?![\\w-])`).test(styles);
    });
    expect(missing).toEqual([]);
  });
});

/**
 * The public API a Lit component's source declares: every `@property` (its `attribute`, else the
 * lowercased property name, as Lit does; `attribute: false` has none) and its `@slot`, `@csspart`
 * and `@fires` doc tags, which the Custom Elements Manifest is generated from.
 */
export function declaredApi(source: string): ContractApi {
  const attributes: string[] = [];
  for (const m of source.matchAll(/@property\((\{[\s\S]*?\})?\)\s*accessor\s+(\w+)/g)) {
    const options = m[1] ?? '';
    if (/attribute:\s*false/.test(options)) continue;
    attributes.push(/attribute:\s*'([^']+)'/.exec(options)?.[1] ?? m[2]!.toLowerCase());
  }
  const tag = (name: string) => [...source.matchAll(new RegExp(`@${name}\\s+([\\w-]+)`, 'g'))].map((m) => m[1]!);
  return { attributes, slots: tag('slot'), parts: tag('csspart'), events: tag('fires') };
}

const apiCases = componentLibraries.flatMap((lib) =>
  contractNamesFor(lib.id)
    .filter((name) => componentContract[name].api)
    .map((name) => [lib.id, name, lib] as const),
);

describe('components declare exactly their contract API', () => {
  it('reads attributes, slots, parts and events from a Lit source', () => {
    const api = declaredApi(`
      /** @slot icon - x
 * @csspart badge - y
 * @fires ds-open-change - z */
      @property({ type: Boolean, reflect: true }) accessor open = false;
      @property({ attribute: 'badge-max' }) accessor badgeMax = 99;
      @property({ attribute: false }) accessor items = [];
      @property({ converter: { fromAttribute: (v) => v, toAttribute: (v) => v } }) accessor ring = 'none';
      @state() private accessor hidden = false;`);
    expect(api).toEqual({ attributes: ['open', 'badge-max', 'ring'], slots: ['icon'], parts: ['badge'], events: ['ds-open-change'] });
  });

  it.each(apiCases)('library "%s": %s', (_id, name, lib) => {
    const declared = declaredApi(read(libraryFile(lib, lib.components[name]!.source)));
    const expected = componentContract[name].api!;
    const sorted = (api: ContractApi) => Object.fromEntries(Object.entries(api).map(([k, v]) => [k, [...v].sort()]));
    expect(sorted(declared)).toEqual(sorted(expected));
  });
});
