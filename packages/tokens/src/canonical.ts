/**
 * Canonical Semantic Layer.
 *
 * The single vocabulary every component speaks. Seeded from Fluent 2 semantics
 * (see DECISIONS.md) but vendor-neutral in naming: components reference only
 * these names, as CSS custom properties `--ds-<name with dots as dashes>`.
 *
 * Every external design system (Material 3, Fluent 2, future Carbon...) reaches
 * this layer only through an adapter that must produce a value for EVERY token
 * listed here — no more, no less.
 */

/**
 * Version of the canonical contract (semver). Minor versions only ADD tokens,
 * and every token added after 1.0.0 must have a derive rule (see derive.ts), so
 * design systems published against an older version keep compiling.
 */
export const canonicalVersion = '1.1.0';

export type CanonicalDomain =
  | 'Brand'
  | 'Foreground'
  | 'Background'
  | 'Surface'
  | 'Status'
  | 'Border'
  | 'Focus'
  | 'Typography'
  | 'Spacing'
  | 'Radius'
  | 'Elevation';

export type CanonicalType = 'color' | 'dimension' | 'fontFamily' | 'fontWeight' | 'number' | 'shadow';

export interface CanonicalTokenDef {
  /** Dot path, e.g. `color.brand.background`. */
  name: string;
  domain: CanonicalDomain;
  type: CanonicalType;
  description: string;
  /** The Fluent 2 alias token this canonical name was seeded from. */
  seed: string;
  /** Canonical version that introduced the token. */
  since: string;
}

const t = (
  name: string,
  domain: CanonicalDomain,
  type: CanonicalType,
  seed: string,
  description: string,
  since = '1.0.0',
): CanonicalTokenDef => ({ name, domain, type, seed, description, since });

export const canonicalTokens = [
  // Brand
  t('color.brand.background', 'Brand', 'color', 'colorBrandBackground', 'Primary action fill'),
  t('color.brand.background-hover', 'Brand', 'color', 'colorBrandBackgroundHover', 'Primary action fill, hovered'),
  t('color.brand.background-pressed', 'Brand', 'color', 'colorBrandBackgroundPressed', 'Primary action fill, pressed'),
  t('color.brand.foreground', 'Brand', 'color', 'colorBrandForeground1', 'Brand-coloured text and icons, links'),
  t('color.brand.stroke', 'Brand', 'color', 'colorBrandStroke1', 'Brand-coloured stroke, e.g. active input indicator'),

  // Foreground
  t('color.foreground.1', 'Foreground', 'color', 'colorNeutralForeground1', 'Primary text'),
  t('color.foreground.2', 'Foreground', 'color', 'colorNeutralForeground2', 'Secondary text'),
  t('color.foreground.3', 'Foreground', 'color', 'colorNeutralForeground3', 'Tertiary / hint text'),
  t('color.foreground.disabled', 'Foreground', 'color', 'colorNeutralForegroundDisabled', 'Disabled text'),
  t('color.foreground.on-brand', 'Foreground', 'color', 'colorNeutralForegroundOnBrand', 'Text on brand fill'),

  // Background (controls)
  t('color.background.1', 'Background', 'color', 'colorNeutralBackground1', 'Default control background'),
  t('color.background.1-hover', 'Background', 'color', 'colorNeutralBackground1Hover', 'Control background, hovered'),
  t('color.background.1-pressed', 'Background', 'color', 'colorNeutralBackground1Pressed', 'Control background, pressed'),
  t('color.background.2', 'Background', 'color', 'colorNeutralBackground2', 'Secondary background'),
  t('color.background.3', 'Background', 'color', 'colorNeutralBackground3', 'Tertiary background'),
  t('color.background.disabled', 'Background', 'color', 'colorNeutralBackgroundDisabled', 'Disabled control background'),
  t('color.background.subtle-hover', 'Background', 'color', 'colorSubtleBackgroundHover', 'Subtle (transparent) control, hovered'),

  // Surface
  t('color.surface.canvas', 'Surface', 'color', 'colorNeutralBackground2', 'Application canvas behind content'),
  t('color.surface.card', 'Surface', 'color', 'colorNeutralBackground1', 'Card / container surface'),
  t('color.surface.raised', 'Surface', 'color', 'colorNeutralBackground1', 'Raised chrome: header, navigation'),

  // Status
  t('color.status.danger.foreground', 'Status', 'color', 'colorStatusDangerForeground1', 'Error text'),
  t('color.status.danger.background', 'Status', 'color', 'colorStatusDangerBackground1', 'Error tint background'),
  t('color.status.danger.border', 'Status', 'color', 'colorStatusDangerBorder2', 'Error stroke'),
  t('color.status.success.foreground', 'Status', 'color', 'colorStatusSuccessForeground1', 'Success text'),
  t('color.status.success.background', 'Status', 'color', 'colorStatusSuccessBackground1', 'Success tint background'),
  t('color.status.warning.foreground', 'Status', 'color', 'colorStatusWarningForeground1', 'Warning text'),
  t('color.status.warning.background', 'Status', 'color', 'colorStatusWarningBackground1', 'Warning tint background'),
  t('color.status.success.border', 'Status', 'color', 'colorStatusSuccessBorder1', 'Success stroke', '1.1.0'),
  t('color.status.warning.border', 'Status', 'color', 'colorStatusWarningBorder1', 'Warning stroke', '1.1.0'),

  // Border
  t('color.stroke.1', 'Border', 'color', 'colorNeutralStroke1', 'Control border'),
  t('color.stroke.2', 'Border', 'color', 'colorNeutralStroke2', 'Divider / card border'),
  t('color.stroke.accessible', 'Border', 'color', 'colorNeutralStrokeAccessible', 'High-contrast stroke, e.g. input underline'),
  t('color.stroke.disabled', 'Border', 'color', 'colorNeutralStrokeDisabled', 'Disabled border'),
  t('stroke.width.thin', 'Border', 'dimension', 'strokeWidthThin', 'Default stroke width'),
  t('stroke.width.thick', 'Border', 'dimension', 'strokeWidthThick', 'Emphasis stroke width'),

  // Focus
  t('color.focus.stroke-outer', 'Focus', 'color', 'colorStrokeFocus2', 'Outer focus ring'),
  t('color.focus.stroke-inner', 'Focus', 'color', 'colorStrokeFocus1', 'Inner focus ring'),
  t('focus.width', 'Focus', 'dimension', 'strokeWidthThick', 'Focus ring width'),

  // Typography
  t('font.family.base', 'Typography', 'fontFamily', 'fontFamilyBase', 'UI font stack'),
  t('font.family.monospace', 'Typography', 'fontFamily', 'fontFamilyMonospace', 'Code font stack'),
  t('font.size.200', 'Typography', 'dimension', 'fontSizeBase200', 'Caption'),
  t('font.size.300', 'Typography', 'dimension', 'fontSizeBase300', 'Body / control label'),
  t('font.size.400', 'Typography', 'dimension', 'fontSizeBase400', 'Subtitle'),
  t('font.size.500', 'Typography', 'dimension', 'fontSizeBase500', 'Title 3'),
  t('font.size.600', 'Typography', 'dimension', 'fontSizeBase600', 'Title 2'),
  t('font.size.700', 'Typography', 'dimension', 'fontSizeHero700', 'Title 1 / display'),
  t('font.weight.regular', 'Typography', 'fontWeight', 'fontWeightRegular', 'Body weight'),
  t('font.weight.medium', 'Typography', 'fontWeight', 'fontWeightMedium', 'Medium weight'),
  t('font.weight.semibold', 'Typography', 'fontWeight', 'fontWeightSemibold', 'Control label / heading weight'),
  t('font.weight.bold', 'Typography', 'fontWeight', 'fontWeightBold', 'Strong emphasis'),
  t('line-height.200', 'Typography', 'dimension', 'lineHeightBase200', 'Caption line height'),
  t('line-height.300', 'Typography', 'dimension', 'lineHeightBase300', 'Body line height'),
  t('line-height.400', 'Typography', 'dimension', 'lineHeightBase400', 'Subtitle line height'),
  t('line-height.600', 'Typography', 'dimension', 'lineHeightBase600', 'Title line height'),

  // Spacing
  t('spacing.xxs', 'Spacing', 'dimension', 'spacingHorizontalXXS', '2px scale step'),
  t('spacing.xs', 'Spacing', 'dimension', 'spacingHorizontalXS', '4px scale step'),
  t('spacing.s', 'Spacing', 'dimension', 'spacingHorizontalS', '8px scale step'),
  t('spacing.m', 'Spacing', 'dimension', 'spacingHorizontalM', '12px scale step'),
  t('spacing.l', 'Spacing', 'dimension', 'spacingHorizontalL', '16px scale step'),
  t('spacing.xl', 'Spacing', 'dimension', 'spacingHorizontalXL', '20px scale step'),
  t('spacing.xxl', 'Spacing', 'dimension', 'spacingHorizontalXXL', '24px scale step'),
  t('spacing.xxxl', 'Spacing', 'dimension', 'spacingHorizontalXXXL', '32px scale step'),
  t('size.control-height', 'Spacing', 'dimension', 'controlHeightMedium', 'Height of buttons'),
  t('size.input-height', 'Spacing', 'dimension', 'controlHeightMedium', 'Height of text inputs'),
  t('spacing.control-padding-x', 'Spacing', 'dimension', 'spacingHorizontalM', 'Horizontal padding inside controls'),
  t('size.unit', 'Spacing', 'dimension', 'spacingHorizontalXS', 'Density base unit (drives Tailwind --spacing)', '1.1.0'),

  // Radius
  t('radius.small', 'Radius', 'dimension', 'borderRadiusSmall', 'Small radius'),
  t('radius.medium', 'Radius', 'dimension', 'borderRadiusMedium', 'Medium radius'),
  t('radius.large', 'Radius', 'dimension', 'borderRadiusLarge', 'Large radius'),
  t('radius.xlarge', 'Radius', 'dimension', 'borderRadiusXLarge', 'Extra large radius'),
  t('radius.circular', 'Radius', 'dimension', 'borderRadiusCircular', 'Fully rounded'),
  t('radius.control', 'Radius', 'dimension', 'borderRadiusMedium', 'Radius of buttons'),
  t('radius.input', 'Radius', 'dimension', 'borderRadiusMedium', 'Radius of text inputs'),
  t('radius.surface', 'Radius', 'dimension', 'borderRadiusLarge', 'Radius of cards'),

  // Elevation
  t('shadow.2', 'Elevation', 'shadow', 'shadow2', 'Lowest elevation'),
  t('shadow.4', 'Elevation', 'shadow', 'shadow4', 'Card elevation'),
  t('shadow.8', 'Elevation', 'shadow', 'shadow8', 'Raised elevation'),
  t('shadow.16', 'Elevation', 'shadow', 'shadow16', 'Overlay elevation'),
  t('shadow.card', 'Elevation', 'shadow', 'shadow4', 'Elevation used by Card'),
] as const satisfies readonly CanonicalTokenDef[];

export type CanonicalTokenName = (typeof canonicalTokens)[number]['name'];

/** A fully resolved canonical theme: every canonical token → CSS value string. */
export type CanonicalTokenMap = Record<CanonicalTokenName, string>;

export const canonicalTokenNames: CanonicalTokenName[] = canonicalTokens.map((d) => d.name);

/**
 * Colour modes. Every theme and every tenant supplies a value set per mode;
 * colour and elevation tokens vary by mode, everything else is shared.
 */
export const colorModes = ['light', 'dark'] as const;
export type ColorMode = (typeof colorModes)[number];

export const canonicalDomains: CanonicalDomain[] = [
  'Brand',
  'Foreground',
  'Background',
  'Surface',
  'Status',
  'Border',
  'Focus',
  'Typography',
  'Spacing',
  'Radius',
  'Elevation',
];

/** `color.brand.background` → `--ds-color-brand-background` */
export function cssVarName(name: string): string {
  return `--ds-${name.replace(/\./g, '-')}`;
}

/** `color.brand.background` → `var(--ds-color-brand-background)` */
export function cssVar(name: CanonicalTokenName): string {
  return `var(${cssVarName(name)})`;
}
