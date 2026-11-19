/**
 * Conversation panel (`embed/v1/panel.html?system=&version=&mode=&dir=&origin=`),
 * framed by the loader on the host page.
 *
 * It renders the same `@ds/lit` components as the launcher, from the same
 * design-system version: `tokens.css` is linked and selected on <html> with
 * `data-ds-system` / `data-ds-mode`, so its tokens equal the launcher's.
 * It talks only to its parent window, on the origin named in its URL (checked
 * against `location.ancestorOrigins`, or the referrer in Firefox), over the
 * typed protocol. Served with a strict CSP: no inline scripts or styles.
 *
 * The conversation is local until the chat backend lands (Phase 3); the
 * composer is enabled once the loader hands over a session token (stub auth).
 */
import '@ds/lit/define';
import type { DsChatComposer } from '@ds/lit';
import { applySelection } from '@ds/engine';
import { html, nothing, render } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { cdnBase, readPanelParams, tokensUrl, type PanelParams } from '../config';
import { envelope, listen, parseLoaderMessage, type LoaderMessage, type PanelMessage } from '../protocol';
import { acceptSessionToken } from './session';
import './panel.css';

interface ChatMessage {
  id: number;
  sender: 'own' | 'other';
  author: string;
  text: string;
}

// Placeholder conversation content until the chat backend (Phase 3).
const AGENT = 'Support';
const state = {
  messages: [{ id: 0, sender: 'other', author: AGENT, text: 'Hi! How can we help you today?' }] as ChatMessage[],
  replies: ['Track my order', 'Talk to a person'],
  token: undefined as string | undefined,
};

function post(params: PanelParams, message: PanelMessage): void {
  window.parent.postMessage(envelope(message), params.origin);
}

function loadTokens(params: PanelParams): Promise<void> {
  const root = document.documentElement;
  applySelection(root, params.system, params.mode);
  if (params.dir) root.dir = params.dir;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = tokensUrl(cdnBase(location.href), params.system, params.version, 'tokens.css').href;
  const loaded = new Promise<void>((resolve, reject) => {
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`[ds-chat] could not load ${link.href}`));
  });
  document.head.append(link);
  return loaded;
}

function start(params: PanelParams): void {
  let nextId = 1;
  const send = (text: string) => {
    if (!state.token) return;
    state.messages = [...state.messages, { id: nextId++, sender: 'own', author: 'You', text }];
    state.replies = [];
    update();
  };

  const update = () =>
    render(
      html`<main class="panel">
        <ds-chat-header heading="Chat" @ds-close=${() => post(params, { type: 'close' })}></ds-chat-header>
        <ds-message-list class="messages" label="Conversation">
          ${repeat(
            state.messages,
            (m) => m.id,
            (m) => html`<ds-message-bubble sender=${m.sender} author=${m.author}>${m.text}</ds-message-bubble>`,
          )}
        </ds-message-list>
        ${state.replies.length && state.token
          ? html`<ds-quick-replies class="replies" .replies=${state.replies} @ds-quick-reply=${(e: CustomEvent<{ value: string }>) => send(e.detail.value)}></ds-quick-replies>`
          : nothing}
        <ds-chat-composer
          ?disabled=${!state.token}
          placeholder=${state.token ? '' : 'Connecting…'}
          @ds-send=${(e: CustomEvent<{ text: string }>) => send(e.detail.text)}
        ></ds-chat-composer>
      </main>`,
      document.body,
    );

  // Opening moves focus into the panel: to the composer, or (until the session
  // token arrives and enables it) to the conversation, then on to the composer.
  // WebKit ignores programmatic focus inside a cross-origin frame without user
  // activation in it: there the frame itself is focused (the loader focuses
  // it) and Tab continues into the panel.
  let composerFocusPending = false;
  const moveFocusIn = async () => {
    const composer = document.querySelector<DsChatComposer>('ds-chat-composer')!;
    await composer.updateComplete;
    composerFocusPending = composer.disabled;
    (composerFocusPending ? document.querySelector<HTMLElement>('ds-message-list')! : composer).focus();
  };

  listen({ origin: params.origin, source: () => window.parent }, parseLoaderMessage, (message: LoaderMessage) => {
    switch (message.type) {
      case 'open':
        void moveFocusIn();
        break;
      case 'mode':
        applySelection(document.documentElement, params.system, message.mode);
        break;
      case 'auth':
        if (!acceptSessionToken(message.token, params.origin)) break;
        state.token = message.token;
        update();
        if (composerFocusPending && document.hasFocus()) void moveFocusIn();
        break;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing) post(params, { type: 'close' });
  });

  update();
  post(params, { type: 'ready' });
  post(params, { type: 'resize', size: 'regular' });
  post(params, { type: 'token-request' });
}

async function main(): Promise<void> {
  if (window.parent === window) throw new Error('[ds-chat] the panel only runs inside the chat widget');
  const params = readPanelParams({ search: location.search, ancestorOrigins: location.ancestorOrigins, referrer: document.referrer });
  await loadTokens(params);
  start(params);
}

main().catch((error: unknown) => console.error(error));
