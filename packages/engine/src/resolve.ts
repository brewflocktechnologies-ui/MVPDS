/**
 * Token Engine: resolves (theme × tenant × mode) into a canonical token map and
 * applies it to the DOM as `--ds-*` custom properties. Pure functions here;
 * React bindings live in ./react.tsx.
 */
import {
  canonicalTokenNames,
  cssVarName,
  tenantOverrides,
  themeTokens,
  type CanonicalTokenMap,
  type ColorMode,
  type TenantId,
  type ThemeId,
} from '@ds/tokens';

export interface ResolvedToken {
  name: string;
  cssVar: string;
  value: string;
  /** Where the value came from. */
  source: 'theme' | 'tenant';
}

/** Theme values for the mode, with the tenant's partial overrides for that mode on top. */
export function resolveTokens(theme: ThemeId, tenant: TenantId, mode: ColorMode = 'light'): CanonicalTokenMap {
  const base = themeTokens[theme]?.[mode];
  if (!base) throw new Error(`Unknown theme/mode "${theme}.${mode}"`);
  const overrides = tenantOverrides[tenant]?.[mode];
  if (!overrides) throw new Error(`Unknown tenant/mode "${tenant}.${mode}"`);
  return { ...base, ...overrides } as CanonicalTokenMap;
}

/** Detailed resolution for the Token Inspector. Ordered by canonical schema. */
export function resolveTokensDetailed(theme: ThemeId, tenant: TenantId, mode: ColorMode = 'light'): ResolvedToken[] {
  const resolved = resolveTokens(theme, tenant, mode);
  const overrides = tenantOverrides[tenant][mode];
  return canonicalTokenNames.map((name) => ({
    name,
    cssVar: cssVarName(name),
    value: resolved[name],
    source: name in overrides ? 'tenant' : 'theme',
  }));
}

/** Canonical map → `{ '--ds-color-brand-background': '#0f6cbd', ... }` */
export function toCssVariables(tokens: Partial<CanonicalTokenMap>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(tokens)) {
    if (value !== undefined) out[cssVarName(name)] = value;
  }
  return out;
}

/** Writes every canonical token onto an element's inline style. No reload needed. */
export function applyTokens(target: HTMLElement, tokens: Partial<CanonicalTokenMap>): void {
  for (const [prop, value] of Object.entries(toCssVariables(tokens))) {
    target.style.setProperty(prop, value);
  }
}
