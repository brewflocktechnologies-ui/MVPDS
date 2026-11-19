/**
 * Filesystem StudioRepository (Node only), beside the design-system store:
 *   <root>/tenants.json                      { "tenants": Tenant[] }
 *   <root>/drafts/<tenant>.json              StudioDraft      (mutable)
 *   <root>/versions/<tenant>/<version>.json  VersionRecord    (immutable)
 * Ids and versions are checked with the store's rules before any path is built.
 * Files are written to a temporary sibling and renamed into place, so a crash
 * never leaves a half-written record. Read-modify-write of tenants.json is
 * serialised within the process; one writer process is assumed (as for the fs store).
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { assertValidSystemId, assertValidVersion } from '@ds/tokens';
import { tenantProblems, type Tenant } from '../../tenants';
import type { StudioDraft, StudioRepository, VersionRecord } from './repository';

async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
}

async function writeJson(file: string, value: unknown, { exclusive = false } = {}): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  if (exclusive) {
    // `wx` fails if the file exists, so an immutable record is never replaced.
    await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
    return;
  }
  const tmp = `${file}.tmp-${randomUUID()}`;
  try {
    await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
    await rename(tmp, file);
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
}

export class FsStudioRepository implements StudioRepository {
  #tenantWrites: Promise<unknown> = Promise.resolve();

  constructor(private readonly root: string) {}

  #draftFile(tenantId: string) {
    assertValidSystemId(tenantId);
    return join(this.root, 'drafts', `${tenantId}.json`);
  }

  #versionFile(tenantId: string, version: string) {
    assertValidSystemId(tenantId);
    assertValidVersion(version);
    return join(this.root, 'versions', tenantId, `${version}.json`);
  }

  async listTenants(): Promise<Tenant[]> {
    return (await readJson<{ tenants: Tenant[] }>(join(this.root, 'tenants.json')))?.tenants ?? [];
  }

  saveTenant(tenant: Tenant): Promise<void> {
    const problems = Object.values(tenantProblems(tenant));
    if (problems.length) return Promise.reject(new Error(`Invalid tenant record: ${problems.join(' ')}`));
    const write = this.#tenantWrites.then(async () => {
      const tenants = (await this.listTenants()).filter((t) => t.id !== tenant.id);
      await writeJson(join(this.root, 'tenants.json'), { tenants: [...tenants, tenant] });
    });
    this.#tenantWrites = write.catch(() => undefined);
    return write;
  }

  async getDraft(tenantId: string) {
    return readJson<StudioDraft>(this.#draftFile(tenantId));
  }

  async saveDraft(tenantId: string, draft: StudioDraft) {
    return writeJson(this.#draftFile(tenantId), draft);
  }

  async getVersion(tenantId: string, version: string) {
    return readJson<VersionRecord>(this.#versionFile(tenantId, version));
  }

  async saveVersion(tenantId: string, record: VersionRecord) {
    try {
      await writeJson(this.#versionFile(tenantId, record.version), record, { exclusive: true });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new Error(`${tenantId}@${record.version} already has a version record (versions are immutable)`);
      }
      throw err;
    }
  }
}
