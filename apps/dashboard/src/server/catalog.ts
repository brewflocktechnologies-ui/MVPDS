/** Built-in data the Studio compiles against (one definition each, for the app, the CLI and tests). */
import { canonicalTokenNames, presetList } from '@ds/tokens';
import { builtInSystems } from '@ds/tokens/catalog';

/** The presets a draft may extend (Default, Material 3, Fluent 2). */
export const presets = builtInSystems.filter((s) => presetList.some((p) => p.id === s.manifest.id));

export const canonicalNames: ReadonlySet<string> = new Set(canonicalTokenNames);
