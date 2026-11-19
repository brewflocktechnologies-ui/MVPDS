/**
 * shadcn/ui theme CSS importer. Reads the custom properties of `:root` (light) and
 * `.dark` (dark) with the CSS tokenizer; everything else is skipped and reported.
 * The CSS is parsed, never passed through: each mapped value is resolved to plain
 * text here and sanitized by the compiler like any other import.
 *
 * Import-time conversions, each reported as a warning:
 *   - `var(--x)` resolves to another declared variable (`.dark` falls back to `:root`)
 *     or to a canonical `--ds-*` token mapped from this stylesheet; fallbacks are not supported;
 *   - bare HSL channels (`222.2 47.4% 11.2%`, shadcn ≤ v3) become `hsl(…)`;
 *   - a rem `--radius` becomes px at shadcn's 16px root;
 *   - translucent colours (shadcn v4 dark `--border: oklch(1 0 0 / 10%)`) are
 *     composited over the mode's `--background`, because canonical colours are opaque.
 */
import { canonicalTokens, cssVarName, type ColorMode } from '@ds/tokens';
import { parseStylesheet, type Declaration } from '../css/stylesheet';
import { serialize, significant, type CssToken } from '../css/tokenizer';
import { compositeOver, toHex } from '../values/color';
import { parseColorValue } from '../values/sanitize';
import { shadcnBackdrop, shadcnToCanonical } from './shadcn-map';
import { emptyImport, unmappedOf, type ImportedMode, type ImportResult } from './types';

const modeSelectors: Record<string, ColorMode> = { ':root': 'light', '.dark': 'dark' };
const canonicalTypes = new Map<string, string>(canonicalTokens.map((d) => [d.name, d.type]));
const canonicalByVar = new Map(Object.entries(shadcnToCanonical).map(([v, c]) => [cssVarName(c), v]));
const BARE_HSL = /^-?[\d.]+(?:deg)?\s+[\d.]+%\s+[\d.]+%$/;
const ROOT_FONT_SIZE_PX = 16;

type Lookup = (name: string) => CssToken[] | undefined;

/** Replaces every `var(--x)` with the resolved text of `--x`, recursively, detecting cycles. */
function resolveVars(tokens: CssToken[], lookup: Lookup, chain: string[]): string {
  let out = '';
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'function' || t.value !== 'var') {
      out += t.raw;
      continue;
    }
    const close = tokens.findIndex((x, j) => j > i && x.type === ')');
    const args = significant(tokens.slice(i + 1, close === -1 ? tokens.length : close));
    if (close === -1 || args.length !== 1 || args[0].type !== 'ident' || !args[0].value.startsWith('--')) {
      throw new Error(`unsupported var() "${serialize(tokens.slice(i, close + 1))}" (fallbacks are not supported)`);
    }
    const name = args[0].value;
    if (chain.includes(name)) throw new Error(`var() cycle: ${[...chain, name].join(' → ')}`);
    const target = lookup(name);
    if (!target) throw new Error(`var(${name}) does not resolve to a declared variable or a mapped canonical token`);
    out += resolveVars(target, lookup, [...chain, name]);
    i = close;
  }
  return out.trim();
}

/** Applies the import-time conversions for one mapped value; returns the value to sanitize. */
function convert(text: string, type: string, backdrop: string | undefined, note: (reason: string) => void): string {
  if (type === 'color') {
    const color = BARE_HSL.test(text) ? `hsl(${text})` : text;
    if (color !== text) note(`bare HSL channels read as hsl(${text})`);
    const parsed = parseColorValue(color);
    if (!parsed.ok || parsed.rgba.alpha >= 1) return color;
    const under = backdrop === undefined ? undefined : parseColorValue(backdrop);
    if (!under?.ok || under.rgba.alpha < 1) return color; // the sanitizer reports the translucent value
    const hex = toHex(compositeOver(parsed.rgba, under.rgba));
    note(`translucent ${color} composited over ${shadcnBackdrop} to ${hex}`);
    return hex;
  }
  const rem = /^(\d*\.?\d+)rem$/.exec(text);
  if (type === 'dimension' && rem) {
    const px = `${Number(rem[1]) * ROOT_FONT_SIZE_PX}px`;
    note(`${text} converted to ${px} (${ROOT_FONT_SIZE_PX}px root)`);
    return px;
  }
  return text;
}

export function importShadcnCss(css: string): ImportResult {
  const result = emptyImport();
  const sheet = parseStylesheet(css);
  const declared: Partial<Record<ColorMode, Map<string, Declaration>>> = {};
  for (const rule of sheet.rules) {
    const mode = modeSelectors[rule.selector];
    if (!mode) {
      result.warnings.push({ token: rule.selector, reason: 'rule ignored (only :root and .dark are read)' });
      continue;
    }
    const decls = (declared[mode] ??= new Map());
    for (const d of rule.declarations) decls.set(d.name, d);
  }
  result.warnings.push(...sheet.skipped.map((s) => ({ token: 'stylesheet', reason: `skipped ${s}` })));

  const seen: string[] = [];
  const used = new Set<string>();
  for (const mode of ['light', 'dark'] as const) {
    const decls = declared[mode];
    if (!decls) continue;
    const lookup: Lookup = (name) => {
      const own = decls.get(name) ?? declared.light?.get(name);
      if (own) return own.value;
      const shadcnName = canonicalByVar.get(name);
      return shadcnName ? lookup(shadcnName) : undefined;
    };
    const resolve = (name: string) => resolveVars(lookup(name) ?? [], lookup, [name]);
    seen.push(...decls.keys());
    // As in the cascade, `.dark` only overrides: every `:root` variable also applies in dark.
    const names = new Set([...(declared.light?.keys() ?? []), ...decls.keys()]);
    const imported: ImportedMode = {};
    for (const name of names) {
      const canonical = shadcnToCanonical[name];
      if (!canonical) continue;
      used.add(name);
      const note = (reason: string) => result.warnings.push({ token: name, mode, reason });
      try {
        const backdrop = lookup(shadcnBackdrop) ? resolve(shadcnBackdrop) : undefined;
        imported[canonical] = { value: convert(resolve(name), canonicalTypes.get(canonical)!, backdrop, note), source: name };
      } catch (err) {
        result.errors.push({ token: name, mode, reason: (err as Error).message });
      }
    }
    result.modes[mode] = imported;
  }
  result.unmapped = unmappedOf(seen, used);
  return result;
}
