/**
 * A tenant's embed settings, managed in its Studio: the exact origins its chat may
 * run on, and the secrets its backend mints embed tokens with. A secret is shown
 * once, when it is issued; only its SHA-256 is stored. Several keys can be active,
 * so a tenant rotates by issuing a new key, deploying it, then revoking the old one.
 * Every change is a locked, atomic read-modify-write in the Studio repository.
 */
import { randomBytes } from 'node:crypto';
import { embedAttributes, type EmbedWidget } from '@ds/embed/config';
import { isValidOrigin } from '@ds/embed/origin';
import { generateTenantSecret, hashTenantSecret } from '@ds/embed-auth';
import type { Tenant } from '../../tenants';
import type { EmbedSettings, StudioRepository } from './repository';
import { StudioError } from './studio';

export const MAX_EMBED_ORIGINS = 20;
export const MAX_EMBED_KEYS = 5;

export interface EmbedSettingsServiceOptions {
  repository: Pick<StudioRepository, 'getEmbedSettings' | 'updateEmbedSettings'>;
  /** Accept http://localhost origins (development and e2e only). */
  allowLocalhost: boolean;
  now?: () => Date;
  generateSecret?: () => string;
}

export function createEmbedSettingsService({ repository, allowLocalhost, now = () => new Date(), generateSecret = generateTenantSecret }: EmbedSettingsServiceOptions) {
  const update = (tenant: Tenant, change: (current: EmbedSettings) => EmbedSettings) => repository.updateEmbedSettings(tenant.id, change);
  /** Origins and keys only: the widget's customisation dropped. */
  const withoutWidget = ({ allowedOrigins, keys }: EmbedSettings): EmbedSettings => ({ allowedOrigins, keys });

  return {
    get: (tenant: Tenant) => repository.getEmbedSettings(tenant.id),

    async addOrigin(tenant: Tenant, origin: string): Promise<void> {
      if (!isValidOrigin(origin, { allowLocalhost })) {
        throw new StudioError(`${origin} is not an exact origin such as https://shop.example.com${allowLocalhost ? ' (or http://localhost:<port> in development)' : ''}.`);
      }
      await update(tenant, (current) => {
        if (current.allowedOrigins.includes(origin)) throw new StudioError(`${origin} is already allowed.`);
        if (current.allowedOrigins.length >= MAX_EMBED_ORIGINS) throw new StudioError(`At most ${MAX_EMBED_ORIGINS} origins can be allowed.`);
        return { ...current, allowedOrigins: [...current.allowedOrigins, origin] };
      });
    },

    async removeOrigin(tenant: Tenant, origin: string): Promise<void> {
      await update(tenant, (current) => {
        if (!current.allowedOrigins.includes(origin)) throw new StudioError(`${origin} is not an allowed origin.`);
        return { ...current, allowedOrigins: current.allowedOrigins.filter((o) => o !== origin) };
      });
    },

    /** A new secret: returned once, never stored (only its hash is). */
    async issueKey(tenant: Tenant): Promise<{ id: string; secret: string }> {
      const at = now();
      const id = `key-${at.toISOString().slice(0, 10).replaceAll('-', '')}-${randomBytes(4).toString('hex')}`;
      const secret = generateSecret();
      await update(tenant, (current) => {
        if (current.keys.length >= MAX_EMBED_KEYS) throw new StudioError(`At most ${MAX_EMBED_KEYS} keys can be active. Revoke one first.`);
        return { ...current, keys: [...current.keys, { id, sha256: hashTenantSecret(secret), createdAt: at.toISOString() }] };
      });
      return { id, secret };
    },

    /** Stores the chat widget's customisation; settings equal to the defaults are stored as none. */
    async saveWidget(tenant: Tenant, widget: EmbedWidget): Promise<void> {
      await update(tenant, (current) => (embedAttributes(widget).length ? { ...withoutWidget(current), widget } : withoutWidget(current)));
    },

    /** Back to the defaults; origins and keys are kept. */
    async resetWidget(tenant: Tenant): Promise<void> {
      await update(tenant, withoutWidget);
    },

    async revokeKey(tenant: Tenant, keyId: string): Promise<void> {
      await update(tenant, (current) => {
        if (!current.keys.some((k) => k.id === keyId)) throw new StudioError(`There is no active key ${keyId}.`);
        return { ...current, keys: current.keys.filter((k) => k.id !== keyId) };
      });
    },
  };
}

export type EmbedSettingsService = ReturnType<typeof createEmbedSettingsService>;
