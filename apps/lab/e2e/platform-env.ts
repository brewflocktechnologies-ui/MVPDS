/** Ports and the token of the lab's platform-tenant e2e (playwright.config.ts starts the three servers; the spec drives them). */
export const CATALOG_TOKEN = 'lab-e2e-catalog-token-0123456789abcdef';
export const STUB_PORT = 5280;
export const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
/** A lab dev server whose dev-server plugin reads the stub platform (all tenants). */
export const LAB_PLATFORM_PORT = 5273;
export const LAB_PLATFORM_URL = `http://localhost:${LAB_PLATFORM_PORT}`;
/** A lab dev server limited to one tenant (DS_SCOPE=tenant). */
export const LAB_TENANT_PORT = 5274;
export const LAB_TENANT_URL = `http://localhost:${LAB_TENANT_PORT}`;
