/**
 * Origin rules shared by the browser embed and the server (`@ds/embed-auth`):
 * an embed origin is exact (scheme, host and port, as `URL#origin` serialises
 * it), and https, except on a local development host. Dependency-free.
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** `https:`, or `http:` only on a local development host. */
export function isSecureOrLocal(url: URL): boolean {
  return url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));
}

// DNS labels (also matches IPv4), or a bracketed IPv6 literal. The URL parser
// alone accepts hosts like `*.example.com`, a wildcard in a CSP source list.
const HOSTNAME = /^(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?|\[[0-9a-f:.]+\])$/;

/** An https origin (http only for localhost), exactly as `URL#origin` serialises it: no path, no trailing slash, no wildcard. */
export function isValidOrigin(origin: unknown): origin is string {
  if (typeof origin !== 'string') return false;
  try {
    const parsed = new URL(origin);
    return parsed.origin === origin && HOSTNAME.test(parsed.hostname) && isSecureOrLocal(parsed);
  } catch {
    return false;
  }
}

export function assertValidOrigin(origin: string): void {
  if (!isValidOrigin(origin)) throw new Error(`[ds-chat] invalid origin "${origin}" (https only, except localhost)`);
}
