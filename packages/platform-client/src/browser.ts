/**
 * Browser side of the platform catalogue: what a page (the lab, Storybook's preview) does with the
 * `virtual:ds-platform-catalog` module. Bundled by Vite for the browser; do not import the package root
 * from browser code (it reads files).
 */
import { fontFaceRule } from '@ds/tokens';
import { pickDefaultSystem, type PlatformCatalog, type PlatformSystem } from './catalog.ts';

const STYLE_ATTRIBUTE = 'data-ds-platform';

/**
 * Everything a page needs besides the data attributes: each system's tokens.css, then its web-font
 * `@font-face` rules with absolute sources on the platform's origin (the page is on another origin).
 * The rules come from the platform's own `fontFaceRule`, which validates each font; one that fails is
 * skipped with a warning, never fatal.
 */
export function platformCss(catalog: Pick<PlatformCatalog, 'systems' | 'css' | 'platformUrl'>): string {
  const fonts = catalog.systems.flatMap(({ id, system }) =>
    (system.manifest.fonts ?? []).flatMap((font) => {
      try {
        return [fontFaceRule(id, font, catalog.platformUrl)];
      } catch (error) {
        console.warn(`[platform-catalog] skipped a font of "${id}": ${error instanceof Error ? error.message : String(error)}`);
        return [];
      }
    }),
  );
  return [catalog.css, ...fonts].filter(Boolean).join('\n');
}

/** The minimal slice of `Document` used here (so it can be tested without a DOM). */
interface StyleHost {
  querySelector(selector: string): { textContent: string | null } | null;
  createElement(tag: 'style'): { textContent: string | null; setAttribute(name: string, value: string): void };
  head: { append(node: never): void };
}

/**
 * Puts the catalogue's CSS on the page as one `<style data-ds-platform>`, set as text (never parsed as HTML).
 * Calling again replaces its content, so a refreshed catalogue is not added twice. Nothing is added for an
 * empty catalogue.
 */
export function injectPlatformStyle(catalog: Pick<PlatformCatalog, 'systems' | 'css' | 'platformUrl'>, doc: StyleHost = document as unknown as StyleHost): void {
  const css = platformCss(catalog);
  const existing = doc.querySelector(`style[${STYLE_ATTRIBUTE}]`);
  if (existing) {
    existing.textContent = css;
    return;
  }
  if (!css) return;
  const style = doc.createElement('style');
  style.setAttribute(STYLE_ATTRIBUTE, '');
  style.textContent = css;
  doc.head.append(style as never);
}

/**
 * Storybook's Tenant menu: `Platform` (the built-in Default system) plus the tenants published on the platform.
 * A menu value is the id of the tenant's default system (`default` for Platform), which is also what the preview
 * decorator selects. A tenant's default system is the one the platform flags `default`, else the one whose id is the
 * tenant's id, else its first system.
 */
export const PLATFORM_TENANT = { id: 'platform', name: 'Platform', system: 'default' } as const;

export interface TenantEntry {
  /** The tenant's id (`platform` for the built-in Default). */
  id: string;
  name: string;
  /** The system a pick of this tenant selects. */
  system: string;
}

/** The tenants a catalogue offers, in catalogue order (systems of one tenant fold into one entry, selecting its default system). */
export function catalogTenants(catalog: Pick<PlatformCatalog, 'systems'>): TenantEntry[] {
  const groups = new Map<string, PlatformSystem[]>();
  for (const s of catalog.systems) {
    const id = s.tenant?.id ?? s.id;
    groups.set(id, [...(groups.get(id) ?? []), s]);
  }
  return [...groups].map(([id, systems]) => {
    const preferred = pickDefaultSystem(systems, id)!;
    return { id, name: preferred.tenant?.name ?? preferred.label, system: preferred.id };
  });
}

/** Every system of one tenant (default first, then by id), empty for Platform and unknown tenants. */
export function tenantSystems(catalog: Pick<PlatformCatalog, 'systems'>, tenantId: string): PlatformSystem[] {
  const own = catalog.systems.filter((s) => (s.tenant?.id ?? s.id) === tenantId);
  const first = pickDefaultSystem(own, tenantId);
  return first ? [first, ...own.filter((s) => s !== first)] : [];
}

/** The Theme selector's label of a system: its label without the "<Tenant> - " prefix, or `Default` for the tenant's default system. */
export function variantLabel(system: PlatformSystem, isDefault: boolean): string {
  if (isDefault) return 'Default';
  const prefix = system.tenant ? `${system.tenant.name} - ` : '';
  return prefix && system.label.startsWith(prefix) ? system.label.slice(prefix.length) : system.label;
}

/** The tenant a system id belongs to: its catalogue entry, or Platform for the built-in Default and anything unknown. */
export function tenantOfCatalogSystem(catalog: Pick<PlatformCatalog, 'systems'>, systemId: unknown): TenantEntry {
  const owner = catalog.systems.find((s) => s.id === systemId);
  if (!owner) return { ...PLATFORM_TENANT };
  return catalogTenants(catalog).find((t) => t.id === (owner.tenant?.id ?? owner.id)) ?? { ...PLATFORM_TENANT };
}

export interface TenantToolbar {
  /** True in a tenant-scoped run: only the published tenant is offered. */
  scoped: boolean;
  /** The Tenant menu: Platform (unless scoped), then each published tenant by name. */
  items: { value: string; title: string }[];
  /** The value to start with: `default`, or the tenant's system in a scoped run. */
  initial: string;
}

/** What the Tenant menu offers (Storybook reads it when the preview loads, so a refresh shows tenants published since). */
export function tenantToolbar(catalog: Pick<PlatformCatalog, 'systems' | 'scope' | 'defaultSystem'>): TenantToolbar {
  const published = catalogTenants(catalog).map((t) => ({ value: t.system, title: t.name }));
  const scoped = catalog.scope === 'tenant' && published.length > 0;
  return {
    scoped,
    items: scoped ? published : [{ value: PLATFORM_TENANT.system, title: PLATFORM_TENANT.name }, ...published],
    initial: scoped ? (catalog.defaultSystem ?? published[0].value) : PLATFORM_TENANT.system,
  };
}

/**
 * Storybook's Theme menu: the NON-default systems of every published tenant, titled "<Tenant> - <Variant>" (a global
 * cannot depend on the Tenant global, so the menu lists all of them). Empty when no tenant has more than one system.
 */
export function themeToolbarItems(catalog: Pick<PlatformCatalog, 'systems'>): { value: string; title: string }[] {
  return catalogTenants(catalog).flatMap((t) =>
    tenantSystems(catalog, t.id)
      .filter((s) => s.id !== t.system)
      .map((s) => ({ value: s.id, title: `${t.name} - ${variantLabel(s, false)}` })),
  );
}

/**
 * The system a preview renders for the Tenant and Theme menu values: the Theme value when it names a system of the
 * selected tenant, else the tenant's default (`selectedSystem`). A stale or foreign Theme value falls back.
 */
export function previewSystem(catalog: Pick<PlatformCatalog, 'systems'>, tenantValue: unknown, themeValue: unknown): string {
  const base = selectedSystem(catalog, tenantValue);
  const owner = tenantOfCatalogSystem(catalog, base);
  if (typeof themeValue === 'string' && owner.id !== PLATFORM_TENANT.id && tenantSystems(catalog, owner.id).some((s) => s.id === themeValue)) return themeValue;
  return base;
}

/** The system id a Tenant menu value selects: a system in the catalogue, else `default` (also for stale values and non-strings). */
export function selectedSystem(catalog: Pick<PlatformCatalog, 'systems'>, value: unknown): string {
  return typeof value === 'string' && catalog.systems.some((s) => s.id === value) ? value : PLATFORM_TENANT.system;
}
