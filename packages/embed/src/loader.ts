/**
 * Chat embed loader (`embed/v1/loader.js`): a small classic script.
 *
 *   <script src="https://cdn.example/embed/v1/loader.js"
 *           data-system="acme" data-mode="system" data-dir="ltr" async></script>
 *
 * Reads its `data-*` config, finds the CDN base from its own `src`, and in
 * parallel (1) resolves the published design-system version
 * (`ds/<system>/current.json`) and fetches its `tokens.json`, and (2) imports
 * the launcher chunk. Then it mounts one `<ds-chat-widget-v1>`. The panel
 * loads only when opened. Nothing on the host page is patched (no polyfills).
 *
 * Auth: the host page defines
 *   window.dsChat = { getToken: ({ refresh }) => token | undefined | Promise<…> }
 * returning a short-lived JWT its backend got from our token endpoint (never
 * the tenant secret). It is called when the panel needs a token, with
 * `refresh: true` when the last one was rejected or is about to expire.
 * `undefined` means the visitor isn't signed in: the panel says so.
 */
import { assertValidVersion } from '@ds/tokens';
import { assertTokensShape, cdnBase, isRecord, pointerUrl, readEmbedConfigLeniently, tokensUrl } from './config';
import type * as Launcher from './launcher';

/** Hashed launcher chunk path relative to the loader, injected at build time from the Vite manifest. */
declare const __DS_LAUNCHER_CHUNK__: string;

declare global {
  interface Window {
    dsChat?: { getToken?: Launcher.GetToken };
  }
}

/** Set once per page, so a snippet pasted twice (or two loader versions of v1) mounts one widget. */
const BOOTED = Symbol.for('ds-chat.v1.loader');

async function fetchJson(url: URL): Promise<unknown> {
  const response = await fetch(url, { credentials: 'omit' });
  if (!response.ok) throw new Error(`[ds-chat] ${url.pathname}: HTTP ${response.status}`);
  return response.json();
}

async function boot(script: HTMLScriptElement): Promise<void> {
  // An invalid setting is its default, with a warning: one bad attribute never takes the site's chat offline.
  const { config, dropped } = readEmbedConfigLeniently(script.dataset);
  for (const { reason } of dropped) console.warn(`${reason}: ignored, the default is used.`);
  const base = cdnBase(script.src);

  const systemReady = fetchJson(pointerUrl(base, config.system)).then(async (pointer) => {
    const version = isRecord(pointer) ? pointer.version : undefined;
    if (typeof version !== 'string') throw new Error(`[ds-chat] ${config.system}/current.json has no version`);
    assertValidVersion(version);
    const url = tokensUrl(base, config.system, version, 'tokens.json');
    const tokens = await fetchJson(url);
    assertTokensShape(tokens, url.pathname);
    return { version, tokens };
  });
  const launcherReady = import(/* @vite-ignore */ new URL(__DS_LAUNCHER_CHUNK__, script.src).href) as Promise<typeof Launcher>;

  const [{ version, tokens }, { mountChatWidget }] = await Promise.all([systemReady, launcherReady]);
  mountChatWidget({
    ...config,
    version,
    tokens,
    base: base.href,
    getToken: (request) => window.dsChat?.getToken?.(request),
  });
}

const script = document.currentScript;
const registry = window as unknown as Record<symbol, boolean>;
if (script instanceof HTMLScriptElement && !registry[BOOTED]) {
  registry[BOOTED] = true;
  boot(script).catch((error: unknown) => console.error('[ds-chat] the chat widget could not start.', error));
}
