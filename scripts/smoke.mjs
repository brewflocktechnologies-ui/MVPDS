#!/usr/bin/env node
/**
 * `pnpm smoke`: HTTP smoke test of a running platform (start it with `pnpm platform`).
 *
 * Checks every server answers and the security-relevant contracts hold on the live
 * dev servers: tenant from Host, CDN cache policy, panel CSP, JWKS public-only,
 * Studio closed to unknown hosts, token API requiring a secret.
 * Exit code 0 = every check passed. `--only=lab,dashboard,fixture,storybook` limits it.
 */
import { request } from 'node:http';

const only = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length).split(',');
const wants = (group) => !only || only.includes(group);

/** Minimal HTTP client (fetch can't set Host). Tries 127.0.0.1, then localhost. */
function http(url, { method = 'GET', host, headers = {}, body } = {}) {
  const attempt = (hostname) =>
    new Promise((resolve, reject) => {
      const u = new URL(url);
      const req = request(
        { hostname, port: u.port, path: u.pathname + u.search, method, timeout: 15000, headers: { ...headers, ...(host ? { host } : {}) } },
        (res) => {
          let text = '';
          res.setEncoding('utf8');
          res.on('data', (c) => (text += c));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
        },
      );
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    });
  return attempt('127.0.0.1').catch(() => attempt('localhost'));
}

const results = [];
async function check(group, name, fn) {
  if (!wants(group)) return;
  try {
    const detail = await fn();
    results.push({ ok: true, group, name, detail });
  } catch (err) {
    results.push({ ok: false, group, name, detail: err instanceof Error ? err.message : String(err) });
  }
}
function expect(cond, message) {
  if (!cond) throw new Error(message);
}

const DASH = 'http://localhost:3000';

await check('lab', 'lab serves the app shell', async () => {
  const r = await http('http://localhost:5173/');
  expect(r.status === 200 && /data-ds-system|colorModeInit|<div id="root">/.test(r.text), `status ${r.status}`);
  return '200';
});

await check('dashboard', 'platform host renders the default system on first paint', async () => {
  const r = await http(`${DASH}/`, { host: 'localhost:3000' });
  expect(r.status === 200, `status ${r.status}`);
  expect(/data-ds-system="default"/.test(r.text), 'no data-ds-system="default" on <html>');
  expect(/\/ds\/default\/[\d.]+\/tokens\.css/.test(r.text), 'no tokens.css link');
  return 'data-ds-system="default" + tokens.css link';
});

await check('dashboard', 'tenant comes from Host (acme.localhost), not spoofable headers', async () => {
  const r = await http(`${DASH}/`, { host: 'acme.localhost:3000', headers: { 'x-ds-system': 'globex--material3', 'x-forwarded-host': 'globex.localhost:3000' } });
  const id = r.text.match(/data-ds-system="([^"]+)"/)?.[1];
  expect(r.status === 200 && id && id.startsWith('acme'), `rendered ${id ?? 'nothing'}`);
  return `data-ds-system="${id}"`;
});

await check('dashboard', 'design-system CDN: pointer short-lived, versions immutable', async () => {
  const cur = await http(`${DASH}/ds/default/current.json`);
  expect(cur.status === 200 && /max-age=60/.test(cur.headers['cache-control'] ?? ''), `current.json ${cur.status} ${cur.headers['cache-control']}`);
  const { version } = JSON.parse(cur.text);
  const css = await http(`${DASH}/ds/default/${version}/tokens.css`);
  expect(css.status === 200 && /immutable/.test(css.headers['cache-control'] ?? ''), `tokens.css ${css.status} ${css.headers['cache-control']}`);
  expect((await http(`${DASH}/ds/default/..%2f..%2fpackage.json`)).status === 404, 'traversal not rejected');
  return `version ${version}`;
});

await check('dashboard', 'embed loader and panel are served with their policies', async () => {
  const loader = await http(`${DASH}/embed/v1/loader.js`);
  expect(loader.status === 200, `loader ${loader.status}`);
  const panel = await http(`${DASH}/embed/v1/panel.html?system=default`);
  const csp = panel.headers['content-security-policy'] ?? '';
  expect(panel.status === 200 && /no-store/.test(panel.headers['cache-control'] ?? ''), `panel ${panel.status} ${panel.headers['cache-control']}`);
  expect(/frame-ancestors/.test(csp) && /default-src 'none'/.test(csp), `panel CSP: ${csp}`);
  expect((await http(`${DASH}/embed/v1/Panel.html`)).status === 404, 'non-canonical panel path served');
  return 'loader 200; panel no-store + strict CSP; Panel.html 404';
});

await check('dashboard', 'JWKS exposes public keys only', async () => {
  const r = await http(`${DASH}/.well-known/embed-jwks.json`);
  const { keys } = JSON.parse(r.text);
  expect(r.status === 200 && Array.isArray(keys) && keys.length > 0, `status ${r.status}`);
  expect(keys.every((k) => !('d' in k)), 'private key material in JWKS');
  return `${keys.length} key(s), no "d"`;
});

await check('dashboard', 'token API requires a tenant secret', async () => {
  const r = await http(`${DASH}/api/embed/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tenant: 'acme', sub: 'u1', origin: 'http://localhost:5174' }),
  });
  expect(r.status === 401, `status ${r.status}`);
  return '401 without secret';
});

await check('dashboard', 'Studio: open on the admin host, 404 for unknown hosts', async () => {
  const admin = await http(`${DASH}/studio`, { host: 'localhost:3000' });
  expect(admin.status === 200, `admin host ${admin.status} (is STUDIO_ENABLED set in .env.development?)`);
  const unknown = await http(`${DASH}/studio`, { host: 'evil.example' });
  expect(unknown.status === 404, `unknown host ${unknown.status}`);
  return 'admin 200, unknown 404';
});

await check('fixture', 'embed fixture host pages and our origin', async () => {
  for (const page of ['clean.html', 'hostile.html', 'strict-csp.html']) {
    const r = await http(`http://localhost:5174/${page}`);
    expect(r.status === 200, `${page} ${r.status}`);
  }
  const loader = await http('http://localhost:5175/embed/v1/loader.js');
  expect(loader.status === 200, `CDN loader ${loader.status}`);
  return 'clean, hostile, strict-csp + CDN loader';
});

await check('storybook', 'React and Lit Storybooks answer', async () => {
  for (const port of [6006, 6007]) {
    const r = await http(`http://localhost:${port}/`);
    expect(r.status === 200, `:${port} ${r.status}`);
  }
  return ':6006 and :6007';
});

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  [${r.group}] ${r.name} — ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\nsmoke: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
