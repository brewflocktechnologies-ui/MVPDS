/**
 * Material 3 → Canonical adapter.
 *
 * The only place in the system that knows Material vocabulary (md.sys.*, md.comp.*).
 * Material expresses interaction states as translucent "state layers"; the
 * canonical layer wants solid colours, so the adapter composites them here.
 */
import type { CanonicalTokenMap } from '../canonical';
import { completeCanonical, mixHex, sourceLookup, type DtcgTree } from './dtcg';

/** Material 3 source → canonical values it can express (derivable tokens may be omitted). */
export function material3Map(source: DtcgTree): Record<string, string> {
  const md = sourceLookup(source, 'material3');
  const c = (role: string) => md(`md.sys.color.${role}`);
  const n = (path: string) => Number(md(path));

  const hover = n('md.sys.state.hover-state-layer-opacity');
  const pressed = n('md.sys.state.pressed-state-layer-opacity');
  const disabledContent = n('md.sys.state.disabled-content-opacity');
  const disabledContainer = n('md.sys.state.disabled-container-opacity');

  const map: Record<string, string> = {
    // Brand — filled button uses primary with on-primary state layers
    'color.brand.background': c('primary'),
    'color.brand.background-hover': mixHex(c('primary'), c('on-primary'), hover),
    'color.brand.background-pressed': mixHex(c('primary'), c('on-primary'), pressed),
    'color.brand.foreground': c('primary'),
    'color.brand.stroke': c('primary'),

    // Foreground
    'color.foreground.1': c('on-surface'),
    'color.foreground.2': c('on-surface-variant'),
    // M3 specifies on-surface-variant for supporting/helper text; outline is a stroke role.
    'color.foreground.3': c('on-surface-variant'),
    'color.foreground.disabled': mixHex(c('surface'), c('on-surface'), disabledContent),
    'color.foreground.on-brand': c('on-primary'),

    // Background — outlined/text buttons take a primary-tinted state layer
    'color.background.1': c('surface'),
    'color.background.1-hover': mixHex(c('surface'), c('primary'), hover),
    'color.background.1-pressed': mixHex(c('surface'), c('primary'), pressed),
    'color.background.2': c('surface-container-low'),
    'color.background.3': c('surface-container'),
    'color.background.disabled': mixHex(c('surface'), c('on-surface'), disabledContainer),
    'color.background.subtle-hover': mixHex(c('surface'), c('primary'), hover),

    // Surface
    'color.surface.canvas': c('surface'),
    'color.surface.card': c('surface-container-low'),
    'color.surface.raised': c('surface-container'),

    // Status (success/warning come from M3 custom colours)
    'color.status.danger.foreground': c('error'),
    'color.status.danger.background': c('error-container'),
    'color.status.danger.border': c('error'),
    'color.status.success.foreground': md('md.ext.color.success'),
    'color.status.success.background': md('md.ext.color.success-container'),
    'color.status.warning.foreground': md('md.ext.color.warning'),
    'color.status.warning.background': md('md.ext.color.warning-container'),

    // Border
    'color.stroke.1': c('outline'),
    'color.stroke.2': c('outline-variant'),
    'color.stroke.accessible': c('outline'),
    'color.stroke.disabled': mixHex(c('surface'), c('on-surface'), disabledContainer),
    'stroke.width.thin': md('md.comp.outlined-text-field.outline-width'),
    'stroke.width.thick': md('md.comp.outlined-text-field.focus-outline-width'),

    // Focus — M3 focus indicator: secondary, 3dp
    'color.focus.stroke-outer': c('secondary'),
    'color.focus.stroke-inner': c('surface'),
    'focus.width': md('md.comp.focus-indicator.thickness'),

    // Typography — M3 has no semibold; labels use medium
    'font.family.base': md('md.sys.typescale.font'),
    'font.family.monospace': md('md.sys.typescale.font-mono'),
    'font.size.200': md('md.sys.typescale.body-small.size'),
    'font.size.300': md('md.sys.typescale.body-medium.size'),
    'font.size.400': md('md.sys.typescale.title-medium.size'),
    'font.size.500': md('md.sys.typescale.title-large.size'),
    'font.size.600': md('md.sys.typescale.headline-small.size'),
    'font.size.700': md('md.sys.typescale.headline-medium.size'),
    'font.weight.regular': md('md.sys.typescale.weight-regular'),
    'font.weight.medium': md('md.sys.typescale.weight-medium'),
    'font.weight.semibold': md('md.sys.typescale.weight-medium'),
    'font.weight.bold': md('md.sys.typescale.weight-bold'),
    'line-height.200': md('md.sys.typescale.body-small.line-height'),
    'line-height.300': md('md.sys.typescale.body-medium.line-height'),
    'line-height.400': md('md.sys.typescale.title-medium.line-height'),
    'line-height.600': md('md.sys.typescale.headline-small.line-height'),

    // Spacing
    'spacing.xxs': md('md.ext.spacing.unit-0-5'),
    'spacing.xs': md('md.ext.spacing.unit-1'),
    'spacing.s': md('md.ext.spacing.unit-2'),
    'spacing.m': md('md.ext.spacing.unit-3'),
    'spacing.l': md('md.ext.spacing.unit-4'),
    'spacing.xl': md('md.ext.spacing.unit-5'),
    'spacing.xxl': md('md.ext.spacing.unit-6'),
    'spacing.xxxl': md('md.ext.spacing.unit-8'),
    'size.control-height': md('md.comp.filled-button.container-height'),
    'size.input-height': md('md.comp.outlined-text-field.container-height'),
    'spacing.control-padding-x': md('md.comp.filled-button.leading-space'),

    // Radius — buttons are pill-shaped (full), fields extra-small, cards medium
    'radius.small': md('md.sys.shape.corner.extra-small'),
    'radius.medium': md('md.sys.shape.corner.small'),
    'radius.large': md('md.sys.shape.corner.medium'),
    'radius.xlarge': md('md.sys.shape.corner.large'),
    'radius.circular': md('md.sys.shape.corner.full'),
    'radius.control': md('md.sys.shape.corner.full'),
    'radius.input': md('md.sys.shape.corner.extra-small'),
    'radius.surface': md('md.sys.shape.corner.medium'),

    // Elevation
    'shadow.2': md('md.sys.elevation.level1'),
    'shadow.4': md('md.sys.elevation.level2'),
    'shadow.8': md('md.sys.elevation.level3'),
    'shadow.16': md('md.sys.elevation.level4'),
    'shadow.card': md('md.sys.elevation.level1'),
  };

  return map;
}

export function material3Adapter(source: DtcgTree): CanonicalTokenMap {
  return completeCanonical(material3Map(source), 'material3');
}
