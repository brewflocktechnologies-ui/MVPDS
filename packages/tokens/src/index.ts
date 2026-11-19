/**
 * @ds/tokens public API (browser-safe, data-free).
 *
 * Runtime code treats design systems as data (`DesignSystem`) with open string
 * ids, so tenant systems loaded from the store work exactly like built-ins.
 * The built-in catalog (presets + fixture tenants) is `@ds/tokens/catalog`,
 * generated into `dist/systems.json` by `pnpm --filter @ds/tokens build`.
 */
import type { ColorMode } from './canonical';

export * from './canonical';
export * from './contrast';
export * from './derive';
export * from './system';

/** A user's mode choice: an explicit mode, or follow the OS (`prefers-color-scheme`). */
export type ColorModePreference = ColorMode | 'system';

export interface ColorModeMeta {
  id: ColorModePreference;
  label: string;
  description: string;
}

export const colorModeList: ColorModeMeta[] = [
  { id: 'light', label: 'Light', description: 'Always use light mode.' },
  { id: 'dark', label: 'Dark', description: 'Always use dark mode.' },
  { id: 'system', label: 'System', description: 'Follow the operating system setting.' },
];
export const colorModePreferences: ColorModePreference[] = colorModeList.map((m) => m.id);

// ---------------------------------------------------------------------------
// Presets and fixture tenants (lab, Storybook and tests). Ids are plain strings.
// ---------------------------------------------------------------------------

export interface PresetMeta {
  id: string;
  label: string;
  description: string;
  /** Which adapter produced the canonical values. */
  adapter: string;
}

export interface TenantMeta {
  id: string;
  name: string;
  tagline: string;
}

export const presetList: PresetMeta[] = [
  { id: 'default', label: 'Default', description: 'Platform default theme, authored directly in canonical tokens.', adapter: 'identity' },
  { id: 'material3', label: 'Material 3', description: 'Google Material Design 3 baseline, mapped via the Material 3 adapter.', adapter: 'material3' },
  { id: 'fluent2', label: 'Fluent 2', description: 'Microsoft Fluent 2 web theme, mapped via the Fluent 2 adapter.', adapter: 'fluent2' },
];

export const tenantList: TenantMeta[] = [
  { id: 'platform', name: 'Platform', tagline: 'No tenant overrides — pure preset' },
  { id: 'acme', name: 'Acme Corp', tagline: 'Orange brand override' },
  { id: 'globex', name: 'Globex', tagline: 'Magenta brand override' },
];
