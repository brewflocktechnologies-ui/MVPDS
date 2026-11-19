import type { ColorMode } from '@ds/tokens';
import type { Seed } from '../generate/generator';
import { importDtcg, type DtcgDocument, type DtcgModeSource, type TokenMapping } from './dtcg';
import { importPreset } from './preset';
import { resolveModes, type ResolverDocument } from './resolver';
import { importShadcnCss } from './shadcn';
import { emptyImport, type ImportResult } from './types';

/** Everything a tenant can bring. */
export type ImportInput =
  | { format: 'dtcg'; modes: Partial<Record<ColorMode, DtcgModeSource>> }
  | { format: 'dtcg-resolver'; resolver: ResolverDocument; files?: Record<string, DtcgDocument> }
  | { format: 'shadcn-css'; css: string }
  | { format: 'preset'; preset: string; modes: Partial<Record<ColorMode, DtcgModeSource>> }
  /** Brand basics only: nothing is imported, the generator makes every value. */
  | { format: 'seed'; seed: Seed };

/** Runs the importer for `source`. `mapping` applies to DTCG sources only. */
export function importSource(source: ImportInput, mapping?: TokenMapping): ImportResult {
  if (mapping && source.format !== 'dtcg' && source.format !== 'dtcg-resolver') {
    const result = runImporter(source);
    result.warnings.push({ token: 'mapping', reason: `mapping is ignored for ${source.format} sources` });
    return result;
  }
  return runImporter(source, mapping);
}

function runImporter(source: ImportInput, mapping?: TokenMapping): ImportResult {
  switch (source.format) {
    case 'dtcg':
      return importDtcg(source.modes, mapping);
    case 'dtcg-resolver':
      try {
        return importDtcg(resolveModes(source.resolver, source.files), mapping);
      } catch (err) {
        return { ...emptyImport(), errors: [{ token: 'resolver', reason: (err as Error).message }] };
      }
    case 'shadcn-css':
      return importShadcnCss(source.css);
    case 'preset':
      return importPreset(source.preset, source.modes);
    case 'seed':
      return emptyImport();
    default:
      return { ...emptyImport(), errors: [{ token: 'source', reason: `unknown source format "${String((source as { format: unknown }).format)}"` }] };
  }
}

export type { DtcgDocument, DtcgModeSource, ResolverDocument, TokenMapping };
export type { ImportedMode, ImportedToken, ImportResult, Issue } from './types';
export { importDtcg, importPreset, importShadcnCss, resolveModes };
