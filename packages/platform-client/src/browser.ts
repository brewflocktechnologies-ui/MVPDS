/**
 * Browser side of the platform catalogue: what a page (the lab, Storybook's preview) does with the
 * `virtual:ds-platform-catalog` module. Bundled by Vite for the browser; do not import the package root
 * from browser code (it reads files).
 */
import { fontFaceRule } from '@ds/tokens';
import type { PlatformCatalog } from './catalog.ts';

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
 * Storybook's Tenant menu lists the fixture tenants and the tenants published on the platform together, as one
 * menu. A published tenant's value carries this prefix so it can never collide with a fixture tenant id (a Studio
 * tenant called `acme` is a different thing from the fixture `acme`); it uses only characters Storybook allows in
 * a URL global.
 */
export const PUBLISHED_TENANT_PREFIX = 'published-';

export interface TenantToolbar {
  /** True in a tenant-scoped run: only the published tenant is offered, and the Theme menu goes away. */
  scoped: boolean;
  /** The Tenant menu: the fixture tenants (unless scoped), then each published tenant by name. */
  items: { value: string; title: string }[];
  /** The value to start with (`defaultInitial` unless scoped). */
  initial: string;
}

/** What the Tenant menu offers (Storybook reads it when the preview loads, so a refresh shows tenants published since). */
export function tenantToolbar(
  catalog: Pick<PlatformCatalog, 'systems' | 'scope' | 'defaultSystem'>,
  fixtureTenants: readonly { id: string; name: string }[],
  defaultInitial = fixtureTenants[0]?.id ?? '',
): TenantToolbar {
  const fixtureIds = new Set(fixtureTenants.map((t) => t.id));
  const published = catalog.systems.map((s) => {
    const name = s.tenant?.name ?? s.label;
    // The same id as a fixture tenant (Acme after its first publish): tell the two apart in the menu.
    return { value: `${PUBLISHED_TENANT_PREFIX}${s.id}`, title: fixtureIds.has(s.id) ? `${name} (published)` : name };
  });
  const scoped = catalog.scope === 'tenant' && published.length > 0;
  return {
    scoped,
    items: scoped ? published : [...fixtureTenants.map((t) => ({ value: t.id, title: t.name })), ...published],
    initial: scoped ? `${PUBLISHED_TENANT_PREFIX}${catalog.defaultSystem ?? catalog.systems[0].id}` : defaultInitial,
  };
}

/** The published system id a Tenant menu value selects, or undefined for a fixture tenant and for a tenant no longer in the catalogue. */
export function selectedPlatformSystem(catalog: Pick<PlatformCatalog, 'systems'>, value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith(PUBLISHED_TENANT_PREFIX)) return undefined;
  const id = value.slice(PUBLISHED_TENANT_PREFIX.length);
  return catalog.systems.some((s) => s.id === id) ? id : undefined;
}

/** The fixture tenant a Tenant menu value stands for: the value itself, or `platform` for a published tenant (which has no fixture) or anything unusable. */
export function fixtureTenantOf(value: unknown): string {
  return typeof value === 'string' && value.length > 0 && !value.startsWith(PUBLISHED_TENANT_PREFIX) ? value : 'platform';
}
