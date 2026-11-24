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
 * Storybook's Theme menu for the selected Tenant: a "Default" entry (the tenant's own default system) and its other
 * systems, titled by their variant label. A tenant with one system, and Platform, have only "Default". The previews
 * rebuild it whenever the Tenant menu changes (`themeGlobalType`), so one tenant's themes never show under another's.
 */
export function themeToolbarItems(catalog: Pick<PlatformCatalog, 'systems'>, tenantValue: unknown): { value: string; title: string }[] {
  const owner = tenantOfCatalogSystem(catalog, selectedSystem(catalog, tenantValue));
  const variants =
    owner.id === PLATFORM_TENANT.id
      ? []
      : tenantSystems(catalog, owner.id)
          .filter((s) => s.id !== owner.system)
          .map((s) => ({ value: s.id, title: variantLabel(s, false) }));
  return [{ value: PLATFORM_TENANT.system, title: 'Default' }, ...variants];
}

/** True when "Default" is the only choice for the selected Tenant: the previews show the Theme menu but do not let it open. */
export function themeLocked(catalog: Pick<PlatformCatalog, 'systems'>, tenantValue: unknown): boolean {
  return themeToolbarItems(catalog, tenantValue).length <= 1;
}

/** The part of Storybook's channel the lock needs. */
export interface EmitChannel {
  emit: (event: string, ...args: any[]) => unknown;
}

/**
 * Keeps the Theme menu locked while `isLocked()`: the manager disables a menu whose global is in the story's globals, and
 * Storybook re-sends those (without `theme`) after every globals change. This wraps the channel's `emit` so that event
 * always carries `theme` in `storyGlobals` while the lock is on. Returns a function that undoes the wrapping.
 */
export function lockThemeMenu(channel: EmitChannel, globalsUpdatedEvent: string, isLocked: () => boolean): () => void {
  const original = channel.emit;
  channel.emit = function (this: unknown, event: string, ...args: any[]) {
    if (event === globalsUpdatedEvent && isLocked() && args[0] && typeof args[0] === 'object') {
      const payload = args[0] as { storyGlobals?: Record<string, unknown> };
      args = [{ ...payload, storyGlobals: { ...payload.storyGlobals, theme: PLATFORM_TENANT.system } }, ...args.slice(1)];
    }
    return original.call(this ?? channel, event, ...args);
  };
  return () => {
    channel.emit = original;
  };
}

/** Storybook's names for the events the Theme menu sync sends (`storybook/internal/core-events`). */
export interface ThemeMenuEvents {
  setGlobals: string;
  globalsUpdated: string;
  updateGlobals: string;
}

/** What a decorator knows about the globals when it runs. */
export interface ThemeMenuContext {
  globals: Record<string, unknown>;
  userGlobals?: Record<string, unknown>;
  storyGlobals?: Record<string, unknown>;
  initialGlobals?: Record<string, unknown>;
}

/**
 * Keeps Storybook's Theme menu in step with the Tenant menu, from the decorator, when it starts rendering (not when the
 * story has finished: that can take seconds). On a tenant change it sends the manager the matching menu (`globalTypes`)
 * and the lock state, and puts a Theme value that belongs to another tenant back on Default. While the tenant has only
 * "Default" the menu is locked (see `lockThemeMenu`).
 */
export function createThemeMenuSync(options: {
  catalog: Pick<PlatformCatalog, 'systems'>;
  channel: EmitChannel;
  events: ThemeMenuEvents;
  initialTenant: unknown;
  globalTypesFor: (tenantValue: unknown) => unknown;
}) {
  const { catalog, channel, events, initialTenant, globalTypesFor } = options;
  let locked = themeLocked(catalog, initialTenant);
  let synced: { tenant: unknown } | undefined;
  lockThemeMenu(channel, events.globalsUpdated, () => locked);

  return {
    /** Whether the menu is locked for the tenant of the last `sync`. */
    isLocked: () => locked,
    sync(context: ThemeMenuContext): void {
      const tenant = context.globals.tenant;
      locked = themeLocked(catalog, tenant);
      if (!synced || synced.tenant !== tenant) {
        synced = { tenant };
        channel.emit(events.setGlobals, { globals: context.globals, globalTypes: globalTypesFor(tenant) });
        // The wrapped `emit` adds the lock to this event.
        channel.emit(events.globalsUpdated, {
          globals: context.globals,
          userGlobals: context.userGlobals ?? context.globals,
          storyGlobals: context.storyGlobals ?? {},
          initialGlobals: context.initialGlobals ?? {},
        });
      }
      if (isStaleTheme(catalog, tenant, context.globals.theme)) channel.emit(events.updateGlobals, { globals: { theme: PLATFORM_TENANT.system } });
    },
  };
}

/** One entry of Storybook's `globalTypes`: a toolbar menu. */
export interface ThemeGlobalType {
  description: string;
  toolbar: { title: string; icon: 'paintbrush'; items: { value: string; title: string }[]; dynamicTitle: boolean };
}

/** The `theme` entry of Storybook's `globalTypes` for the selected Tenant. It is always there, showing "Default" at least. */
export function themeGlobalType(catalog: Pick<PlatformCatalog, 'systems'>, tenantValue: unknown): { theme: ThemeGlobalType } {
  return {
    theme: {
      description: "A design system (theme) of the selected tenant: Default is the tenant's own",
      toolbar: { title: 'Theme', icon: 'paintbrush', items: themeToolbarItems(catalog, tenantValue), dynamicTitle: true },
    },
  };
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

/**
 * True when the Theme menu still names a system of ANOTHER tenant (or one no longer published) after the Tenant menu
 * changed: the preview already falls back to the selected tenant's default, so the previews reset the menu to Default
 * to make its label say what is shown. A menu on Default or with no value is never stale.
 */
export function isStaleTheme(catalog: Pick<PlatformCatalog, 'systems'>, tenantValue: unknown, themeValue: unknown): boolean {
  if (themeValue === undefined || themeValue === null || themeValue === '' || themeValue === PLATFORM_TENANT.system) return false;
  return previewSystem(catalog, tenantValue, themeValue) !== themeValue;
}

/** The system id a Tenant menu value selects: a system in the catalogue, else `default` (also for stale values and non-strings). */
export function selectedSystem(catalog: Pick<PlatformCatalog, 'systems'>, value: unknown): string {
  return typeof value === 'string' && catalog.systems.some((s) => s.id === value) ? value : PLATFORM_TENANT.system;
}
