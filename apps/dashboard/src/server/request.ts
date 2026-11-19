import 'server-only';
import { cookies, headers } from 'next/headers';
import { MODE_COOKIE, modeFromCookie } from '@ds/engine/next';
import type { ColorModePreference } from '@ds/tokens';
import type { Tenant } from '../tenants';
import { tenantRegistry } from './design-systems';

/**
 * The tenant for this request, from the `Host` header only (see tenants.ts for
 * the trust requirement). No other request header can select a tenant, so a
 * spoofed header has no effect on any route, Studio actions included.
 */
export async function requestTenant(): Promise<Tenant> {
  return tenantRegistry.forHost((await headers()).get('host'));
}

/** The visitor's colour-mode preference from the mode cookie (`system` when absent or invalid). */
export async function requestModePreference(): Promise<ColorModePreference> {
  return modeFromCookie((await cookies()).get(MODE_COOKIE)?.value);
}
