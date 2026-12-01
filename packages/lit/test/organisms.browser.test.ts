// Organisms: ds-chat-header, ds-message-list (with ds-message-bubble).
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from '@vitest/browser/context';
import '../src/define';
import type { DsMessageList } from '../src';
import { mount, part, rgb, settle, systemTokens } from './fixture';

const tokens = systemTokens('default', 'light');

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

  it('own messages use the own-message tokens at the inline end; others use the other-message tokens and show the author', async () => {
    const list = await mount<HTMLDivElement>(`<div style="inline-size: 40em">
      <ds-message-bubble sender="other" author="Ada">Hello</ds-message-bubble>
      <ds-message-bubble sender="own" author="You">Hi!</ds-message-bubble>
    </div>`);
    const [other, own] = list.querySelectorAll('ds-message-bubble');
    const otherBubble = part(other, 'bubble');
    const ownBubble = part(own, 'bubble');
    expect(getComputedStyle(otherBubble).backgroundColor).toBe(rgb(tokens['color.message.other.background']));
    expect(getComputedStyle(otherBubble).color).toBe(rgb(tokens['color.message.other.foreground']));
    expect(getComputedStyle(ownBubble).backgroundColor).toBe(rgb(tokens['color.message.own.background']));
    expect(getComputedStyle(ownBubble).color).toBe(rgb(tokens['color.message.own.foreground']));
    expect(ownBubble.getBoundingClientRect().right).toBeCloseTo(list.getBoundingClientRect().right, 0);
    expect(otherBubble.getBoundingClientRect().left).toBeCloseTo(list.getBoundingClientRect().left, 0);
    await expect.element(page.getByText('Ada')).toBeVisible();
    // The own author is for screen readers only.
    expect(own.shadowRoot!.querySelector('.visually-hidden')!.textContent).toBe('You');
  });
});
