/**
 * The Studio Server Actions with Next's request APIs mocked: the gate, the
 * Host-derived tenant, and server-side validation of every action's input
 * (nothing invalid reaches the Studio). The Studio itself runs on temp stores.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tenant } from '../src/tenants';
import { createEmbedSettingsService } from '../src/server/studio/embed-settings';
import { figmaDark, figmaLight, fixture, initech, tempStudio, woff2Bytes } from './helpers';

const state = vi.hoisted(() => ({ studio: undefined as unknown, embedSettings: undefined as unknown, tenants: undefined as unknown, host: 'initech.localhost:3100' }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: state.host }) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  },
}));
vi.mock('../src/server/design-systems', () => ({
  get studio() {
    return state.studio;
  },
  get tenantRegistry() {
    return state.tenants;
  },
  get embedSettings() {
    return state.embedSettings;
  },
}));
vi.mock('../src/server/storage', () => ({
  get tenantRegistry() {
    return state.tenants;
  },
}));
const ADMIN_HOST = 'localhost:3100';

const actions = await import('../src/app/studio/actions');
const idle = { status: 'idle' as const };

function form(fields: Record<string, string | Blob | (string | Blob)[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const v of Array.isArray(value) ? value : [value]) {
      if (typeof v === 'string') data.append(name, v);
      else data.append(name, v, v instanceof File ? v.name : 'blob');
    }
  }
  return data;
}
const json = (name: string, value: unknown) => new File([JSON.stringify(value)], name, { type: 'application/json' });
const seedFields = { primary: '#1D4ED8', font: 'system', corner: 'rounded', density: 'compact' };

let ctx: ReturnType<typeof tempStudio>;
let tenant: Tenant;
beforeEach(async () => {
  vi.stubEnv('STUDIO_ENABLED', '1');
  vi.stubEnv('STUDIO_ADMIN_HOST', ADMIN_HOST);
  ctx = tempStudio();
  state.studio = ctx.studio;
  state.tenants = ctx.tenants;
  state.embedSettings = createEmbedSettingsService({ repository: ctx.repository, allowLocalhost: true });
  state.host = 'initech.localhost:3100';
  tenant = await ctx.studio.createTenant({ id: initech.id, name: initech.name, host: initech.host });
});
afterEach(() => {
  vi.unstubAllEnvs();
  ctx.cleanup();
});

const draft = () => ctx.repository.getDraft('initech');

describe('access', () => {
  it('every action is a 404 unless STUDIO_ENABLED=1', async () => {
    vi.stubEnv('STUDIO_ENABLED', '');
    const calls = [
      actions.createTenantAction(idle, form({})),
      actions.startFromTemplateAction(idle, form({})),
      actions.startFromSeedAction(idle, form(seedFields)),
      actions.importDtcgAction(idle, form({})),
      actions.importShadcnAction(idle, form({})),
      actions.saveMappingAction(idle, form({})),
      actions.applyAllFixesAction(idle, form({})),
      actions.applyFixAction(idle, form({})),
      actions.uploadFontAction(idle, form({})),
      actions.publishAction(idle, form({ bump: 'minor' })),
      actions.rollbackAction(idle, form({ version: '1.0.0' })),
      actions.previewSeedAction(form(seedFields)),
      actions.updateTenantAction(idle, form({})),
      actions.deleteTenantAction(idle, form({})),
      actions.renameSystemAction(idle, form({})),
      actions.deleteSystemAction(idle, form({})),
    ];
    for (const call of calls) await expect(call).rejects.toThrow('NEXT_NOT_FOUND');
    expect(await draft()).toBeUndefined();
  });

  it('the Studio pages are a 404 unless STUDIO_ENABLED=1', async () => {
    const { default: StudioLayout } = await import('../src/app/studio/layout');
    expect(await StudioLayout({ children: 'studio' })).toBe('studio');
    state.host = 'unknown.localhost:3100';
    await expect(StudioLayout({ children: 'studio' })).rejects.toThrow('NEXT_NOT_FOUND');
    state.host = 'initech.localhost:3100';
    vi.stubEnv('STUDIO_ENABLED', '0');
    await expect(StudioLayout({ children: 'studio' })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('an unregistered Host (unknown name, bare IP, DNS rebinding) gets a 404 from every action, never the platform tenant', async () => {
    for (const host of ['unknown.localhost:3100', '127.0.0.1:3100', '192.168.0.10:3100', 'attacker.example', '']) {
      state.host = host;
      await expect(actions.createTenantAction(idle, form({ id: 'squat', name: 'Squat', host: 'squat.localhost' })), host).rejects.toThrow('NEXT_NOT_FOUND');
      await expect(actions.publishAction(idle, form({ bump: 'minor' })), host).rejects.toThrow('NEXT_NOT_FOUND');
      await expect(actions.previewSeedAction(form(seedFields)), host).rejects.toThrow('NEXT_NOT_FOUND');
    }
    expect((await ctx.tenants.find('squat.localhost'))).toBeUndefined();
  });

  it('in production no Studio action mutates anything, unless the loopback-bound e2e opt-in is on', async () => {
    const refused = { status: 'error', message: 'The Studio cannot change anything in production until admin authentication exists.' };
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('PLATFORM_ORIGIN', 'https://app.example.com');
    vi.stubEnv('STUDIO_E2E_UNAUTHENTICATED', '1');
    expect(await actions.issueEmbedKeyAction()).toEqual(refused);
    expect(await actions.addEmbedOriginAction(idle, form({ origin: 'https://shop.example.com' }))).toEqual(refused);
    expect(await actions.startFromSeedAction(idle, form(seedFields))).toEqual(refused);
    expect(await actions.publishAction(idle, form({ bump: 'minor' }))).toEqual(refused);
    expect(await ctx.repository.getEmbedSettings('initech')).toEqual({ allowedOrigins: [], keys: [] });
    expect(await draft()).toBeUndefined();

    vi.stubEnv('PLATFORM_ORIGIN', 'http://127.0.0.1:3170');
    expect(await actions.startFromSeedAction(idle, form(seedFields))).toMatchObject({ status: 'success' });
  });

  it('tenants are created only from the configured admin host (exact host and port)', async () => {
    const fields = form({ id: 'hooli', name: 'Hooli', host: 'hooli.localhost' });
    const refused = { status: 'error', message: 'Tenants are managed from the platform admin host only.' };
    expect(await actions.createTenantAction(idle, fields)).toEqual(refused);
    state.host = 'localhost:3000';
    expect(await actions.createTenantAction(idle, fields)).toEqual(refused);
    vi.stubEnv('STUDIO_ADMIN_HOST', '');
    state.host = ADMIN_HOST;
    expect(await actions.createTenantAction(idle, fields)).toEqual(refused);
    vi.stubEnv('STUDIO_ADMIN_HOST', ADMIN_HOST);
    expect(await actions.createTenantAction(idle, fields)).toMatchObject({ status: 'success' });
    expect((await ctx.tenants.forHost('hooli.localhost')).id).toBe('hooli');
  });
});

describe('validation', () => {
  it('createTenant: id, name and host', async () => {
    state.host = ADMIN_HOST;
    const result = await actions.createTenantAction(idle, form({ id: 'Bad Id', name: '', host: 'http://x' }));
    expect(result.status).toBe('error');
    expect(Object.keys(result.fieldErrors!).sort()).toEqual(['host', 'id', 'name']);
    expect(await actions.createTenantAction(idle, form({ id: 'fonts', name: 'F', host: 'f.localhost' }))).toMatchObject({
      fieldErrors: { id: expect.stringMatching(/reserved/) },
    });
  });

  it('startFromTemplate: a known preset, and a colour only when overriding the brand', async () => {
    expect((await actions.startFromTemplateAction(idle, form({ preset: 'bootstrap' }))).fieldErrors).toHaveProperty('preset');
    expect((await actions.startFromTemplateAction(idle, form({ preset: 'default', overrideBrand: 'on', brand: 'url(x)' }))).fieldErrors).toHaveProperty('brand');
    expect(await draft()).toBeUndefined();
    expect(await actions.startFromTemplateAction(idle, form({ preset: 'default', brand: 'ignored' }))).toMatchObject({ status: 'success' });
    expect(await draft()).toMatchObject({ flow: 'template', extends: 'default', source: { format: 'dtcg', modes: {} } });
  });

  it('startFromSeed: colours, and font, corner and density from the offered options only', async () => {
    const bad = await actions.startFromSeedAction(
      idle,
      form({ primary: 'red; } body {', useNeutral: 'on', neutral: '', font: 'Comic Sans', corner: '__proto__', density: 'roomy' }),
    );
    expect(Object.keys(bad.fieldErrors!).sort()).toEqual(['corner', 'density', 'font', 'neutral', 'primary']);
    expect(await draft()).toBeUndefined();
    expect(await actions.startFromSeedAction(idle, form({ ...seedFields, useSecondary: 'on', secondary: '#9333EA' }))).toMatchObject({ status: 'success' });
    expect((await draft())!.source).toMatchObject({ format: 'seed', seed: { primary: '#1D4ED8', secondary: '#9333EA', corner: 'rounded' } });
  });

  it('importDtcg: files must be present, JSON objects and within the size limit', async () => {
    const huge = new File(['{"a":"' + 'x'.repeat(600 * 1024) + '"}'], 'huge.json');
    expect((await actions.importDtcgAction(idle, form({ kind: 'modes', extends: 'default' }))).fieldErrors).toHaveProperty('light');
    expect((await actions.importDtcgAction(idle, form({ kind: 'modes', extends: 'default', light: new File(['{ nope'], 'l.json') }))).fieldErrors).toEqual({
      light: 'l.json is not valid JSON.',
    });
    expect((await actions.importDtcgAction(idle, form({ kind: 'modes', extends: 'default', dark: json('d.json', [1]) }))).fieldErrors).toHaveProperty('dark');
    expect((await actions.importDtcgAction(idle, form({ kind: 'modes', extends: 'default', light: huge }))).fieldErrors!.light).toMatch(/larger than 512 KB/);
    expect((await actions.importDtcgAction(idle, form({ kind: 'zip', extends: 'default' }))).fieldErrors).toHaveProperty('kind');
    expect((await actions.importDtcgAction(idle, form({ kind: 'resolver', extends: 'nope' }))).fieldErrors).toHaveProperty('extends');
    expect(await draft()).toBeUndefined();

    // A file input left empty submits an empty File, which counts as no file.
    const nothingChosen = new File([], 'blob');
    expect(await actions.importDtcgAction(idle, form({ kind: 'modes', extends: 'default', light: json('light.json', figmaLight()), dark: nothingChosen }))).toMatchObject({
      status: 'success',
    });
    const ok = await actions.importDtcgAction(idle, form({ kind: 'modes', extends: 'default', light: json('light.json', figmaLight()), dark: json('dark.json', figmaDark()) }));
    expect(ok).toMatchObject({ status: 'success' });
    expect((await draft())!.source).toMatchObject({ format: 'dtcg', modes: { light: { primitive: {} }, dark: { primitive: {} } } });
  });

  it('importDtcg: a Resolver document with its referenced files, matched by file name', async () => {
    const resolver = {
      resolutionOrder: [{ $ref: '#/modifiers/theme' }],
      modifiers: { theme: { contexts: { light: [{ $ref: 'light.json' }], dark: [{ $ref: 'dark.json' }] } } },
    };
    const result = await actions.importDtcgAction(
      idle,
      form({ kind: 'resolver', extends: 'default', resolver: json('tokens.resolver.json', resolver), files: [json('light.json', figmaLight()), json('dark.json', figmaDark())] }),
    );
    expect(result).toMatchObject({ status: 'success' });
    const { result: compiled } = (await ctx.studio.compileDraft(tenant, tenant.id))!;
    expect(compiled.system!.tokens.light['color.brand.background']).toBe('#4F46E5');
    for (const files of [[json('light.json', {}), json('light.json', {})], [json('__proto__', {})], [json('constructor', {})]]) {
      const rejected = await actions.importDtcgAction(idle, form({ kind: 'resolver', extends: 'default', resolver: json('r.json', resolver), files }));
      expect(rejected.fieldErrors?.files, files[0].name).toMatch(/Two referenced files|not an allowed file name/);
    }
    const tooMany = Array.from({ length: 21 }, (_, i) => json(`f${i}.json`, {}));
    expect((await actions.importDtcgAction(idle, form({ kind: 'resolver', extends: 'default', resolver: json('r.json', resolver), files: tooMany }))).fieldErrors).toHaveProperty(
      'files',
    );
  });

  it('importShadcn: non-empty CSS within the size limit', async () => {
    expect((await actions.importShadcnAction(idle, form({ extends: 'default', css: '  ' }))).fieldErrors).toHaveProperty('css');
    expect((await actions.importShadcnAction(idle, form({ extends: 'default', css: 'a'.repeat(513 * 1024) }))).fieldErrors).toHaveProperty('css');
    expect(await actions.importShadcnAction(idle, form({ extends: 'default', css: fixture('shadcn-low-contrast.css') }))).toMatchObject({ status: 'success' });
  });

  it('saveMapping: canonical targets only; rows must be unmapped paths of the draft', async () => {
    await actions.importDtcgAction(idle, form({ kind: 'modes', extends: 'default', light: json('light.json', figmaLight()) }));
    expect((await actions.saveMappingAction(idle, form({ 'map:brand.outline': 'color.brand.evil' }))).fieldErrors).toEqual({
      'map:brand.outline': '"color.brand.evil" is not a canonical token.',
    });
    expect(await actions.saveMappingAction(idle, form({ 'map:../../etc': 'color.brand.stroke' }))).toMatchObject({
      status: 'error',
      message: expect.stringMatching(/not an unmapped token/),
    });
    expect(await actions.saveMappingAction(idle, form({ 'map:brand.outline': 'color.brand.stroke', 'map:brand.text-link': '' }))).toMatchObject({
      status: 'success',
    });
    expect((await draft())!.mapping).toMatchObject({ 'color.brand.stroke': 'brand.outline' });
  });

  it('applyFix: a known mode and canonical pair; the value never comes from the form', async () => {
    await actions.importShadcnAction(idle, form({ extends: 'default', css: fixture('shadcn-low-contrast.css') }));
    expect(await actions.applyFixAction(idle, form({ mode: 'sepia', fg: 'color.foreground.2', bg: 'color.surface.card' }))).toEqual({
      status: 'error',
      message: 'Unknown contrast pair.',
      fieldErrors: {},
    });
    const failing = (await ctx.studio.compileDraft(tenant, tenant.id))!.result.report.suggestions[0];
    const result = await actions.applyFixAction(idle, form({ mode: failing.mode, fg: failing.fg, bg: failing.bg, value: '#000000' }));
    expect(result.status).toBe('success');
    expect((await draft())!.pins![failing.mode]).toEqual({ [failing.token]: failing.suggested });
    expect(await actions.applyAllFixesAction(idle, form({}))).toMatchObject({ status: 'success' });
  });

  it('uploadFont: attestation, name, fallback and a real WOFF2 file of at most 2 MB', async () => {
    await actions.startFromSeedAction(idle, form(seedFields));
    const font = (bytes: Uint8Array<ArrayBuffer>, name = 'brand.woff2') => new File([bytes], name, { type: 'font/woff2' });
    const valid = { name: 'Brand Sans', fallback: 'system', attest: 'on' };

    const noAttest = await actions.uploadFontAction(idle, form({ ...valid, attest: '', file: font(woff2Bytes()) }));
    expect(Object.keys(noAttest.fieldErrors!)).toEqual(['attest']);
    const badMagic = new Uint8Array(woff2Bytes());
    badMagic.set([0x00, 0x01, 0x00, 0x00]);
    expect((await actions.uploadFontAction(idle, form({ ...valid, file: font(badMagic) }))).fieldErrors!.file).toMatch(/not a WOFF2 font/);
    expect((await actions.uploadFontAction(idle, form({ ...valid, file: font(woff2Bytes(2 * 1024 * 1024 + 8)) }))).fieldErrors!.file).toMatch(/larger than 2 MB/);
    expect((await actions.uploadFontAction(idle, form({ ...valid }))).fieldErrors!.file).toMatch(/Choose a .woff2 file/);
    const badName = await actions.uploadFontAction(idle, form({ ...valid, name: '"); } *{', fallback: 'wingdings', file: font(woff2Bytes()) }));
    expect(Object.keys(badName.fieldErrors!).sort()).toEqual(['fallback', 'name']);
    expect((await draft())!.font).toBeUndefined();

    // The file name and MIME type are irrelevant: the content decides.
    expect(await actions.uploadFontAction(idle, form({ ...valid, file: font(woff2Bytes(), 'whatever.txt') }))).toMatchObject({ status: 'success' });
    expect((await draft())!.font).toMatchObject({ name: 'Brand Sans', fallback: 'system', sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
  });

  it('publish: minor or major only, and a failing gate is a clear error', async () => {
    await actions.importShadcnAction(idle, form({ extends: 'default', css: fixture('shadcn-low-contrast.css') }));
    expect((await actions.publishAction(idle, form({ bump: 'patch' }))).fieldErrors).toHaveProperty('bump');
    const blocked = await actions.publishAction(idle, form({ bump: 'minor' }));
    expect(blocked).toMatchObject({ status: 'error', message: expect.stringMatching(/^Publishing is blocked by the gate: 0 error\(s\) and \d+ contrast failure\(s\)/) });
    await actions.applyAllFixesAction(idle, form({}));
    expect(await actions.publishAction(idle, form({ bump: 'minor' }))).toEqual({ status: 'success', message: 'Published 1.0.0. initech.localhost now renders it.' });
  });

  it('rollback: a valid, published version', async () => {
    expect(await actions.rollbackAction(idle, form({ version: '../../current' }))).toMatchObject({ status: 'error', message: 'Unknown version.' });
    expect(await actions.rollbackAction(idle, form({ version: '3.0.0' }))).toMatchObject({ status: 'error', message: '3.0.0 is not a published version.' });
  });

  it('previewSeed: validates like the wizard and saves nothing', async () => {
    expect(await actions.previewSeedAction(form({ ...seedFields, primary: 'nope' }))).toEqual({ errors: [expect.stringMatching(/Enter a colour/)] });
    const preview = await actions.previewSeedAction(form(seedFields));
    expect(preview.errors).toEqual([]);
    expect(preview.system!.manifest.id).toBe('initech');
    expect(await draft()).toBeUndefined();
  });

  it('an unexpected failure is logged and reported without details', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(ctx.studio, 'startDraft').mockRejectedValueOnce(new Error('EACCES: /secret/path'));
    // It may have failed part-way, so the message never claims that nothing changed.
    expect(await actions.startFromSeedAction(idle, form(seedFields))).toEqual({
      status: 'error',
      message: 'Something went wrong. Reload the Studio to see the current state before you try again.',
    });
    expect(error).toHaveBeenCalled();
  });

  it('previewSeed is rate-limited per tenant', async () => {
    const results = await Promise.all(Array.from({ length: 15 }, () => actions.previewSeedAction(form({ ...seedFields, primary: 'nope' }))));
    expect(results.some((r) => r.errors[0]?.startsWith('Too many preview requests'))).toBe(true);
  });

  it('embed settings: origins validated, a secret returned once, keys revoked by a valid id', async () => {
    expect((await actions.addEmbedOriginAction(idle, form({ origin: '' }))).fieldErrors).toHaveProperty('origin');
    expect(await actions.addEmbedOriginAction(idle, form({ origin: 'https://shop.example.com/path' }))).toMatchObject({ status: 'error', message: expect.stringMatching(/not an exact origin/) });
    expect(await actions.addEmbedOriginAction(idle, form({ origin: 'https://shop.example.com' }))).toMatchObject({ status: 'success' });
    const issued = await actions.issueEmbedKeyAction();
    expect(issued).toMatchObject({ status: 'success', secret: expect.stringMatching(/^[\w-]{43}$/) });
    const keyId = (await ctx.repository.getEmbedSettings('initech')).keys[0].id;
    expect(await actions.revokeEmbedKeyAction(idle, form({ keyId: '../x' }))).toMatchObject({ status: 'error', message: 'Unknown key.' });
    expect(await actions.revokeEmbedKeyAction(idle, form({ keyId }))).toMatchObject({ status: 'success' });
    expect(await actions.removeEmbedOriginAction(idle, form({ origin: 'https://shop.example.com' }))).toMatchObject({ status: 'success' });
    state.host = 'unknown.localhost:3100';
    await expect(actions.issueEmbedKeyAction()).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

describe('design systems', () => {
  const variantId = 'initech--dark';
  const create = (variant = 'dark', label = 'Dark') => actions.createSystemAction(idle, form({ variant, label }));

  it('createSystem: a valid name and label start the variant draft (nothing is registered or published yet)', async () => {
    expect(await create()).toEqual({ status: 'success', message: expect.stringMatching(/Dark draft created/), system: variantId });
    expect((await ctx.repository.getDraft(variantId))!.label).toBe('Dark');
    expect(await draft()).toBeUndefined();
    expect((await ctx.tenants.find('initech.localhost'))!.systems).toEqual(['default']);
    expect(await create()).toMatchObject({ status: 'error', message: expect.stringMatching(/already exists/) });
  });

  it('createSystem: invalid names and labels are field errors; no draft is written', async () => {
    for (const variant of ['', 'a--b', 'a b', '../x', 'x'.repeat(70)]) {
      expect((await create(variant)).fieldErrors, variant).toHaveProperty('variant');
    }
    for (const label of ['', 'x'.repeat(61), 'bad\u0007label']) expect((await create('ok', label)).fieldErrors, label).toHaveProperty('label');
    expect(await ctx.repository.getDraft('initech--ok')).toBeUndefined();
    // Names are lowercased, not rejected: Dark is dark.
    expect(await create('Dark', 'Dark')).toMatchObject({ status: 'success', system: variantId });
  });

  it('a form naming a design system edits that system only; without one it edits the tenant’s own', async () => {
    await create();
    expect(await actions.startFromSeedAction(idle, form({ ...seedFields, system: variantId }))).toMatchObject({ status: 'success' });
    expect((await ctx.repository.getDraft(variantId))!.flow).toBe('seed');
    expect((await ctx.repository.getDraft(variantId))!.label).toBe('Dark');
    expect(await draft()).toBeUndefined();
    expect(await actions.startFromSeedAction(idle, form(seedFields))).toMatchObject({ status: 'success' });
    expect((await draft())!.flow).toBe('seed');
    expect(await actions.startFromSeedAction(idle, form({ ...seedFields, system: 'initech' }))).toMatchObject({ status: 'success' });
  });

  it('a system the tenant does not own is refused by every system action, and nothing is written', async () => {
    await create();
    const refused = { status: 'error', message: 'Unknown design system.' };
    for (const system of ['acme', 'acme--dark', 'default', 'initech--nope', 'initech--', 'initech--A', '../acme', 'initech--x/..', variantId.toUpperCase(), 'x'.repeat(100)]) {
      const fields = { system };
      const calls = [
        actions.startFromTemplateAction(idle, form({ preset: 'default', ...fields })),
        actions.startFromSeedAction(idle, form({ ...seedFields, ...fields })),
        actions.importDtcgAction(idle, form({ kind: 'modes', extends: 'default', light: json('light.json', figmaLight()), ...fields })),
        actions.importShadcnAction(idle, form({ extends: 'default', css: ':root{}', ...fields })),
        actions.saveMappingAction(idle, form(fields)),
        actions.applyAllFixesAction(idle, form(fields)),
        actions.applyFixAction(idle, form(fields)),
        actions.uploadFontAction(idle, form(fields)),
        actions.publishAction(idle, form({ bump: 'minor', ...fields })),
        actions.rollbackAction(idle, form({ version: '1.0.0', ...fields })),
      ];
      for (const call of calls) expect(await call, system).toEqual(refused);
    }
    expect(await draft()).toBeUndefined();
    expect(await ctx.repository.getDraft('acme--dark')).toBeUndefined();
    expect(await ctx.repository.getDraft('initech--nope')).toBeUndefined();
  });

  it('an array of system values, or a non-text one, never selects anything', async () => {
    const data = form(seedFields);
    data.append('system', variantId);
    data.append('system', 'acme');
    // The first value counts and is checked like any other: an unregistered variant without a draft is refused.
    expect(await actions.startFromSeedAction(idle, data)).toEqual({ status: 'error', message: 'Unknown design system.' });
    const blob = form(seedFields);
    blob.append('system', new Blob(['acme']), 'x');
    expect(await actions.startFromSeedAction(idle, blob)).toMatchObject({ status: 'success' });
    expect(await draft()).toBeDefined();
  });

  it('another tenant’s Studio cannot reach this tenant’s variant', async () => {
    await create();
    await ctx.studio.createTenant({ id: 'hooli', name: 'Hooli', host: 'hooli.localhost' });
    state.host = 'hooli.localhost:3100';
    expect(await actions.startFromSeedAction(idle, form({ ...seedFields, system: variantId }))).toEqual({ status: 'error', message: 'Unknown design system.' });
    expect(await actions.publishAction(idle, form({ bump: 'minor', system: variantId }))).toEqual({ status: 'error', message: 'Unknown design system.' });
    expect(await ctx.repository.getDraft('hooli--dark')).toBeUndefined();
  });

  it('a variant publishes through its own action and joins the tenant’s systems', async () => {
    await create();
    await actions.startFromSeedAction(idle, form({ ...seedFields, system: variantId }));
    const published = await actions.publishAction(idle, form({ bump: 'minor', system: variantId }));
    expect(published).toMatchObject({ status: 'success', message: expect.stringContaining('Published 1.0.0') });
    expect((await ctx.tenants.find('initech.localhost'))!.systems).toEqual(['default', variantId]);
    expect(await ctx.store.getCurrent(variantId)).toBe('1.0.0');
    expect(await ctx.store.getCurrent('initech')).toBeUndefined();
    expect(await actions.rollbackAction(idle, form({ version: '1.0.0', system: variantId }))).toMatchObject({ status: 'success' });
  });

  it('the Studio page and the draft font route 404 for a system the host tenant does not own', async () => {
    const { default: StudioPage } = await import('../src/app/studio/page');
    for (const system of ['acme', 'acme--dark', 'initech--nope', ['initech', 'initech'], '../x']) {
      await expect(StudioPage({ searchParams: Promise.resolve({ system }) }), String(system)).rejects.toThrow('NEXT_NOT_FOUND');
    }
  });
});

describe('update and delete', () => {
  const variantId = 'initech--dark';
  /** Hooli, registered next to the tenant under test, is the one managed from the admin host. */
  beforeEach(async () => {
    await ctx.studio.createTenant({ id: 'hooli', name: 'Hooli', host: 'hooli.localhost' });
  });

  it('tenants are edited and deleted only from the admin host', async () => {
    const edit = () => actions.updateTenantAction(idle, form({ id: 'hooli', name: 'Hooli Inc', host: 'hooli.localhost' }));
    const del = () => actions.deleteTenantAction(idle, form({ id: 'hooli', confirm: 'hooli' }));
    const refused = { status: 'error', message: 'Tenants are managed from the platform admin host only.' };
    expect(await edit()).toEqual(refused);
    expect(await del()).toEqual(refused);
    expect((await ctx.tenants.find('hooli.localhost'))!.name).toBe('Hooli');
    state.host = ADMIN_HOST;
    expect(await edit()).toMatchObject({ status: 'success' });
    expect((await ctx.tenants.find('hooli.localhost'))!.name).toBe('Hooli Inc');
    expect(await del()).toMatchObject({ status: 'success' });
    expect(await ctx.tenants.find('hooli.localhost')).toBeUndefined();
  });

  it('updateTenant: field errors, a taken host, an unknown tenant; the id is never taken from the name', async () => {
    state.host = ADMIN_HOST;
    const result = await actions.updateTenantAction(idle, form({ id: 'hooli', name: '', host: 'http://x' }));
    expect(Object.keys(result.fieldErrors!).sort()).toEqual(['host', 'name']);
    expect(await actions.updateTenantAction(idle, form({ id: 'hooli', name: 'H', host: 'initech.localhost' }))).toMatchObject({ status: 'error', message: expect.stringMatching(/already belongs/) });
    expect(await actions.updateTenantAction(idle, form({ id: 'nobody', name: 'N', host: 'nobody.localhost' }))).toMatchObject({ status: 'error', message: expect.stringMatching(/no tenant/) });
  });

  it('the tenant serving the admin page keeps its host and cannot be deleted from it', async () => {
    state.host = ADMIN_HOST;
    const platform = await ctx.tenants.find('localhost');
    expect(platform?.id).toBe('platform');
    expect(await actions.updateTenantAction(idle, form({ id: 'platform', name: 'Platform', host: 'elsewhere.localhost' }))).toMatchObject({
      status: 'error',
      message: expect.stringMatching(/would lose access/),
    });
    expect(await actions.updateTenantAction(idle, form({ id: 'platform', name: 'Platform renamed', host: 'localhost' }))).toMatchObject({ status: 'success' });
    expect(await actions.deleteTenantAction(idle, form({ id: 'platform', confirm: 'platform' }))).toMatchObject({ status: 'error', message: expect.stringMatching(/cannot be deleted/) });
    expect((await ctx.tenants.find('localhost'))!.id).toBe('platform');
  });

  it('deleting asks for the id typed back; a wrong or missing confirmation deletes nothing', async () => {
    state.host = ADMIN_HOST;
    for (const confirm of [undefined, '', 'Hooli', 'initech']) {
      const result = await actions.deleteTenantAction(idle, form({ id: 'hooli', ...(confirm === undefined ? {} : { confirm }) }));
      expect(result, String(confirm)).toMatchObject({ status: 'error', fieldErrors: { confirm: expect.stringMatching(/Type hooli/) } });
    }
    expect(await actions.deleteTenantAction(idle, form({ confirm: 'x' }))).toMatchObject({ status: 'error', message: 'Unknown tenant.' });
    expect(await ctx.tenants.find('hooli.localhost')).toBeDefined();
  });

  it('renameSystem changes a variant’s label only, and never the tenant’s own system or a foreign one', async () => {
    await actions.createSystemAction(idle, form({ variant: 'dark', label: 'Dark' }));
    expect(await actions.renameSystemAction(idle, form({ system: variantId, label: 'Night' }))).toMatchObject({ status: 'success' });
    expect((await ctx.repository.getDraft(variantId))!.label).toBe('Night');
    expect((await actions.renameSystemAction(idle, form({ system: variantId, label: '' }))).fieldErrors).toHaveProperty('label');
    expect((await actions.renameSystemAction(idle, form({ system: variantId, label: 'bad\u0007' }))).fieldErrors).toHaveProperty('label');
    expect(await actions.renameSystemAction(idle, form({ label: 'Own' }))).toMatchObject({ status: 'error', message: expect.stringMatching(/rename Initech instead/) });
    expect(await actions.renameSystemAction(idle, form({ system: 'hooli--dark', label: 'Mine' }))).toEqual({ status: 'error', message: 'Unknown design system.' });
    expect((await ctx.repository.getDraft(variantId))!.label).toBe('Night');
  });

  it('deleteSystem needs the id typed back, deletes the variant and sends the Studio to the tenant’s own page', async () => {
    await actions.createSystemAction(idle, form({ variant: 'dark', label: 'Dark' }));
    for (const confirm of [undefined, '', 'dark', 'initech', 'INITECH--DARK']) {
      const result = await actions.deleteSystemAction(idle, form({ system: variantId, ...(confirm === undefined ? {} : { confirm }) }));
      expect(result, String(confirm)).toMatchObject({ status: 'error', fieldErrors: { confirm: expect.any(String) } });
    }
    expect(await ctx.repository.getDraft(variantId)).toBeDefined();
    await expect(actions.deleteSystemAction(idle, form({ system: variantId, confirm: variantId }))).rejects.toThrow('NEXT_REDIRECT:/studio');
    expect(await ctx.repository.getDraft(variantId)).toBeUndefined();
  });

  it('deleteSystem refuses the tenant’s own system and every system the host tenant does not own', async () => {
    await actions.createSystemAction(idle, form({ variant: 'dark', label: 'Dark' }));
    expect(await actions.deleteSystemAction(idle, form({ confirm: 'initech' }))).toMatchObject({ status: 'error', message: expect.stringMatching(/delete the tenant/) });
    expect(await actions.deleteSystemAction(idle, form({ system: 'initech', confirm: 'initech' }))).toMatchObject({ status: 'error', message: expect.stringMatching(/delete the tenant/) });
    for (const system of ['hooli--dark', 'default', 'initech--nope', '../x']) {
      expect(await actions.deleteSystemAction(idle, form({ system, confirm: system })), system).toEqual({ status: 'error', message: 'Unknown design system.' });
    }
    expect(await ctx.repository.getDraft(variantId)).toBeDefined();
  });

  it('another tenant’s Studio cannot delete this tenant’s variant', async () => {
    await actions.createSystemAction(idle, form({ variant: 'dark', label: 'Dark' }));
    state.host = 'hooli.localhost:3100';
    expect(await actions.deleteSystemAction(idle, form({ system: variantId, confirm: variantId }))).toEqual({ status: 'error', message: 'Unknown design system.' });
    expect(await actions.renameSystemAction(idle, form({ system: variantId, label: 'X' }))).toEqual({ status: 'error', message: 'Unknown design system.' });
    expect(await ctx.repository.getDraft(variantId)).toBeDefined();
  });

  it('in production no update or delete runs, unless the loopback-bound e2e opt-in is on', async () => {
    const refused = { status: 'error', message: 'The Studio cannot change anything in production until admin authentication exists.' };
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('PLATFORM_ORIGIN', 'https://app.example.com');
    vi.stubEnv('STUDIO_E2E_UNAUTHENTICATED', '1');
    state.host = ADMIN_HOST;
    expect(await actions.updateTenantAction(idle, form({ id: 'hooli', name: 'H', host: 'hooli.localhost' }))).toEqual(refused);
    expect(await actions.deleteTenantAction(idle, form({ id: 'hooli', confirm: 'hooli' }))).toEqual(refused);
    expect(await actions.renameSystemAction(idle, form({ label: 'x' }))).toEqual(refused);
    expect(await actions.deleteSystemAction(idle, form({ system: variantId, confirm: variantId }))).toEqual(refused);
    expect(await ctx.tenants.find('hooli.localhost')).toBeDefined();
  });
});

describe('design systems: seed preview', () => {
  it('compiles for a system the tenant owns and refuses a foreign one (a fresh tenant: the preview limit is per tenant)', async () => {
    await ctx.studio.createTenant({ id: 'fresh', name: 'Fresh', host: 'fresh.localhost' });
    state.host = 'fresh.localhost:3100';
    for (const system of ['initech', 'initech--dark', 'default', '../x']) {
      expect(await actions.previewSeedAction(form({ ...seedFields, system })), system).toEqual({ errors: ['Unknown design system.'] });
    }
    expect((await actions.previewSeedAction(form({ ...seedFields, system: 'fresh' }))).system).toBeDefined();
    expect((await actions.previewSeedAction(form(seedFields))).system).toBeDefined();
  });
});
