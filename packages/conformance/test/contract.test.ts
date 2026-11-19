/**
 * Component contract (src/contract.ts): every token it lists is canonical, and
 * every registered library's styles for a component reference each of them.
 */
import { describe, expect, it } from 'vitest';
import { canonicalTokenNames, cssVarName } from '@ds/tokens/canonical';
import { componentContract, contractComponentNames, contractTokens } from '../src/contract';
import { componentLibraries } from '../src/libraries';
import { kindOf, libraryFile, read, stripComments } from './scan';

describe('component contract', () => {
  it('lists Button, Input and Card', () => {
    expect([...contractComponentNames].sort()).toEqual(['Button', 'Card', 'Input']);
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

const cases = componentLibraries.flatMap((lib) => contractComponentNames.map((name) => [lib.id, name, lib] as const));

describe('libraries implement the contract tokens', () => {
  it.each(cases)('library "%s": %s styles reference every contract token', (_id, name, lib) => {
    const entry = lib.components[name];
    expect(entry.styles.length, `${name} lists no style files`).toBeGreaterThan(0);
    const styles = entry.styles
      .map((path) => {
        const file = libraryFile(lib, path);
        return stripComments(read(file), kindOf(file));
      })
      .join('\n');
    expect(styles, `${name} style files are empty or missing`).not.toBe('');
    const missing = contractTokens(name).filter((token) => {
      const v = cssVarName(token).replace(/[-.]/g, (c) => `\\${c}`);
      return !new RegExp(`${v}(?![\\w-])`).test(styles);
    });
    expect(missing).toEqual([]);
  });
});
