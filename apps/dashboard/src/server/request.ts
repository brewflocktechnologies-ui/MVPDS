import 'server-only';
import { cookies, headers } from 'next/headers';
import { MODE_COOKIE, modeFromCookie } from '@ds/engine/next';
import type { ColorModePreference } from '@ds/tokens';
import { SYSTEM_HEADER, tenantForHost, tenantForSystem, type Tenant } from '../tenants';

/** The tenant `proxy.ts` resolved for this request (from the host when the proxy did not run). */
export async function requestTenant(): Promise<Tenant> {
  const h = await headers();
  const resolved = h.get(SYSTEM_HEADER);
  return resolved ? tenantForSystem(resolved) : tenantForHost(h.get('host'));
}

/** The visitor's colour-mode preference from the mode cookie (`system` when absent or invalid). */
export async function requestModePreference(): Promise<ColorModePreference> {
  return modeFromCookie((await cookies()).get(MODE_COOKIE)?.value);
}
