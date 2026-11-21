/**
 * The client's checks against what the platform really publishes: the compiled artifacts of every built-in design
 * system (`pnpm tokens` output, produced by the same emitter as a Studio publish). A check that is stricter than the
 * real format would reject real tenants; this fails first, with the system and the reason.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fetchCatalog } from '../src/catalog';
import { config, entry } from './helpers';

const dist = join(dirname(createRequire(import.meta.url).resolve('@ds/tokens/systems.json')), 'ds');
const ids = readdirSync(dist, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name);

const read = (id: string, file: string) => {
  const version = (JSON.parse(readFileSync(join(dist, id, 'current.json'), 'utf8')) as { version: string }).version;
  return { version, text: readFileSync(join(dist, id, version, file), 'utf8') };
};

describe('real compiled artifacts', () => {
  it('there are built-in systems to check', () => {
    expect(existsSync(dist)).toBe(true);
    expect(ids).toEqual(expect.arrayContaining(['default', 'material3', 'fluent2']));
  });

  it("every built-in system but Default loads through fetchCatalog with no warning (css, tokens and manifest pass the client's checks)", async () => {
    // Default alone also paints `:root` (so an unattributed page is themed): a privilege of the built-in, never a tenant's.
    const checked = ids.filter((id) => id !== 'default');
    const list = { systems: checked.map((id) => entry(id, { version: read(id, 'manifest.json').version })) };
    const send: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/api/design-systems')) return new Response(JSON.stringify(list));
      const match = /\/ds\/([^/]+)\/[^/]+\/(manifest\.json|tokens\.json|tokens\.css)$/.exec(url);
      return match ? new Response(read(match[1], match[2]).text) : new Response('missing', { status: 404 });
    };
    const catalog = await fetchCatalog(config(), { fetch: send });
    expect(catalog.error).toBeUndefined();
    expect(catalog.warnings).toEqual([]);
    expect(catalog.systems.map((s) => s.id).sort()).toEqual([...checked].sort());
    expect(checked.length).toBeGreaterThanOrEqual(8); // Material 3, Fluent 2 and every fixture tenant over each preset
  });

  it('refuses a tenant system that paints :root, as only the built-in Default does (it would restyle the whole page it is injected into)', async () => {
    const send: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/api/design-systems')) return new Response(JSON.stringify({ systems: [entry('default', { version: read('default', 'manifest.json').version })] }));
      const match = /\/ds\/default\/[^/]+\/(manifest\.json|tokens\.json|tokens\.css)$/.exec(url);
      return match ? new Response(read('default', match[1]).text) : new Response('missing', { status: 404 });
    };
    const catalog = await fetchCatalog(config(), { fetch: send });
    expect(catalog.systems).toEqual([]);
    expect(catalog.warnings).toEqual(['default: tokens.css selector ":root" is not scoped to default']);
  });
});
