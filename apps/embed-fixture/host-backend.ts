/**
 * The host site's own backend (acme's server, on the host origin): it knows
 * the signed-in end user, holds acme's tenant secret, and exchanges it server
 * to server for an embed JWT bound to its public origin. The host page's
 * `getToken()` calls `POST /host-api/embed-token`; the secret never reaches
 * the browser.
 *
 * A real backend authenticates its user first (its session cookie) and only
 * then asks for a token; the fixture has one signed-in user.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ACME_TENANT_SECRET } from './platform';

export const HOST_TOKEN_PATH = '/host-api/embed-token';
export const FIXTURE_USER = { sub: 'user-123', name: 'Ada Lovelace' };

export function hostTokenEndpoint({ tokenEndpoint, hostOrigin }: { tokenEndpoint: string; hostOrigin: string }) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    if (req.url !== HOST_TOKEN_PATH) return next();
    const reply = (status: number, body: unknown) =>
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
    if (req.method !== 'POST') return void reply(405, { error: 'method_not_allowed' });
    try {
      const response = await fetch(tokenEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ACME_TENANT_SECRET}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant: 'acme', origin: hostOrigin, ...FIXTURE_USER }),
      });
      if (!response.ok) return void reply(502, { error: 'token_unavailable' });
      const { token } = (await response.json()) as { token: string };
      reply(200, { token });
    } catch {
      reply(502, { error: 'token_unavailable' });
    }
  };
}
