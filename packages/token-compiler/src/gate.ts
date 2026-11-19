/**
 * Contrast step of the publish gate: WCAG AA on every `contrastPairs` entry in every
 * mode (with the shared vendor-exception rule from `@ds/tokens`), plus, for each
 * failure, the nearest passing tone on the same HCT palette.
 */
import { colorModes, contrastRatio, evaluateContrast, type CanonicalTokenName, type ColorMode, type ContrastResult, type DesignSystem } from '@ds/tokens';
import { hctOf, paletteFrom, round2, toneHex } from './generate/palette';

export interface Suggestion {
  mode: ColorMode;
  fg: CanonicalTokenName;
  bg: CanonicalTokenName;
  min: number;
  /** The failing ratio. */
  ratio: number;
  /** The token to change: the foreground, or the background when that is nearer. */
  token: CanonicalTokenName;
  current: string;
  suggested: string;
  /** Contrast after the change. */
  suggestedRatio: number;
  palette: { hue: number; chroma: number };
  tone: { from: number; to: number };
}

/** Nearest tone (by distance from `hex`'s own tone) on `hex`'s palette that reaches `min` against `other`. */
function nearestPassingTone(hex: string, other: string, min: number) {
  const { hue, chroma, tone } = hctOf(hex);
  const palette = paletteFrom(hue, chroma);
  const start = Math.round(tone);
  for (let distance = 0; distance <= 100; distance++) {
    for (const candidate of [start - distance, start + distance]) {
      if (candidate < 0 || candidate > 100) continue;
      const suggested = toneHex(palette, candidate);
      const ratio = contrastRatio(suggested, other);
      if (ratio >= min) return { suggested, ratio, distance, hue: round2(hue), chroma: round2(chroma), from: round2(tone), to: candidate };
    }
  }
  return undefined; // unreachable: tone 0 or 100 (black or white) clears 4.5:1 against any colour
}

export function suggestFix(tokens: Record<CanonicalTokenName, string>, failure: ContrastResult): Suggestion | undefined {
  const { mode, fg, bg, min, ratio } = failure;
  const options = [
    { token: fg, fix: nearestPassingTone(tokens[fg], tokens[bg], min) },
    { token: bg, fix: nearestPassingTone(tokens[bg], tokens[fg], min) },
  ].filter((o) => o.fix !== undefined);
  // Prefer the foreground; change the background only when it is strictly nearer.
  const best = options.reduce((a, b) => (b.fix!.distance < a.fix!.distance ? b : a), options[0]);
  if (!best) return undefined;
  const fix = best.fix!;
  return {
    mode,
    fg,
    bg,
    min,
    ratio,
    token: best.token,
    current: tokens[best.token],
    suggested: fix.suggested,
    suggestedRatio: fix.ratio,
    palette: { hue: fix.hue, chroma: fix.chroma },
    tone: { from: fix.from, to: fix.to },
  };
}

export interface ContrastGate {
  results: ContrastResult[];
  suggestions: Suggestion[];
  passed: boolean;
}

export function contrastGate(system: DesignSystem): ContrastGate {
  const results = colorModes.flatMap((mode) => evaluateContrast(system, mode));
  const suggestions = results
    .filter((r) => !r.pass)
    .map((r) => suggestFix(system.tokens[r.mode], r))
    .filter((s): s is Suggestion => s !== undefined);
  return { results, suggestions, passed: results.every((r) => r.pass) };
}
