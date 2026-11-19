/** WCAG 2.x contrast helpers, used by tests and the Token Inspector. */

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of a #RGB / #RRGGBB colour. */
export function luminance(hex: string): number {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`luminance expects a hex colour, got "${hex}"`);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two hex colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Text/background pairs the components actually render, with the minimum
 * WCAG AA ratio each must meet (4.5 for text, 3 for UI strokes/indicators).
 */
export const contrastPairs = [
  { fg: 'color.foreground.1', bg: 'color.surface.canvas', min: 4.5 },
  { fg: 'color.foreground.1', bg: 'color.surface.card', min: 4.5 },
  { fg: 'color.foreground.2', bg: 'color.surface.card', min: 4.5 },
  { fg: 'color.foreground.1', bg: 'color.background.1', min: 4.5 },
  { fg: 'color.foreground.on-brand', bg: 'color.brand.background', min: 4.5 },
  { fg: 'color.brand.foreground', bg: 'color.surface.card', min: 4.5 },
  { fg: 'color.status.danger.foreground', bg: 'color.surface.card', min: 4.5 },
  { fg: 'color.brand.stroke', bg: 'color.background.1', min: 3 },
  { fg: 'color.focus.stroke-outer', bg: 'color.surface.canvas', min: 3 },
] as const;
