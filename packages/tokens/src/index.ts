/**
 * @ds/tokens public API.
 *
 * Theme and tenant values come from the Style Dictionary output in `dist/json`,
 * produced by `pnpm --filter @ds/tokens build` (adapters → canonical DTCG → SD).
 */
import type { CanonicalTokenMap } from './canonical';
import defaultTheme from '../dist/json/themes/default.json';
import material3Theme from '../dist/json/themes/material3.json';
import fluent2Theme from '../dist/json/themes/fluent2.json';
import platformTenant from '../dist/json/tenants/platform.json';
import acmeTenant from '../dist/json/tenants/acme.json';
import globexTenant from '../dist/json/tenants/globex.json';

export * from './canonical';

export type ThemeId = 'default' | 'material3' | 'fluent2';
export type TenantId = 'platform' | 'acme' | 'globex';

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  description: string;
  /** Which adapter produced the canonical values. */
  adapter: string;
}

export interface TenantMeta {
  id: TenantId;
  name: string;
  tagline: string;
}

export const themeList: ThemeMeta[] = [
  { id: 'default', label: 'Default', description: 'Platform default theme, authored directly in canonical tokens.', adapter: 'identity' },
  { id: 'material3', label: 'Material 3', description: 'Google Material Design 3 baseline, mapped via the Material 3 adapter.', adapter: 'material3' },
  { id: 'fluent2', label: 'Fluent 2', description: 'Microsoft Fluent 2 web light theme, mapped via the Fluent 2 adapter.', adapter: 'fluent2' },
];

export const tenantList: TenantMeta[] = [
  { id: 'platform', name: 'Platform', tagline: 'No tenant overrides — pure theme' },
  { id: 'acme', name: 'Acme Corp', tagline: 'Orange brand override' },
  { id: 'globex', name: 'Globex', tagline: 'Magenta brand override' },
];

export const themeTokens: Record<ThemeId, CanonicalTokenMap> = {
  default: defaultTheme as CanonicalTokenMap,
  material3: material3Theme as CanonicalTokenMap,
  fluent2: fluent2Theme as CanonicalTokenMap,
};

export const tenantOverrides: Record<TenantId, Partial<CanonicalTokenMap>> = {
  platform: platformTenant as Partial<CanonicalTokenMap>,
  acme: acmeTenant as Partial<CanonicalTokenMap>,
  globex: globexTenant as Partial<CanonicalTokenMap>,
};

export const themeIds: ThemeId[] = themeList.map((t) => t.id);
export const tenantIds: TenantId[] = tenantList.map((t) => t.id);
