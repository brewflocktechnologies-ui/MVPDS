// Molecules: ds-avatar, ds-chat-launcher, ds-chat-composer, ds-quick-replies.
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from '@vitest/browser/context';
import '../src/define';
import { initialsOf, type DsAvatar, type DsChatComposer, type DsChatLauncher, type DsQuickReplies } from '../src';
import { mount, part, rgb, settle, systemTokens } from './fixture';

const tokens = systemTokens('default', 'light');

describe('ds-avatar', () => {
  it('derives up to two initials from any script', () => {
    expect(initialsOf('Ada Lovelace')).toBe('AL');
    expect(initialsOf('  grace   brewster hopper ')).toBe('GB');
    expect(initialsOf('𝒜lan Turing')).toBe('𝒜T');
    expect(initialsOf('')).toBe('');
  });

  it('is an image named after the person, or hidden when decorative', async () => {
    const avatar = await mount<DsAvatar>('<ds-avatar name="Ada Lovelace"></ds-avatar>');
    await expect.element(page.getByRole('img', { name: 'Ada Lovelace' })).toBeVisible();
    expect(part(avatar, 'avatar').textContent!.trim()).toBe('AL');
    avatar.decorative = true;
    await settle(avatar);
    expect(part(avatar, 'avatar').getAttribute('aria-hidden')).toBe('true');
    expect(part(avatar, 'avatar').hasAttribute('role')).toBe(false);
  });

  it('falls back to initials when the image fails to load', async () => {
    const avatar = await mount<DsAvatar>('<ds-avatar name="Ada Lovelace" src="/does-not-exist.png"></ds-avatar>');
    await expect.poll(() => part(avatar, 'avatar').querySelector('img')).toBeNull();
    expect(part(avatar, 'avatar').textContent!.trim()).toBe('AL');
  });
});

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
