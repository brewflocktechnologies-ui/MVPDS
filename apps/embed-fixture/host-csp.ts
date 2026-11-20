import { CDN_ORIGIN } from './ports';

/** The host CSP policies from docs/integration/embed-csp.md, with our origin as the CDN. */
export function hostCsp(nonce?: string): string {
  return [
    "default-src 'self'",
    nonce ? `script-src 'nonce-${nonce}' 'strict-dynamic'` : `script-src 'self' ${CDN_ORIGIN}`,
    `connect-src 'self' ${CDN_ORIGIN}`,
    `frame-src ${CDN_ORIGIN}`,
    `font-src ${CDN_ORIGIN}`,
    "style-src 'self'",
    "img-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
  ].join('; ');
}
