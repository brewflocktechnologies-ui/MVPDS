import { afterEach, describe, expect, it } from 'vitest';
import { parseArtifacts } from '@ds/tokens';
import { PublishBlockedError } from '@ds/token-compiler';
import { importInput, mappingChoices, seedInput, sourcePaths, templateInput } from '../src/server/studio/inputs';
import { StudioError } from '../src/server/studio/studio';
import { figmaDark, figmaLight, figmaMapping, fixture, initech, tempStudio, woff2Bytes } from './helpers';

const seed = seedInput({ primary: '#1D4ED8', corner: 'rounded', density: 'compact' });
const shadcn = () => importInput('shadcn', { format: 'shadcn-css', css: fixture('shadcn-low-contrast.css') }, 'default');
const figma = () => importInput('dtcg', { format: 'dtcg', modes: { light: figmaLight(), dark: figmaDark() } }, 'default');

let ctx: ReturnType<typeof tempStudio>;
afterEach(() => ctx?.cleanup());

async function onboarded() {
  ctx = tempStudio();
  const tenant = await ctx.studio.createTenant({ id: initech.id, name: initech.name, host: initech.host });
  return { ...ctx, tenant };
}

describe('onboarding', () => {
  it('registers a tenant host that renders the platform default until its first publish', async () => {
    const { tenant, tenants } = await onboarded();
    expect(tenant).toEqual({ ...initech, systemId: 'default' });
    expect(await tenants.forHost('initech.localhost:3100')).toEqual(tenant);
  });

  it('refuses duplicate ids or hosts and invalid records', async () => {
    const { studio } = await onboarded();
    await expect(studio.createTenant({ id: 'initech', name: 'Again', host: 'other.localhost' })).rejects.toThrow(/already exists/);
    await expect(studio.createTenant({ id: 'other', name: 'Other', host: 'acme.localhost' })).rejects.toThrow(/already belongs/);
    await expect(studio.createTenant({ id: 'material3', name: 'M', host: 'm.localhost' })).rejects.toBeInstanceOf(StudioError);
  });
});

describe('drafts', () => {
  it('needs a draft before working on one', async () => {
    const { studio, tenant } = await onboarded();
    expect(await studio.compileDraft(tenant)).toBeUndefined();
    await expect(studio.publish(tenant, 'minor')).rejects.toThrow(/Start a draft first/);
  });

  it('a template draft is the preset under the tenant id, optionally with its brand replaced', async () => {
    const { studio, tenant } = await onboarded();
    await studio.startDraft(tenant, templateInput('material3'));
    const plain = (await studio.compileDraft(tenant))!;
    expect(plain.result.report.passed).toBe(true);
    expect(plain.result.system!.manifest).toMatchObject({ id: 'initech', extends: 'material3', version: '1.0.0' });

    await studio.startDraft(tenant, templateInput('material3', '#B91C1C'));
    const branded = (await studio.compileDraft(tenant))!;
    expect(branded.result.system!.tokens.light['color.brand.background']).toBe('#B91C1C');
    expect(branded.result.system!.manifest.origins.dark['color.brand.background']).toBe('generated');
  });

  it('starting again replaces source, pins and mapping, but keeps the font', async () => {
    const { studio, tenant, repository } = await onboarded();
    await studio.startDraft(tenant, shadcn());
    await studio.setFont(tenant, { name: 'Brand Sans', fallback: 'system', bytes: woff2Bytes() });
    await studio.applyAllFixes(tenant);
    await studio.startDraft(tenant, seed);
    const draft = (await repository.getDraft('initech'))!;
    expect(draft.flow).toBe('seed');
    expect(draft.pins).toBeUndefined();
    expect(draft.font?.name).toBe('Brand Sans');
  });
});

describe('mapping (Figma-style DTCG export)', () => {
  it('lists the non-canonical source paths, maps them, and keeps canonical-named paths mapped as themselves', async () => {
    const { studio, tenant, repository } = await onboarded();
    await studio.startDraft(tenant, figma());
    const before = (await studio.compileDraft(tenant))!;
    expect(before.result.report.unmapped).toEqual(expect.arrayContaining(Object.keys(figmaMapping)));
    expect(sourcePaths(before.draft.source).canonical).toEqual(['color.brand.background', 'color.foreground.on-brand']);

    await studio.setMapping(tenant, figmaMapping);
    const draft = (await repository.getDraft('initech'))!;
    expect(mappingChoices(draft.mapping)).toEqual(figmaMapping);
    const { result } = (await studio.compileDraft(tenant))!;
    expect(result.report.errors).toEqual([]);
    expect(result.report.unmapped.some((p) => p in figmaMapping)).toBe(false);
    const { light, dark } = result.system!.tokens;
    // Aliases resolved through the primitives, structured sRGB colours normalised.
    expect(light['color.brand.background']).toBe('#4F46E5');
    expect(light['color.brand.foreground']).toBe('#4338CA');
    expect(dark['color.foreground.on-brand']).toBe('#1E1B4B');
    expect(light['radius.control']).toBe('6px');
    expect(result.report.passed).toBe(true);
  });

  it('rejects rows that are not unmapped paths of this source, unknown targets and duplicate targets', async () => {
    const { studio, tenant } = await onboarded();
    await studio.startDraft(tenant, figma());
    await expect(studio.setMapping(tenant, { 'no.such.path': 'color.brand.foreground' })).rejects.toThrow(/not an unmapped token/);
    await expect(studio.setMapping(tenant, { 'brand.outline': 'color.brand.nope' })).rejects.toThrow(/not a canonical token/);
    await expect(studio.setMapping(tenant, { 'brand.outline': 'color.brand.stroke', 'brand.text-link': 'color.brand.stroke' })).rejects.toThrow(
      /both mapped to color\.brand\.stroke/,
    );
  });

  it('has nothing to map for a seed draft', async () => {
    const { studio, tenant } = await onboarded();
    await studio.startDraft(tenant, seed);
    await expect(studio.setMapping(tenant, {})).rejects.toThrow(/no unmapped source tokens/);
  });
});

describe('contrast fixes (shadcn import that fails the gate)', () => {
  it('apply all: pins the joint fix plan, and the draft then passes', async () => {
    const { studio, tenant, repository } = await onboarded();
    await studio.startDraft(tenant, shadcn());
    const failing = (await studio.compileDraft(tenant))!.result.report;
    expect(failing.passed).toBe(false);
    expect(failing.fix?.passed).toBe(true);

    await studio.applyAllFixes(tenant);
    const draft = (await repository.getDraft('initech'))!;
    expect(draft.pins).toEqual({ light: failing.fix!.patches.light, dark: failing.fix!.patches.dark });
    expect((await studio.compileDraft(tenant))!.result.report.passed).toBe(true);
    await expect(studio.applyAllFixes(tenant)).rejects.toThrow(/nothing to fix/);
  });

  it('apply one: pins the compiler’s suggestion for that pair only', async () => {
    const { studio, tenant, repository } = await onboarded();
    await studio.startDraft(tenant, shadcn());
    const { suggestions } = (await studio.compileDraft(tenant))!.result.report;
    const first = suggestions[0];
    await studio.applyFix(tenant, { mode: first.mode, fg: first.fg, bg: first.bg });
    expect((await repository.getDraft('initech'))!.pins).toEqual({ light: {}, dark: {}, [first.mode]: { [first.token]: first.suggested } });
    await expect(studio.applyFix(tenant, { mode: 'light', fg: 'color.foreground.1', bg: 'color.surface.canvas' })).rejects.toThrow(/No suggested fix/);
  });
});

describe('publish and rollback', () => {
  it('a failing gate blocks publishing and writes nothing', async () => {
    const { studio, tenant, store, repository } = await onboarded();
    await studio.startDraft(tenant, shadcn());
    await expect(studio.publish(tenant, 'minor')).rejects.toBeInstanceOf(PublishBlockedError);
    expect(await store.listVersions('initech')).toEqual([]);
    expect(await repository.getVersion('initech', '1.0.0')).toBeUndefined();
  });

  it('publishes 1.0.0, records its input, switches the tenant to its own system and reports the pointer move', async () => {
    const { studio, tenant, store, repository, tenants, changed } = await onboarded();
    await studio.startDraft(tenant, seed);
    expect(await studio.publish(tenant, 'minor')).toBe('1.0.0');
    expect(await store.getCurrent('initech')).toBe('1.0.0');
    expect(await repository.getVersion('initech', '1.0.0')).toMatchObject({ reason: 'publish', canonicalVersion: '1.1.0', input: seed });
    expect((await tenants.forHost('initech.localhost')).systemId).toBe('initech');
    expect(changed).toEqual(['initech']);
  });

  it('minor by default, major on request; rollback moves the pointer to a published version only', async () => {
    const { studio, tenant, store, changed } = await onboarded();
    await studio.startDraft(tenant, seed);
    await studio.publish(tenant, 'minor');
    await studio.publish(tenant, 'minor');
    expect(await studio.publish(tenant, 'major')).toBe('2.0.0');
    await studio.rollback(tenant, '1.0.0');
    expect(await store.getCurrent('initech')).toBe('1.0.0');
    // A publish after a rollback still goes above every version.
    expect(await studio.publish(tenant, 'minor')).toBe('2.1.0');
    await expect(studio.rollback(tenant, '9.9.9')).rejects.toThrow(/not a published version/);
    expect(changed.length).toBe(5);
    const rows = await studio.versions({ ...tenant, systemId: 'initech' });
    expect(rows.map((r) => [r.version, r.current])).toEqual([
      ['2.1.0', true],
      ['2.0.0', false],
      ['1.1.0', false],
      ['1.0.0', false],
    ]);
    expect(rows[0].record?.reason).toBe('publish');
  });
});

describe('publish order and failures', () => {
  it('a failing record write leaves the version written but not current, and the tenant unchanged; a retry publishes the next version', async () => {
    let failRecords = true;
    ctx = tempStudio({
      wrapRepository: (repo) =>
        new Proxy(repo, {
          get(target, prop, receiver) {
            if (prop === 'saveVersion' && failRecords) return async () => Promise.reject(new Error('EIO: disk failure'));
            const value = Reflect.get(target, prop, receiver);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        }),
    });
    const { studio, store, tenants, changed } = ctx;
    const tenant = await studio.createTenant({ id: initech.id, name: initech.name, host: initech.host });
    await studio.startDraft(tenant, seed);
    await expect(studio.publish(tenant, 'minor')).rejects.toThrow('EIO');
    expect(await store.listVersions('initech')).toEqual(['1.0.0']);
    expect(await store.getCurrent('initech')).toBeUndefined();
    expect((await tenants.forHost('initech.localhost')).systemId).toBe('default');
    expect(changed).toEqual([]);

    failRecords = false;
    expect(await studio.publish(tenant, 'minor')).toBe('1.1.0');
    expect(await store.getCurrent('initech')).toBe('1.1.0');
  });

  it('concurrent publishes are serialised: two distinct versions, and current is the later one', async () => {
    const { studio, tenant, store, repository } = await onboarded();
    await studio.startDraft(tenant, seed);
    const versions = await Promise.all([studio.publish(tenant, 'minor'), studio.publish(tenant, 'minor')]);
    expect(versions.sort()).toEqual(['1.0.0', '1.1.0']);
    expect(await store.getCurrent('initech')).toBe('1.1.0');
    expect(await repository.getVersion('initech', '1.0.0')).toBeDefined();
    expect(await repository.getVersion('initech', '1.1.0')).toBeDefined();
  });

  it('two Studio processes on the same storage publish one at a time (lock file)', async () => {
    const first = await onboarded();
    const second = tempStudio({ dir: first.dir });
    await first.studio.startDraft(first.tenant, seed);
    const versions = await Promise.all([first.studio.publish(first.tenant, 'minor'), second.studio.publish(first.tenant, 'major')]);
    expect(new Set(versions).size).toBe(2);
    expect(await first.store.listVersions('initech')).toHaveLength(2);
    expect(versions).toContain(await first.store.getCurrent('initech'));
  });

  it('a seed tenant’s first publish stores only its system id override', async () => {
    ctx = tempStudio();
    const acme = await ctx.tenants.forHost('acme.localhost');
    await ctx.studio.startDraft(acme, templateInput('fluent2'));
    await ctx.studio.publish(acme, 'minor');
    expect(await ctx.repository.listTenants()).toEqual([{ id: 'acme', systemId: 'acme' }]);
    expect(await ctx.tenants.forHost('acme.localhost')).toEqual({ ...acme, systemId: 'acme' });
  });
});

describe('fonts', () => {
  it('a draft font is private; publishing makes it public, lists it in the manifest and pins font.family.base', async () => {
    const { studio, tenant, store, fonts, repository } = await onboarded();
    await studio.startDraft(tenant, seed);
    await studio.setFont(tenant, { name: 'Brand Sans', fallback: 'serif', bytes: woff2Bytes() });
    const { sha256 } = (await repository.getDraft('initech'))!.font!;
    expect(await fonts.get('initech', sha256)).toBeUndefined();
    expect(await fonts.getDraft('initech', sha256)).toBeDefined();

    await studio.publish(tenant, 'minor');
    expect(await fonts.get('initech', sha256)).toBeDefined();
    const system = parseArtifacts((await store.getVersion('initech', '1.0.0'))!);
    expect(system.manifest.fonts).toEqual([{ family: 'ds-initech-brand-sans', src: `/fonts/initech/${sha256}.woff2`, display: 'swap' }]);
    expect(system.tokens.light['font.family.base']).toMatch(/^'ds-initech-brand-sans', Charter/);
    expect(system.manifest.origins.dark['font.family.base']).toBe('authored');
  });

  it('replaced fonts are collected unless a published version still uses them', async () => {
    const { studio, tenant, fonts, repository } = await onboarded();
    await studio.startDraft(tenant, seed);
    await studio.setFont(tenant, { name: 'First', fallback: 'system', bytes: woff2Bytes(64, 1) });
    const first = (await repository.getDraft('initech'))!.font!.sha256;
    await studio.setFont(tenant, { name: 'Used', fallback: 'system', bytes: woff2Bytes(64, 2) });
    const used = (await repository.getDraft('initech'))!.font!.sha256;
    expect(await fonts.getDraft('initech', first)).toBeUndefined();

    await studio.publish(tenant, 'minor');
    await studio.setFont(tenant, { name: 'Second', fallback: 'system', bytes: woff2Bytes(64, 3) });
    // 1.0.0 still uses the replaced font: it stays public, so a rollback keeps working.
    expect(await fonts.get('initech', used)).toBeDefined();
  });

  it('the per-tenant quota is a clear error', async () => {
    const { studio, tenant, fonts } = await onboarded();
    await studio.startDraft(tenant, seed);
    for (let i = 0; i < 10; i++) await fonts.putDraft('initech', woff2Bytes(64, i + 10));
    await expect(studio.setFont(tenant, { name: 'Eleventh', fallback: 'system', bytes: woff2Bytes(64, 99) })).rejects.toThrow(/at most 10 fonts/);
  });
});

describe('compile cache', () => {
  it('an unchanged draft is compiled once; any change compiles again', async () => {
    const { studio, tenant } = await onboarded();
    await studio.startDraft(tenant, seed);
    const first = (await studio.compileDraft(tenant))!.result;
    expect((await studio.compileDraft(tenant))!.result).toBe(first);
    await studio.startDraft(tenant, seedInput({ primary: '#0F766E', corner: 'rounded', density: 'compact' }));
    expect((await studio.compileDraft(tenant))!.result).not.toBe(first);
  });
});
