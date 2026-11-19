import { afterAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FsStudioRepository } from '../src/server/studio/fs-repository';
import { seedInput } from '../src/server/studio/inputs';
import type { VersionRecord } from '../src/server/studio/repository';
import { initech } from './helpers';

const input = seedInput({ primary: '#1D4ED8', corner: 'rounded', density: 'compact' });
const record = (version: string): VersionRecord => ({ version, publishedAt: '2026-11-20T10:00:00.000Z', canonicalVersion: '1.1.0', reason: 'publish', input });

describe('FsStudioRepository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ds-repo-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const repo = new FsStudioRepository(dir);

  it('stores tenant records; saving the same id replaces it; concurrent saves are serialised', async () => {
    expect(await repo.listTenants()).toEqual([]);
    await Promise.all([
      repo.saveTenant(initech),
      repo.saveTenant({ ...initech, id: 'hooli', host: 'hooli.localhost', name: 'Hooli' }),
      repo.saveTenant({ ...initech, id: 'umbrella', host: 'umbrella.localhost', name: 'Umbrella' }),
    ]);
    await repo.saveTenant({ ...initech, systemId: 'initech' });
    const tenants = await repo.listTenants();
    expect(tenants.map((t) => t.id).sort()).toEqual(['hooli', 'initech', 'umbrella']);
    expect(tenants.find((t) => t.id === 'initech')!.systemId).toBe('initech');
    expect(readdirSync(dir).filter((f) => f.includes('.tmp-'))).toEqual([]);
  });

  it('rejects invalid tenant records', async () => {
    await expect(repo.saveTenant({ ...initech, host: 'x.localhost/../../' })).rejects.toThrow(/Invalid tenant record/);
  });

  it('keeps one mutable draft per tenant', async () => {
    expect(await repo.getDraft('initech')).toBeUndefined();
    await repo.saveDraft('initech', { ...input, updatedAt: '1' });
    await repo.saveDraft('initech', { ...input, pins: { light: { 'color.foreground.2': '#333333' } }, updatedAt: '2' });
    expect(await repo.getDraft('initech')).toMatchObject({ updatedAt: '2', pins: { light: { 'color.foreground.2': '#333333' } } });
  });

  it('version records are immutable', async () => {
    await repo.saveVersion('initech', record('1.0.0'));
    await expect(repo.saveVersion('initech', { ...record('1.0.0'), reason: 'recompile' })).rejects.toThrow(/immutable/);
    expect(await repo.getVersion('initech', '1.0.0')).toEqual(record('1.0.0'));
    expect(await repo.getVersion('initech', '9.9.9')).toBeUndefined();
  });

  it('never builds a path from an invalid id or version', async () => {
    await expect(repo.getDraft('../../etc')).rejects.toThrow(/Invalid design-system id/);
    await expect(repo.saveDraft('a/b', { ...input, updatedAt: '1' })).rejects.toThrow(/Invalid design-system id/);
    await expect(repo.getVersion('initech', '../1.0.0')).rejects.toThrow(/Invalid design-system version/);
    expect(existsSync(join(dir, '..', 'etc.json'))).toBe(false);
  });

  it('a corrupt record file is an error, not silently empty', async () => {
    writeFileSync(join(dir, 'tenants.json'), '{ not json');
    await expect(repo.listTenants()).rejects.toThrow(SyntaxError);
    expect(readFileSync(join(dir, 'tenants.json'), 'utf8')).toBe('{ not json');
  });
});
