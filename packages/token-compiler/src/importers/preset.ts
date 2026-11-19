/**
 * Vendor setups through the existing preset adapters (`material3Map`, `fluent2Map`,
 * and the identity map for sources authored in canonical names). The adapters are
 * the only code that knows vendor vocabulary; this importer just runs them per mode
 * and turns their failures into diagnostics. Adapters report missing source tokens
 * but not unused ones, so `unmapped` is always empty here.
 */
import { colorModes, type ColorMode } from '@ds/tokens';
import { mergeDtcg, themeSources, type DtcgTree } from '@ds/tokens/adapters';
import type { DtcgModeSource } from './dtcg';
import { errorMessage } from '../util';
import { emptyImport, type ImportResult } from './types';

export const presetAdapterIds = themeSources.map((s) => s.id);

export function importPreset(preset: string, modes: Partial<Record<ColorMode, DtcgModeSource>>): ImportResult {
  const result = emptyImport();
  const adapter = themeSources.find((s) => s.id === preset);
  if (!adapter) {
    result.errors.push({ token: preset, reason: `no preset adapter "${preset}" (known: ${presetAdapterIds.join(', ')})` });
    return result;
  }
  for (const mode of colorModes) {
    const source = modes[mode];
    if (!source) continue;
    try {
      const map = adapter.map(mergeDtcg(...((Array.isArray(source) ? source : [source]) as DtcgTree[])));
      result.modes[mode] = Object.fromEntries(Object.entries(map).map(([name, value]) => [name, { value, source: `${preset}:${name}` }]));
    } catch (err) {
      result.errors.push({ token: preset, mode, reason: errorMessage(err) });
    }
  }
  return result;
}
