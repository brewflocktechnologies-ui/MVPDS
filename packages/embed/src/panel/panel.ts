/**
 * Conversation panel (`embed/v1/panel.html?system=&version=&mode=&dir=&origin=`),
 * framed by the loader on the host page.
 *
 * It renders the same `@ds/lit` components as the launcher, from the same
 * design-system version: `tokens.css` is linked and selected on <html> with
 * `data-ds-system` / `data-ds-mode`, so its tokens equal the launcher's.
 * It talks only to its parent window, on the origin named in its URL (checked
 * against `location.ancestorOrigins`, or the referrer in Firefox), over the
 * typed protocol. Served with a strict CSP: no inline scripts or styles. The
 * design system's web fonts are added to its document (`../fonts`).
 *
 * The conversation is local until the chat backend lands; the composer is
 * enabled only while the session is authenticated (`./session`). Signed out,
 * the panel says "Sign-in required".
 */
import '@ds/lit/define';
import type { DsChatComposer } from '@ds/lit';
import { applySelection } from '@ds/engine';
import { html, nothing, render } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { cdnBase, readPanelParams, sessionUrl, tokensUrl, type PanelParams } from '../config';
import { loadSystemFonts } from '../fonts';
import { envelope, listen, parseLoaderMessage, type LoaderMessage, type PanelMessage } from '../protocol';
import { PanelSession, type AuthState } from './session';
import './panel.css';

interface ChatMessage {
  id: number;
  sender: 'own' | 'other';
  author: string;
  text: string;
}

// Placeholder conversation content until the chat backend lands.
const AGENT = 'Support';
const state = {
  messages: [{ id: 0, sender: 'other', author: AGENT, text: 'Hi! How can we help you today?' }] as ChatMessage[],
  replies: ['Track my order', 'Talk to a person'],
};

const STATUS_TEXT: Record<AuthState['status'], string> = {
  connecting: 'Connecting…',
  authenticated: '',
  unauthenticated: 'Sign-in required',
};

function post(params: PanelParams, message: PanelMessage): void {
  window.parent.postMessage(envelope(message), params.origin);
}

/** Links the version's tokens.css (resolves once loaded) and adds its web fonts (in the background). */
function loadTokens(params: PanelParams): Promise<void> {
  const base = cdnBase(location.href);
  void loadSystemFonts(document, base, params.system, params.version);
  const root = document.documentElement;
  applySelection(root, params.system, params.mode);
  if (params.dir) root.dir = params.dir;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = tokensUrl(base, params.system, params.version, 'tokens.css').href;
  const loaded = new Promise<void>((resolve, reject) => {
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`[ds-chat] could not load ${link.href}`));
  });
  document.head.append(link);
  return loaded;
}

function start(params: PanelParams): void {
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

  const session = new PanelSession({
    endpoint: sessionUrl(cdnBase(location.href)),
    origin: params.origin,
    system: params.system,
    requestToken: (refresh) => post(params, { type: refresh ? 'auth-refresh' : 'token-request' }),
    onChange: (auth) => {
      update();
      if (auth.status === 'authenticated' && composerFocusPending && document.hasFocus()) void moveFocusIn();
    },
  });
  const signedIn = () => session.state.status === 'authenticated';

  let nextId = 1;
  const send = (text: string) => {
    if (!signedIn()) return;
    state.messages = [...state.messages, { id: nextId++, sender: 'own', author: 'You', text }];
    state.replies = [];
    update();
  };

  const update = () => {
    const status = STATUS_TEXT[session.state.status];
    render(
      html`<main class="panel" data-auth=${session.state.status}>
        <ds-chat-header heading="Chat" @ds-close=${() => post(params, { type: 'close' })}></ds-chat-header>
        <ds-message-list class="messages" label="Conversation">
          ${repeat(
            state.messages,
            (m) => m.id,
            (m) => html`<ds-message-bubble sender=${m.sender} author=${m.author}>${m.text}</ds-message-bubble>`,
          )}
        </ds-message-list>
        ${status ? html`<p class="status" role="status">${status}</p>` : nothing}
        ${state.replies.length && signedIn()
          ? html`<ds-quick-replies class="replies" .replies=${state.replies} @ds-quick-reply=${(e: CustomEvent<{ value: string }>) => send(e.detail.value)}></ds-quick-replies>`
          : nothing}
        <ds-chat-composer
          ?disabled=${!signedIn()}
          placeholder=${status}
          @ds-send=${(e: CustomEvent<{ text: string }>) => send(e.detail.text)}
        ></ds-chat-composer>
      </main>`,
      document.body,
    );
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
        void session.accept(message.token);
        break;
      case 'auth-unavailable':
        session.unavailable();
        break;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing) post(params, { type: 'close' });
  });

  update();
  post(params, { type: 'ready' });
  post(params, { type: 'resize', size: 'regular' });
  session.start();
}

async function main(): Promise<void> {
  if (window.parent === window) throw new Error('[ds-chat] the panel only runs inside the chat widget');
  const params = readPanelParams({ search: location.search, ancestorOrigins: location.ancestorOrigins, referrer: document.referrer });
  await loadTokens(params);
  start(params);
}

main().catch((error: unknown) => console.error(error));
