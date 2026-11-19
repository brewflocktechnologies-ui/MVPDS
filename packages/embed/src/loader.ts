/**
 * Chat embed loader (`embed/v1/loader.js`): a small classic script.
 *
 *   <script src="https://cdn.example/embed/v1/loader.js"
 *           data-system="acme--fluent2" data-mode="system" data-dir="ltr" async></script>
 *
 * Reads its `data-*` config, finds the CDN base from its own `src`, and in
 * parallel (1) resolves the published design-system version
 * (`ds/<system>/current.json`) and fetches its `tokens.json`, and (2) imports
 * the launcher chunk. Then it mounts one `<ds-chat-widget-v1>`. The panel
 * loads only when opened. Nothing on the host page is patched (no polyfills).
 *
 * Auth (stub until Phase 3): the host page may define
 *   window.dsChat = { getToken: () => token | Promise<token> }
 * which is called whenever the panel asks for a session token.
 */
import { assertValidVersion } from '@ds/tokens';
import { assertTokensShape, cdnBase, isRecord, pointerUrl, readEmbedConfig, tokensUrl } from './config';
import type * as Launcher from './launcher';

/** Hashed launcher chunk path relative to the loader, injected at build time from the Vite manifest. */
declare const __DS_LAUNCHER_CHUNK__: string;

declare global {
  interface Window {
    dsChat?: { getToken?: () => string | undefined | Promise<string | undefined> };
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
  const config = readEmbedConfig(script.dataset);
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
    getToken: () => window.dsChat?.getToken?.(),
  });
}

const script = document.currentScript;
const registry = window as unknown as Record<symbol, boolean>;
if (script instanceof HTMLScriptElement && !registry[BOOTED]) {
  registry[BOOTED] = true;
  boot(script).catch((error: unknown) => console.error('[ds-chat] the chat widget could not start.', error));
}
