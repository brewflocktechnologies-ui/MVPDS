import { describe, expect, it, vi } from 'vitest';
import { commands, page, userEvent } from '@vitest/browser/context';
import '../src/define';
import type { DsChatComposer, DsChatLauncher, DsMessageList, DsQuickReplies } from '../src';
import { mount, part, rgb, settle, systemTokens } from './fixture';

const tokens = systemTokens('acme--fluent2', 'light');

describe('ds-chat-launcher', () => {
  it('is a named toggle button that reports aria-expanded and ds-open-change', async () => {
    const launcher = await mount<DsChatLauncher>('<ds-chat-launcher label="Chat with us"></ds-chat-launcher>');
    const onChange = vi.fn();
    launcher.addEventListener('ds-open-change', (e) => onChange((e as CustomEvent).detail));
    const button = page.getByRole('button', { name: 'Chat with us' });
    await expect.element(button).toHaveAttribute('aria-expanded', 'false');

    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await settle(launcher);
    expect(launcher.open).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith({ open: true });
    await expect.element(button).toHaveAttribute('aria-expanded', 'true');

    await userEvent.keyboard(' ');
    await settle(launcher);
    expect(onChange).toHaveBeenLastCalledWith({ open: false });
  });

  it('is a round, brand-filled button', async () => {
    const launcher = await mount<DsChatLauncher>('<ds-chat-launcher></ds-chat-launcher>');
    const control = page.getByRole('button', { name: 'Chat' }).element();
    expect(getComputedStyle(control).backgroundColor).toBe(rgb(tokens['color.brand.background']));
    expect(getComputedStyle(control).borderRadius).toBe(tokens['radius.circular']);
    expect(launcher.getBoundingClientRect().width).toBe(parseFloat(tokens['size.control-height']) * 1.5);
  });
});

describe('ds-chat-header', () => {
  it('shows the heading and status, and the close button fires ds-close', async () => {
    const header = await mount('<ds-chat-header heading="Acme support" status="Typically replies in minutes"></ds-chat-header>');
    await expect.element(page.getByRole('heading', { name: 'Acme support', level: 2 })).toBeVisible();
    await expect.element(page.getByText('Typically replies in minutes')).toBeVisible();
    const onClose = vi.fn();
    header.addEventListener('ds-close', onClose);
    await userEvent.click(page.getByRole('button', { name: 'Close chat' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('ds-message-list and ds-message-bubble', () => {
  it('is a polite, labelled, keyboard-scrollable log', async () => {
    await mount('<ds-message-list label="Conversation"></ds-message-list>');
    const log = page.getByRole('log', { name: 'Conversation' });
    await expect.element(log).toHaveAttribute('aria-live', 'polite');
    await expect.element(log).toHaveAttribute('tabindex', '0');
  });

  it('follows new messages while scrolled to the end', async () => {
    const list = await mount<DsMessageList>('<ds-message-list style="block-size: 6em"></ds-message-list>');
    for (let i = 0; i < 20; i++) {
      const bubble = document.createElement('ds-message-bubble');
      bubble.textContent = `Message ${i}`;
      list.append(bubble);
    }
    await settle(list);
    const log = part(list, 'log');
    expect(log.scrollHeight).toBeGreaterThan(log.clientHeight * 2);
    await expect.poll(() => log.scrollHeight - log.scrollTop - log.clientHeight).toBeLessThan(1);

    // Scrolling back up pauses following; new messages then don't move the reader.
    log.scrollTop = 0;
    await new Promise((resolve) => log.addEventListener('scroll', resolve, { once: true }));
    list.append(Object.assign(document.createElement('ds-message-bubble'), { textContent: 'Later' }));
    await settle(list);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    expect(log.scrollTop).toBe(0);
  });

  it('own messages use the brand fill at the inline end; others use the card surface and show the author', async () => {
    const list = await mount<HTMLDivElement>(`<div style="inline-size: 40em">
      <ds-message-bubble sender="other" author="Ada">Hello</ds-message-bubble>
      <ds-message-bubble sender="own" author="You">Hi!</ds-message-bubble>
    </div>`);
    const [other, own] = list.querySelectorAll('ds-message-bubble');
    const otherBubble = part(other, 'bubble');
    const ownBubble = part(own, 'bubble');
    expect(getComputedStyle(otherBubble).backgroundColor).toBe(rgb(tokens['color.surface.card']));
    expect(getComputedStyle(ownBubble).backgroundColor).toBe(rgb(tokens['color.brand.background']));
    expect(getComputedStyle(ownBubble).color).toBe(rgb(tokens['color.foreground.on-brand']));
    expect(ownBubble.getBoundingClientRect().right).toBeCloseTo(list.getBoundingClientRect().right, 0);
    expect(otherBubble.getBoundingClientRect().left).toBeCloseTo(list.getBoundingClientRect().left, 0);
    await expect.element(page.getByText('Ada')).toBeVisible();
    // The own author is for screen readers only.
    expect(own.shadowRoot!.querySelector('.visually-hidden')!.textContent).toBe('You');
  });
});

describe('ds-chat-composer', () => {
  async function setup() {
    const composer = await mount<DsChatComposer>('<ds-chat-composer></ds-chat-composer>');
    const sent = vi.fn();
    composer.addEventListener('ds-send', (e) => sent((e as CustomEvent).detail));
    return { composer, sent, field: page.getByRole('textbox', { name: 'Message' }), send: page.getByRole('button', { name: 'Send' }) };
  }

  it('Enter sends the trimmed text and clears the field; focus stays in the field', async () => {
    const { composer, sent, field } = await setup();
    await userEvent.type(field, '  Hello there  {Enter}');
    await settle(composer);
    expect(sent).toHaveBeenCalledWith({ text: 'Hello there' });
    await expect.element(field).toHaveValue('');
    expect(document.activeElement).toBe(composer);
  });

  it('Shift+Enter inserts a newline instead of sending', async () => {
    const { sent, field } = await setup();
    await userEvent.type(field, 'line 1{Shift>}{Enter}{/Shift}line 2');
    expect(sent).not.toHaveBeenCalled();
    await expect.element(field).toHaveValue('line 1\nline 2');
  });

  it('never sends whitespace; the send button is disabled until there is text', async () => {
    const { composer, sent, field, send } = await setup();
    await expect.element(send).toBeDisabled();
    await userEvent.type(field, '   {Enter}');
    expect(sent).not.toHaveBeenCalled();
    await userEvent.type(field, 'ok');
    await settle(composer);
    await expect.element(send).toBeEnabled();
    await userEvent.click(send);
    expect(sent).toHaveBeenCalledWith({ text: 'ok' });
  });

  it('disabled disables both the field and the button', async () => {
    const { composer, field, send } = await setup();
    composer.disabled = true;
    await settle(composer);
    await expect.element(field).toBeDisabled();
    await expect.element(send).toBeDisabled();
  });
});

describe('ds-typing-indicator', () => {
  it('announces a status and animates only without reduced motion', async () => {
    const indicator = await mount('<ds-typing-indicator label="Ada is typing"></ds-typing-indicator>');
    await expect.element(page.getByRole('status')).toHaveTextContent('Ada is typing');
    const dot = indicator.shadowRoot!.querySelector('.dot')!;
    expect(getComputedStyle(dot).animationName).toBe('none');
    await commands.emulateMedia({ reducedMotion: 'no-preference' });
    expect(getComputedStyle(dot).animationName).toBe('pulse');
    await commands.emulateMedia({ reducedMotion: 'reduce' });
  });
});

describe('ds-quick-replies', () => {
  it('is a labelled group of buttons; choosing one fires ds-quick-reply', async () => {
    const replies = await mount<DsQuickReplies>(`<ds-quick-replies replies='["Track my order","Talk to a person"]'></ds-quick-replies>`);
    await expect.element(page.getByRole('group', { name: 'Suggested replies' })).toBeVisible();
    const chosen = vi.fn();
    replies.addEventListener('ds-quick-reply', (e) => chosen((e as CustomEvent).detail));
    await userEvent.click(page.getByRole('button', { name: 'Talk to a person' }));
    expect(chosen).toHaveBeenCalledWith({ value: 'Talk to a person' });
  });
});
