/**
 * Ids of the built-in design systems, read from the compiled catalog in Node
 * (the Vite config and the e2e suites; the browser imports `@ds/tokens/catalog`).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

export function builtInSystemIds(): string[] {
  const catalog = createRequire(import.meta.url).resolve('@ds/tokens/systems.json');
  return (JSON.parse(readFileSync(catalog, 'utf8')) as { systems: { manifest: { id: string } }[] }).systems.map(
    (s) => s.manifest.id,
  );
}
