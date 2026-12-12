/**
 * A stand-in for the platform, for the lab's e2e: the two endpoints the dev server reads, with tenants that
 * the test controls. Not the real dashboard (that needs a build and a store); it speaks the same contract:
 *
 *   GET /api/design-systems                  Authorization: Bearer <DS_CATALOG_TOKEN>  (404 when no token is configured)
 *   GET /ds/<id>/<version>/{manifest.json,tokens.json,tokens.css}
 *
 * Tenants are the Default preset's tokens under their own id with their own brand colour. A tenant's systems share its
 * `tenant.id`: the default one has the tenant's id and `default: true`, a variant is `<tenant>--<name>`, labelled
 * "<Tenant> - <Label>", `default: false`. Test controls:
 *   POST /__test/tenants   { id, name, brand, variants? }   publish (or replace) a tenant, as the Studio would;
 *                          variants: [{ name, label, brand }] are extra systems `<id>--<name>` of that tenant
 *   POST /__test/reset                           back to the starting tenants
 *   POST /__test/mode      { mode }              `ok` | `down` (503 everywhere) | `badtoken` (401 on the catalogue)
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const PORT = Number(process.env.STUB_PLATFORM_PORT ?? 5280);
const TOKEN = process.env.DS_CATALOG_TOKEN;
const base = JSON.parse(readFileSync(createRequire(import.meta.url).resolve('@ds/tokens/systems.json'), 'utf8')).systems.find((s) => s.manifest.id === 'default');
const cssVar = (name) => `--ds-${name.replace(/\./g, '-')}`;

const START = [
  { id: 'github', name: 'GitHub', brand: '#1F883D', variants: [{ name: 'high-contrast', label: 'High contrast', brand: '#0B4A1F' }] },
  { id: 'brewflock', name: 'Brewflock Tech', brand: '#8B5E3C' },
];
let tenants = START.map((t) => ({ ...t }));
let mode = 'ok';

/** Every system the platform serves: each tenant's default, then its variants. */
const systemsOf = (t) => [
  { id: t.id, label: t.name, brand: t.brand, tenant: t, default: true },
  ...(t.variants ?? []).map((v) => ({ id: `${t.id}--${v.name}`, label: `${t.name} - ${v.label}`, brand: v.brand, tenant: t, default: false })),
];
const allSystems = () => tenants.flatMap(systemsOf);

function filesOf({ id, label: name, brand }) {
  const tokens = { light: { ...base.tokens.light, 'color.brand.background': brand }, dark: { ...base.tokens.dark, 'color.brand.background': brand } };
  const manifest = { ...base.manifest, id, label: name, version: '1.0.0' };
  const block = (m) => `[data-ds-system="${id}"][data-ds-mode="${m}"] {\n${Object.entries(tokens[m]).map(([n, v]) => `  ${cssVar(n)}: ${v};`).join('\n')}\n}`;
  return { 'manifest.json': JSON.stringify(manifest), 'tokens.json': JSON.stringify(tokens), 'tokens.css': `${block('light')}\n${block('dark')}\n` };
}

const body = async (request) => {
  let text = '';
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
};

createServer(async (request, response) => {
  const send = (status, payload, type = 'application/json') => response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(typeof payload === 'string' ? payload : JSON.stringify(payload));
  const { pathname } = new URL(request.url ?? '/', 'http://stub');
  try {
    if (pathname === '/health') return send(200, 'ok', 'text/plain');
    if (pathname === '/__test/reset' && request.method === 'POST') {
      tenants = START.map((t) => ({ ...t }));
      mode = 'ok';
      return send(200, { ok: true });
    }
    if (pathname === '/__test/mode' && request.method === 'POST') {
      mode = (await body(request)).mode;
      return send(200, { mode });
    }
    if (pathname === '/__test/tenants' && request.method === 'POST') {
      const tenant = await body(request);
      tenants = [...tenants.filter((t) => t.id !== tenant.id), tenant];
      return send(200, { tenants: tenants.length });
    }
    if (mode === 'down') return send(503, 'down', 'text/plain');
    if (pathname === '/api/design-systems') {
      if (!TOKEN) return send(404, 'Not found', 'text/plain');
      if (mode === 'badtoken' || request.headers.authorization !== `Bearer ${TOKEN}`) return send(401, 'Unauthorized', 'text/plain');
      const systems = allSystems().map((t) => ({
        id: t.id,
        label: t.label,
        default: t.default,
        version: '1.0.0',
        canonicalVersion: base.manifest.canonicalVersion,
        extends: 'default',
        kind: 'tenant',
        tenant: { id: t.tenant.id, name: t.tenant.name, host: `${t.tenant.id}.localhost` },
        assets: {},
      }));
      return send(200, { generatedAt: new Date().toISOString(), systems });
    }
    const match = /^\/ds\/([^/]+)\/1\.0\.0\/(manifest\.json|tokens\.json|tokens\.css)$/.exec(pathname);
    const tenant = match && allSystems().find((t) => t.id === match[1]);
    if (!tenant) return send(404, 'Not found', 'text/plain');
    return send(200, filesOf(tenant)[match[2]], match[2] === 'tokens.css' ? 'text/css' : 'application/json');
  } catch (error) {
    return send(500, String(error), 'text/plain');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`[stub-platform] listening on ${PORT}`));
