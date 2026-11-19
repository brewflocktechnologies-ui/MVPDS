import 'server-only';
import { cookies, headers } from 'next/headers';
import { MODE_COOKIE, modeFromCookie } from '@ds/engine/next';
import type { ColorModePreference } from '@ds/tokens';
import { tenantForHost, type Tenant } from '../tenants';

/**
 * The tenant for this request, from the `Host` header only (see tenants.ts for
 * the trust requirement). No other request header can select a tenant, so a
 * spoofed header has no effect on any route.
 */
export async function requestTenant(): Promise<Tenant> {
  return tenantForHost((await headers()).get('host'));
}

/** The visitor's colour-mode preference from the mode cookie (`system` when absent or invalid). */
export async function requestModePreference(): Promise<ColorModePreference> {
  return modeFromCookie((await cookies()).get(MODE_COOKIE)?.value);
}
