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
}));
vi.mock('../src/server/design-systems', () => ({
  get studio() {
    return state.studio;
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
      actions.applyAllFixesAction(),
      actions.applyFixAction(idle, form({})),
      actions.uploadFontAction(idle, form({})),
      actions.publishAction(idle, form({ bump: 'minor' })),
      actions.rollbackAction(idle, form({ version: '1.0.0' })),
      actions.previewSeedAction(form(seedFields)),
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
    expect(await actions.createTenantAction(idle, form({ id: 'fluent2', name: 'F', host: 'f.localhost' }))).toMatchObject({
      fieldErrors: { id: expect.stringMatching(/reserved/) },
    });
  });

  it('startFromTemplate: a known preset, and a colour only when overriding the brand', async () => {
    expect((await actions.startFromTemplateAction(idle, form({ preset: 'bootstrap' }))).fieldErrors).toHaveProperty('preset');
    expect((await actions.startFromTemplateAction(idle, form({ preset: 'fluent2', overrideBrand: 'on', brand: 'url(x)' }))).fieldErrors).toHaveProperty('brand');
    expect(await draft()).toBeUndefined();
    expect(await actions.startFromTemplateAction(idle, form({ preset: 'fluent2', brand: 'ignored' }))).toMatchObject({ status: 'success' });
    expect(await draft()).toMatchObject({ flow: 'template', extends: 'fluent2', source: { format: 'dtcg', modes: {} } });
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
    const { result: compiled } = (await ctx.studio.compileDraft(tenant))!;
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
    const failing = (await ctx.studio.compileDraft(tenant))!.result.report.suggestions[0];
    const result = await actions.applyFixAction(idle, form({ mode: failing.mode, fg: failing.fg, bg: failing.bg, value: '#000000' }));
    expect(result.status).toBe('success');
    expect((await draft())!.pins![failing.mode]).toEqual({ [failing.token]: failing.suggested });
    expect(await actions.applyAllFixesAction()).toMatchObject({ status: 'success' });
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
    await actions.applyAllFixesAction();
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
