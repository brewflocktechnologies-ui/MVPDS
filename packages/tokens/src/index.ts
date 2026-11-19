/**
 * @ds/tokens public API.
 *
 * Theme and tenant values come from the Style Dictionary output in `dist/json`,
 * produced by `pnpm --filter @ds/tokens build` (adapters → canonical DTCG → SD),
 * one value set per colour mode.
 */
import type { CanonicalTokenMap, ColorMode } from './canonical';
import defaultLight from '../dist/json/themes/default.light.json';
import defaultDark from '../dist/json/themes/default.dark.json';
import material3Light from '../dist/json/themes/material3.light.json';
import material3Dark from '../dist/json/themes/material3.dark.json';
import fluent2Light from '../dist/json/themes/fluent2.light.json';
import fluent2Dark from '../dist/json/themes/fluent2.dark.json';
import platformLight from '../dist/json/tenants/platform.light.json';
import platformDark from '../dist/json/tenants/platform.dark.json';
import acmeLight from '../dist/json/tenants/acme.light.json';
import acmeDark from '../dist/json/tenants/acme.dark.json';
import globexLight from '../dist/json/tenants/globex.light.json';
import globexDark from '../dist/json/tenants/globex.dark.json';

export * from './canonical';
export * from './contrast';

export type ThemeId = 'default' | 'material3' | 'fluent2';
export type TenantId = 'platform' | 'acme' | 'globex';
/** A user's mode choice: an explicit mode, or follow the OS (`prefers-color-scheme`). */
export type ColorModePreference = ColorMode | 'system';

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

export interface ColorModeMeta {
  id: ColorModePreference;
  label: string;
  description: string;
}

export const themeList: ThemeMeta[] = [
  { id: 'default', label: 'Default', description: 'Platform default theme, authored directly in canonical tokens.', adapter: 'identity' },
  { id: 'material3', label: 'Material 3', description: 'Google Material Design 3 baseline, mapped via the Material 3 adapter.', adapter: 'material3' },
  { id: 'fluent2', label: 'Fluent 2', description: 'Microsoft Fluent 2 web theme, mapped via the Fluent 2 adapter.', adapter: 'fluent2' },
];

export const tenantList: TenantMeta[] = [
  { id: 'platform', name: 'Platform', tagline: 'No tenant overrides — pure theme' },
  { id: 'acme', name: 'Acme Corp', tagline: 'Orange brand override' },
  { id: 'globex', name: 'Globex', tagline: 'Magenta brand override' },
];

export const colorModeList: ColorModeMeta[] = [
  { id: 'light', label: 'Light', description: 'Always use light mode.' },
  { id: 'dark', label: 'Dark', description: 'Always use dark mode.' },
  { id: 'system', label: 'System', description: 'Follow the operating system setting.' },
];

export const themeTokens: Record<ThemeId, Record<ColorMode, CanonicalTokenMap>> = {
  default: { light: defaultLight as CanonicalTokenMap, dark: defaultDark as CanonicalTokenMap },
  material3: { light: material3Light as CanonicalTokenMap, dark: material3Dark as CanonicalTokenMap },
  fluent2: { light: fluent2Light as CanonicalTokenMap, dark: fluent2Dark as CanonicalTokenMap },
};

type Overrides = Partial<CanonicalTokenMap>;
export const tenantOverrides: Record<TenantId, Record<ColorMode, Overrides>> = {
  platform: { light: platformLight as Overrides, dark: platformDark as Overrides },
  acme: { light: acmeLight as Overrides, dark: acmeDark as Overrides },
  globex: { light: globexLight as Overrides, dark: globexDark as Overrides },
};

export const themeIds: ThemeId[] = themeList.map((t) => t.id);
export const tenantIds: TenantId[] = tenantList.map((t) => t.id);
export const colorModePreferences: ColorModePreference[] = colorModeList.map((m) => m.id);
