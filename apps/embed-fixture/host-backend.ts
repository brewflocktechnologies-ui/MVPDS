/**
 * The host site's own backend (on the host origin): it knows the signed-in
 * end user, holds the tenant's secret, and exchanges it server to server for an
 * embed JWT bound to its public origin. The host page's `getToken()` calls
 * `POST /host-api/embed-token`; the secret never reaches the browser.
 *
 * The fixture plays two host sites on one origin (acme, and fontdemo for the
 * web-font pages), chosen by `?tenant=`. A real backend serves one tenant and
 * authenticates its user first (its session cookie); the fixture has one
 * signed-in user. Every call mints a new token: tokens are single use.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { TENANT_SECRETS, type FixtureTenant } from './platform';

export const HOST_TOKEN_PATH = '/host-api/embed-token';
export const FIXTURE_USER = { sub: 'user-123', name: 'Ada Lovelace' };

export function hostTokenEndpoint({ tokenEndpoint, hostOrigin }: { tokenEndpoint: string; hostOrigin: string }) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    const url = new URL(req.url ?? '/', hostOrigin);
    if (url.pathname !== HOST_TOKEN_PATH) return next();
    const reply = (status: number, body: unknown) =>
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
    if (req.method !== 'POST') return void reply(405, { error: 'method_not_allowed' });
    const tenant = url.searchParams.get('tenant') ?? 'acme';
    if (!Object.hasOwn(TENANT_SECRETS, tenant)) return void reply(404, { error: 'unknown_tenant' });
    try {
      const response = await fetch(tokenEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TENANT_SECRETS[tenant as FixtureTenant]}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant, origin: hostOrigin, ...FIXTURE_USER }),
      });
      if (!response.ok) return void reply(502, { error: 'token_unavailable' });
      const { token } = (await response.json()) as { token: string };
      reply(200, { token });
    } catch {
      reply(502, { error: 'token_unavailable' });
    }
  };
}
