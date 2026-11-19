import { NextResponse, type NextRequest } from 'next/server';
import { SYSTEM_HEADER, tenantForHost } from './tenants';

/**
 * Resolves the tenant's design system from the request host and forwards it to
 * the app as a request header. The header is always overwritten, so a client
 * cannot choose another tenant's design system by sending it.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(SYSTEM_HEADER, tenantForHost(request.headers.get('host')).systemId);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Pages only: not the token CDN route, build assets or the favicon.
  matcher: ['/((?!ds/|_next/static|_next/image|favicon.ico).*)'],
};
