/**
 * Chat embed loader (`embed/v1/loader.js`): a small classic script.
 *
 *   <script src="https://cdn.example/embed/v1/loader.js"
 *           data-system="acme--fluent2" data-mode="system" data-dir="ltr" async></script>
 *
 * Reads its `data-*` config, finds the CDN base from its own `src`, and in
 * parallel (1) resolves the published design-system version
 * (`ds/<system>/current.json`) and fetches its `tokens.json`, and (2) loads the
 * launcher chunk, after the scoped-registry polyfill when the browser needs it.
 * Then it mounts `<ds-chat-widget-v1>`. The panel loads only when opened.
 *
 * Auth (stub until Phase 3): the host page may define
 *   window.dsChat = { getToken: () => token | Promise<token> }
 * which is called whenever the panel asks for a session token.
 */
import { needsScopedRegistryPolyfill } from '@ds/lit/scoped-registry';
import { assertValidVersion, type CanonicalTokenMap, type ColorMode } from '@ds/tokens';
import { cdnBase, pointerUrl, readEmbedConfig, tokensUrl } from './config';
import type * as Launcher from './launcher';

/** Hashed chunk paths relative to the loader, injected at build time from the Vite manifest. */
declare const __DS_LAUNCHER_CHUNK__: string;
declare const __DS_POLYFILL_CHUNK__: string;

declare global {
  interface Window {
    dsChat?: { getToken?: () => string | undefined | Promise<string | undefined> };
  }
}

async function fetchJson<T>(url: URL): Promise<T> {
  const response = await fetch(url, { credentials: 'omit' });
  if (!response.ok) throw new Error(`[ds-chat] ${url.pathname}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

async function boot(script: HTMLScriptElement): Promise<void> {
  const config = readEmbedConfig(script.dataset);
  const base = cdnBase(script.src);
  const chunk = (path: string) => new URL(path, script.src).href;

  const systemReady = fetchJson<{ version: string }>(pointerUrl(base, config.system)).then(async ({ version }) => {
    assertValidVersion(version);
    const tokens = await fetchJson<Record<ColorMode, CanonicalTokenMap>>(tokensUrl(base, config.system, version, 'tokens.json'));
    return { version, tokens };
  });
  const launcherReady = (needsScopedRegistryPolyfill() ? import(/* @vite-ignore */ chunk(__DS_POLYFILL_CHUNK__)) : Promise.resolve()).then(
    () => import(/* @vite-ignore */ chunk(__DS_LAUNCHER_CHUNK__)) as Promise<typeof Launcher>,
  );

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
if (script instanceof HTMLScriptElement) {
  boot(script).catch((error: unknown) => console.error('[ds-chat] the chat widget could not start.', error));
}
