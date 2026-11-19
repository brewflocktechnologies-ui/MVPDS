import 'server-only';
import type { Tenant } from '../tenants';
import { repository } from './design-systems';
import type { PublishedSystem } from './published';
import { fontFaceCss } from './studio/fonts';

/** Version records are immutable, so a version's font face is cached for the life of the process. */
const faces = new Map<string, string | null>();

/**
 * The `@font-face` rule for the web font of the rendered version, when it is the
 * tenant's own Studio-published system and that version has an uploaded font.
 */
export async function publishedFontFace(tenant: Tenant, { systemId, version }: PublishedSystem): Promise<string | undefined> {
  if (systemId !== tenant.id) return undefined;
  const key = `${systemId}@${version}`;
  if (!faces.has(key)) {
    try {
      const font = (await repository.getVersion(systemId, version))?.input.font;
      faces.set(key, font ? fontFaceCss(systemId, font) : null);
    } catch (error) {
      // The page still renders with the fallback stack; the next request tries again.
      console.error(`[studio] cannot read the version record of ${key}`, error);
      return undefined;
    }
  }
  return faces.get(key) ?? undefined;
}
