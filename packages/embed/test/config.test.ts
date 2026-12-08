import { describe, expect, it } from 'vitest';
import {
  assertTokensShape,
  cdnBase,
  CHAT_DEFAULTS,
  CHAT_LABEL_MAX_LENGTH,
  CHAT_NAME_MAX_LENGTH,
  CHAT_TEXT_MAX_LENGTH,
  GREET_HEADING_MAX_LENGTH,
  GREET_MAX_DELAY_SEC,
  GREET_PLACEHOLDER_MAX_LENGTH,
  GREET_TEXT_MAX_LENGTH,
  HINT_MAX_LENGTH,
  panelUrl, pointerUrl, readEmbedConfig, readPanelParams, sessionUrl, tokensUrl } from '../src/config';

const list = (...origins: string[]) => Object.assign([...origins], { contains: (o: string) => origins.includes(o), item: (i: number) => origins[i] ?? null }) as unknown as DOMStringList;

describe('loader config (data-* attributes)', () => {
  it('reads system, mode and dir, defaulting mode to system', () => {
    expect(readEmbedConfig({ system: 'acme' })).toEqual({ system: 'acme', mode: 'system', dir: undefined, chat: CHAT_DEFAULTS });
    expect(readEmbedConfig({ system: 'default', mode: 'dark', dir: 'rtl' })).toEqual({ system: 'default', mode: 'dark', dir: 'rtl', chat: CHAT_DEFAULTS });
  });

  it.each([
    [{}],
    [{ system: '../../etc' }],
    [{ system: 'Acme' }],
    [{ system: 'acme', mode: 'sepia' }],
    [{ system: 'acme', dir: 'auto' }],
    [{ system: 'acme', hint: 'Hi', hintTone: 'pink' }],
    [{ system: 'acme', hint: 'Hi', hintTrigger: 'click' }],
    [{ system: 'acme', hint: 'Hi', hintPlacement: 'left' }],
    [{ system: 'acme', hint: 'Hi', hintOutline: 'yes' }],
    [{ system: 'acme', hint: 'x'.repeat(HINT_MAX_LENGTH + 1) }],
  ])('rejects %j', (dataset) => {
    expect(() => readEmbedConfig(dataset as DOMStringMap)).toThrow();
  });

  it('reads the launcher hint from data-hint and data-hint-*, with the launcher defaults', () => {
    expect(readEmbedConfig({ system: 'acme' }).hint).toBeUndefined();
    expect(readEmbedConfig({ system: 'acme', hint: '   ' }).hint).toBeUndefined();
    expect(readEmbedConfig({ system: 'acme', hint: ' Chat with us ' }).hint).toEqual({
      text: 'Chat with us',
      trigger: 'hover',
      placement: 'start',
      arrow: true,
      tone: 'inverse',
      shape: 'rounded',
      size: 'sm',
      outline: false,
      elevation: 'medium',
    });
    const dataset = {
      system: 'acme',
      hint: 'Hi! Questions?',
      hintTrigger: 'always',
      hintPlacement: 'top',
      hintArrow: 'false',
      hintTone: 'surface',
      hintShape: 'bubble',
      hintSize: 'md',
      hintOutline: '',
      hintElevation: 'high',
    };
    expect(readEmbedConfig(dataset).hint).toEqual({
      text: 'Hi! Questions?',
      trigger: 'always',
      placement: 'top',
      arrow: false,
      tone: 'surface',
      shape: 'bubble',
      size: 'md',
      outline: true,
      elevation: 'high',
    });
  });

  it.each([
    [{ greet: 'Hi', greetMediaMotion: 'wave' }],
    [{ greet: 'Hi', greetMediaSize: 'xl' }],
    [{ greet: 'Hi', greetMediaAlign: 'left' }],
    [{ greet: 'Hi', greetTextAlign: 'justify' }],
    [{ greet: 'Hi', greetDismissPlacement: 'top' }],
    [{ greet: 'Hi', greetInput: 'yes' }],
    [{ greet: 'Hi', greetInputLayout: 'integrated' }],
    [{ greet: 'Hi', greetInputPlacement: 'above' }],
    [{ greet: 'Hi', greetDelay: '-1' }],
    [{ greet: 'Hi', greetDelay: 'soon' }],
    [{ greet: 'Hi', greetDelay: String(GREET_MAX_DELAY_SEC + 1) }],
    [{ greet: 'Hi', greetInputDelay: 'Infinity' }],
    [{ greet: 'Hi', greetIcon: 'Sparkles' }],
    [{ greet: 'Hi', greetIcon: '../x' }],
    [{ greet: 'Hi', greetImage: 'javascript:alert(1)' }],
    [{ greet: 'Hi', greetImage: 'http://example.com/a.png' }],
    [{ greet: 'Hi', greetImage: 'images/a.png' }],
    [{ greet: 'x'.repeat(GREET_TEXT_MAX_LENGTH + 1) }],
    [{ greetHeading: 'x'.repeat(GREET_HEADING_MAX_LENGTH + 1) }],
    [{ greet: 'Hi', greetPlaceholder: 'x'.repeat(GREET_PLACEHOLDER_MAX_LENGTH + 1) }],
  ])('rejects the greeting %j', (greeting) => {
    expect(() => readEmbedConfig({ system: 'acme', ...greeting } as DOMStringMap)).toThrow(/data-greet/);
  });

  it('reads the greeting from data-greet and data-greet-*, with the greet window defaults', () => {
    expect(readEmbedConfig({ system: 'acme' }).greeting).toBeUndefined();
    expect(readEmbedConfig({ system: 'acme', greet: '  ', greetHeading: '' }).greeting).toBeUndefined();
    const defaults = {
      heading: '',
      text: 'Need help?',
      delay: 2,
      icon: 'sparkles',
      mediaSize: 'md',
      mediaAlign: 'start',
      mediaMotion: 'none',
      textAlign: 'start',
      dismissPlacement: 'inside',
      input: false,
      inputLayout: 'joined',
      inputPlacement: 'inside',
      inputDelay: 0,
      placeholder: 'Write your message…',
    };
    expect(readEmbedConfig({ system: 'acme', greet: ' Need help? ' }).greeting).toEqual(defaults);
    expect(readEmbedConfig({ system: 'acme', greetHeading: 'Welcome' }).greeting).toEqual({ ...defaults, heading: 'Welcome', text: '' });
    const dataset = {
      system: 'acme',
      greet: 'Need help with your order?',
      greetHeading: 'Welcome 👋',
      greetDelay: '3.5',
      greetIcon: 'chat',
      greetImage: 'https://cdn.example.com/hi.gif',
      greetMediaSize: 'lg',
      greetMediaAlign: 'center',
      greetMediaMotion: 'wiggle',
      greetTextAlign: 'center',
      greetDismissPlacement: 'outside',
      greetInput: '',
      greetInputLayout: 'separated',
      greetInputPlacement: 'below',
      greetInputDelay: '1',
      greetPlaceholder: 'Ask us anything',
    };
    expect(readEmbedConfig(dataset).greeting).toEqual({
      heading: 'Welcome 👋',
      text: 'Need help with your order?',
      delay: 3.5,
      icon: 'chat',
      image: 'https://cdn.example.com/hi.gif',
      mediaSize: 'lg',
      mediaAlign: 'center',
      mediaMotion: 'wiggle',
      textAlign: 'center',
      dismissPlacement: 'outside',
      input: true,
      inputLayout: 'separated',
      inputPlacement: 'below',
      inputDelay: 1,
      placeholder: 'Ask us anything',
    });
    expect(readEmbedConfig({ system: 'acme', greet: 'Hi', greetDelay: '0', greetImage: 'http://localhost:5174/a.png' }).greeting).toMatchObject({
      delay: 0,
      image: 'http://localhost:5174/a.png',
    });
  });
});

describe('CDN layout', () => {
  const base = cdnBase('https://cdn.example/embed/v1/loader.js');

  it('resolves the base from the loader URL', () => {
    expect(base.href).toBe('https://cdn.example/');
    expect(cdnBase('https://cdn.example/sub/embed/v1/loader.js?x=1').href).toBe('https://cdn.example/sub/');
    expect(cdnBase('http://localhost:5175/embed/v1/loader.js').href).toBe('http://localhost:5175/');
    expect(() => cdnBase('http://cdn.example/embed/v1/loader.js')).toThrow(/https/);
  });

  it('builds pointer, token and panel URLs', () => {
    expect(pointerUrl(base, 'acme').href).toBe('https://cdn.example/ds/acme/current.json');
    expect(sessionUrl(base).href).toBe('https://cdn.example/api/embed/session');
    expect(tokensUrl(base, 'acme', '1.2.3', 'tokens.json').href).toBe('https://cdn.example/ds/acme/1.2.3/tokens.json');
    expect(() => tokensUrl(base, 'acme', '../x', 'tokens.css')).toThrow();
    const url = panelUrl(base, { system: 'acme', version: '1.2.3', mode: 'dark', dir: 'rtl', origin: 'https://shop.example', chat: CHAT_DEFAULTS });
    expect(url.origin + url.pathname).toBe('https://cdn.example/embed/v1/panel.html');
    expect(Object.fromEntries(url.searchParams)).toEqual({ system: 'acme', version: '1.2.3', mode: 'dark', dir: 'rtl', origin: 'https://shop.example' });
  });
});

describe('chat window config (data-brand, data-welcome-*, …)', () => {
  const chat = (dataset: DOMStringMap) => readEmbedConfig({ system: 'acme', ...dataset }).chat;

  it('defaults to the current panel: every feature on, the built-in copy, no presence, consent or footer', () => {
    expect(chat({})).toEqual(CHAT_DEFAULTS);
    expect(chat({ brand: '', placeholder: '  ', welcomeHeading: '' })).toEqual(CHAT_DEFAULTS);
  });

  it('reads every attribute', () => {
    const full: DOMStringMap = {
      brand: ' Acme ', agentName: 'Sarah', presence: 'online', expandable: 'false', transcript: 'false', endChat: '',
      endChatMessage: 'End it?', endChatConfirmLabel: 'Yes', endChatCancelLabel: 'No', welcome: 'false',
      welcomeHeading: 'Welcome', welcomeDescription: 'We reply fast.', welcomeStartHeading: 'Talk to us', welcomeStartLabel: 'Start',
      welcomeReplyTime: 'Replies in minutes', welcomeLayout: 'boxed', welcomeFill: 'gradient', welcomeAlign: 'center',
      welcomeIcon: 'sparkles', welcomeHeadingSize: 'lg', welcomeStartIcon: 'arrow-up', consent: 'By chatting you agree.',
      placeholder: 'Ask away', attachments: 'false', emoji: 'false', sendIcon: 'arrow-up', poweredBy: 'Acme',
      poweredByLink: 'https://acme.example/about',
    };
    expect(chat(full)).toEqual({
      brand: 'Acme', agentName: 'Sarah', presence: 'online', expandable: false, transcript: false, endChat: true,
      endChatMessage: 'End it?', endChatConfirmLabel: 'Yes', endChatCancelLabel: 'No', welcome: false,
      welcomeHeading: 'Welcome', welcomeDescription: 'We reply fast.', welcomeStartHeading: 'Talk to us', welcomeStartLabel: 'Start',
      welcomeReplyTime: 'Replies in minutes', welcomeLayout: 'boxed', welcomeFill: 'gradient', welcomeAlign: 'center',
      welcomeIcon: 'sparkles', welcomeHeadingSize: 'lg', welcomeStartIcon: 'arrow-up', consent: 'By chatting you agree.',
      placeholder: 'Ask away', attachments: false, emoji: false, sendIcon: 'arrow-up', poweredBy: 'Acme',
      poweredByLink: 'https://acme.example/about',
    });
  });

  it.each([
    [{ presence: 'idle' }, /data-presence/],
    [{ welcomeLayout: 'glassy' }, /data-welcome-layout/],
    [{ welcomeFill: 'image' }, /data-welcome-fill/],
    [{ welcomeAlign: 'end' }, /data-welcome-align/],
    [{ welcomeHeadingSize: 'xl' }, /data-welcome-heading-size/],
    [{ sendIcon: 'arrow' }, /data-send-icon/],
    [{ welcome: 'no' }, /data-welcome/],
    [{ attachments: '0' }, /data-attachments/],
    [{ welcomeIcon: '<svg>' }, /data-welcome-icon/],
    [{ welcomeStartIcon: 'Send Icon' }, /data-welcome-start-icon/],
    [{ brand: 'x'.repeat(CHAT_NAME_MAX_LENGTH + 1) }, /data-brand/],
    [{ agentName: 'x'.repeat(CHAT_NAME_MAX_LENGTH + 1) }, /data-agent-name/],
    [{ endChatConfirmLabel: 'x'.repeat(CHAT_LABEL_MAX_LENGTH + 1) }, /data-end-chat-confirm-label/],
    [{ consent: 'x'.repeat(CHAT_TEXT_MAX_LENGTH + 1) }, /data-consent/],
    [{ poweredByLink: 'javascript:alert(1)' }, /data-powered-by-link/],
    [{ poweredByLink: 'http://acme.example/' }, /https only/],
    [{ poweredByLink: '/about' }, /absolute URL/],
  ])('rejects %o', (dataset, error) => {
    expect(() => chat(dataset as DOMStringMap)).toThrow(error);
  });

  it('allows an http powered-by link on localhost', () => {
    expect(chat({ poweredByLink: 'http://localhost:5174/about' }).poweredByLink).toBe('http://localhost:5174/about');
  });

  it('puts only the changed settings in the panel URL, and the panel reads them back', () => {
    const base = new URL('https://cdn.example/');
    const settings = chat({ brand: 'Acme', welcome: 'false', presence: 'busy', poweredByLink: 'https://acme.example/' });
    const url = panelUrl(base, { system: 'acme', version: '1.2.3', mode: 'light', origin: 'https://shop.example', chat: settings });
    expect(Object.fromEntries(url.searchParams)).toEqual({
      system: 'acme', version: '1.2.3', mode: 'light', origin: 'https://shop.example',
      brand: 'Acme', welcome: 'false', presence: 'busy', poweredByLink: 'https://acme.example/',
    });
    expect(readPanelParams({ search: url.search, ancestorOrigins: list('https://shop.example') }).chat).toEqual(settings);
  });

  it('validates a hand-made panel URL like the attributes', () => {
    const search = '?system=acme&version=1.2.3&mode=light&origin=https%3A%2F%2Fshop.example';
    expect(() => readPanelParams({ search: `${search}&poweredByLink=javascript%3Aalert(1)` })).toThrow(/data-powered-by-link/);
    expect(() => readPanelParams({ search: `${search}&welcomeLayout=glassy` })).toThrow(/data-welcome-layout/);
    expect(() => readPanelParams({ search: `${search}&brand=${'x'.repeat(CHAT_NAME_MAX_LENGTH + 1)}` })).toThrow(/data-brand/);
  });
});

describe('panel params', () => {
  const search = '?system=acme&version=1.2.3&mode=light&origin=https%3A%2F%2Fshop.example';

  it('reads and validates the URL, checking the claimed origin against the real parent', () => {
    expect(readPanelParams({ search, ancestorOrigins: list('https://shop.example') })).toEqual({
      system: 'acme',
      version: '1.2.3',
      mode: 'light',
      dir: undefined,
      origin: 'https://shop.example',
      chat: CHAT_DEFAULTS,
    });
    expect(() => readPanelParams({ search, ancestorOrigins: list('https://evil.example') })).toThrow(/parent origin/);
  });

  it('falls back to the referrer when the browser has no ancestorOrigins (Firefox)', () => {
    expect(readPanelParams({ search, referrer: 'https://shop.example/checkout?x=1' }).origin).toBe('https://shop.example');
    expect(readPanelParams({ search, referrer: 'https://shop.example/' }).origin).toBe('https://shop.example');
    expect(() => readPanelParams({ search, referrer: 'https://evil.example/' })).toThrow(/parent origin/);
    expect(() => readPanelParams({ search, ancestorOrigins: list(), referrer: 'https://evil.example/' })).toThrow(/parent origin/);
    // No referrer at all (no-referrer policy): can't be checked here; frame-ancestors still applies.
    expect(readPanelParams({ search, referrer: '' }).origin).toBe('https://shop.example');
  });

  it('requires https origins, except on localhost', () => {
    const local = '?system=acme&version=1.2.3&mode=light&origin=http%3A%2F%2Flocalhost%3A5174';
    expect(readPanelParams({ search: local }).origin).toBe('http://localhost:5174');
    expect(() => readPanelParams({ search: search.replace('https', 'http') })).toThrow(/https/);
  });

  it.each([
    ['a bad system', search.replace('acme', 'ACME')],
    ['a bad version', search.replace('1.2.3', 'latest')],
    ['mode=system (the loader resolves it)', search.replace('light', 'system')],
    ['an origin with a path', search.replace('shop.example', 'shop.example%2Fpath')],
    ['a non-http origin', search.replace('https%3A%2F%2Fshop.example', 'javascript%3Aalert(1)')],
    ['a missing origin', '?system=acme&version=1.2.3&mode=light'],
  ])('rejects %s', (_case, query) => {
    expect(() => readPanelParams({ search: query })).toThrow();
  });
});

describe('tokens.json shape', () => {
  it('accepts string maps for both modes', () => {
    const map = { 'color.brand.background': '#0f6cbd' };
    expect(() => assertTokensShape({ light: map, dark: map }, 'tokens.json')).not.toThrow();
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a missing mode', { light: { a: 'b' } }],
    ['an empty mode', { light: { a: 'b' }, dark: {} }],
    ['a non-string value', { light: { a: 'b' }, dark: { a: 1 } }],
    ['an HTML error page', '<html>404</html>'],
  ])('rejects %s with a clear error', (_case, data) => {
    expect(() => assertTokensShape(data, '/ds/acme/1.0.0/tokens.json')).toThrow(/\/ds\/acme\/1\.0\.0\/tokens\.json is not a tokens\.json/);
  });
});
