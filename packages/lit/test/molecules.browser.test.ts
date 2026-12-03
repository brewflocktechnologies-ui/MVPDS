// Molecules: ds-avatar, ds-chat-launcher, ds-chat-composer, ds-quick-replies, ds-message-bubble, ds-menu, ds-emoji-picker,
// ds-confirm-dialog, ds-chat-footer, ds-consent-banner, ds-greet-input, ds-welcome-hero.
import { describe, expect, it, vi } from 'vitest';
import { commands, page, userEvent } from '@vitest/browser/context';
import '../src/define';
import {
  initialsOf,
  type DsAvatar,
  type DsChatComposer,
  type DsChatLauncher,
  type DsConfirmDialog,
  type DsEmojiPicker,
  type DsGreetInput,
  type DsMenu,
  type DsMessageBubble,
  type DsQuickReplies,
  type DsWelcomeHero,
} from '../src';
import { deepActiveElement, expectTokenDriven, mount, part, rgb, settle, systemTokens } from './fixture';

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

describe('ds-avatar (presence and size)', () => {
  it('shows a presence dot and reads its label after the name', async () => {
    const avatar = await mount<DsAvatar>('<ds-avatar name="Ada Lovelace" presence="online" presence-label="Online"></ds-avatar>');
    await expect.element(page.getByRole('img', { name: 'Ada Lovelace, Online' })).toBeVisible();
    expect(part(avatar, 'presence').getAttribute('status')).toBe('online');
    const plain = await mount<DsAvatar>('<ds-avatar name="Ada"></ds-avatar>');
    expect(plain.shadowRoot!.querySelector('[part="presence"]')).toBeNull();
  });

  it('sizes come from tokens', async () => {
    const sizes = [];
    for (const size of ['small', 'medium', 'large']) {
      const avatar = await mount<DsAvatar>(`<ds-avatar name="Ada" size="${size}"></ds-avatar>`);
      sizes.push(part(avatar, 'avatar').getBoundingClientRect().width);
    }
    expect(sizes[0]).toBe(parseFloat(tokens['spacing.xxl']));
    expect(sizes[1]).toBe(parseFloat(tokens['size.control-height']));
    expect(sizes[2]).toBe(parseFloat(tokens['size.control-height']) * 1.5);
  });
});

describe('ds-chat-launcher (unread and hint)', () => {
  it('shows an unread badge while closed, with a spoken label, and hides it when open', async () => {
    const launcher = await mount<DsChatLauncher>('<ds-chat-launcher unread="4" unread-label="{count} new messages"></ds-chat-launcher>');
    expect(part(launcher, 'badge').getAttribute('count')).toBe('4');
    await expect.element(page.getByText('4 new messages')).toBeInTheDocument();
    await page.getByRole('button', { name: 'Chat' }).click();
    await settle(launcher.parentElement!);
    expect(launcher.shadowRoot!.querySelector('[part="badge"]')).toBeNull();
  });

  it('keeps focus on the button when toggled with a hint, and paints a brand gradient (tenant check)', async () => {
    const launcher = await mount<DsChatLauncher>('<ds-chat-launcher hint="Chat with us"></ds-chat-launcher>');
    const button = page.getByRole('button', { name: 'Chat' });
    await button.click();
    await settle(launcher.parentElement!);
    const expanded = page.getByRole('button', { name: 'Chat', expanded: true }).element();
    await expect.poll(deepActiveElement).toBe(expanded);
    for (const system of ['default', 'alt']) {
      const host = await mount<DsChatLauncher>('<ds-chat-launcher></ds-chat-launcher>', { system });
      const control = host.shadowRoot!.querySelector('.launcher')!.shadowRoot!.querySelector('[part="control"]')!;
      const t = systemTokens(system, 'light');
      const image = getComputedStyle(control).backgroundImage;
      expect(image).toContain(rgb(t['color.brand.background']));
      expect(image).toContain(rgb(t['color.brand.background-gradient-end']));
    }
  });
});

describe('ds-chat-launcher (attention and hint placement)', () => {
  it('plays its attention motion only while closed and without reduced motion, and places the hint', async () => {
    const launcher = await mount<DsChatLauncher>('<ds-chat-launcher attention="bounce" hint="Chat with us" hint-placement="top"></ds-chat-launcher>');
    const motion = launcher.shadowRoot!.querySelector<HTMLElement>('[data-attention]')!;
    expect(getComputedStyle(motion).animationName).toBe('none');
    await commands.emulateMedia({ reducedMotion: 'no-preference' });
    expect(getComputedStyle(motion).animationName).toBe('ds-attention-bounce');
    expect(Number.parseFloat(getComputedStyle(motion).animationIterationCount)).toBeLessThanOrEqual(3);
    expect(launcher.shadowRoot!.querySelector('[placement]')!.getAttribute('placement')).toBe('top');
    launcher.open = true;
    await settle(launcher.parentElement!);
    expect(getComputedStyle(motion).animationName).toBe('none');
    await commands.emulateMedia({ reducedMotion: 'reduce' });
  });
});

describe('ds-chat-composer (tools, draft, busy)', () => {
  it('attach and emoji buttons fire their events; emoji-open sets aria-expanded', async () => {
    const composer = await mount<DsChatComposer>('<ds-chat-composer attachments emoji emoji-open></ds-chat-composer>');
    const onAttach = vi.fn();
    const onEmoji = vi.fn();
    composer.addEventListener('ds-attach', onAttach);
    composer.addEventListener('ds-emoji-toggle', onEmoji);
    await page.getByRole('button', { name: 'Attach a file' }).click();
    await page.getByRole('button', { name: 'Add an emoji', expanded: true }).click();
    expect(onAttach).toHaveBeenCalledOnce();
    expect(onEmoji).toHaveBeenCalledOnce();
  });

  it('send-icon switches the send glyph to an upward arrow', async () => {
    const composer = await mount<DsChatComposer>('<ds-chat-composer></ds-chat-composer>');
    const glyph = () => composer.shadowRoot!.querySelector('.send path')!.getAttribute('d');
    const plane = glyph();
    composer.sendIcon = 'arrow-up';
    await settle(composer.parentElement!);
    expect(glyph()).not.toBe(plane);
    await expect.element(page.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });

  it('reports the draft, inserts text, and holds sending while busy', async () => {
    const composer = await mount<DsChatComposer>('<ds-chat-composer busy></ds-chat-composer>');
    const drafts: string[] = [];
    const onSend = vi.fn();
    composer.addEventListener('ds-draft-change', (e) => drafts.push((e as CustomEvent).detail.text));
    composer.addEventListener('ds-send', (e) => onSend((e as CustomEvent).detail));
    await page.getByRole('textbox', { name: 'Message' }).fill('Hi');
    composer.insertText(' 👋');
    await settle(composer.parentElement!);
    expect(composer.value).toBe('Hi 👋');
    expect(drafts.at(-1)).toBe('Hi 👋');
    await userEvent.keyboard('{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    await expect.element(page.getByRole('button', { name: 'Send' })).toBeDisabled();
    composer.busy = false;
    await settle(composer.parentElement!);
    await page.getByRole('button', { name: 'Send' }).click();
    expect(onSend).toHaveBeenCalledWith({ text: 'Hi 👋' });
  });
});

describe('ds-message-bubble (system, delivery, slots)', () => {
  it('system messages are a centred note; own messages read their delivery state', async () => {
    const system = await mount<DsMessageBubble>('<ds-message-bubble sender="system">Ada joined the chat</ds-message-bubble>');
    expect(getComputedStyle(part(system, 'bubble')).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    const own = await mount<DsMessageBubble>('<ds-message-bubble sender="own" time="09:42" delivery="read">Hi</ds-message-bubble>');
    expect(own.shadowRoot!.querySelector('.visually-hidden:last-child')!.textContent).toBe('Read');
    expect(own.shadowRoot!.querySelector('.tick')!.getAttribute('name')).toBe('double-check');
    own.delivery = 'sent';
    own.deliveryLabel = 'Envoyé';
    await settle(own.parentElement!);
    expect(own.shadowRoot!.querySelector('.tick')!.getAttribute('name')).toBe('check');
    await expect.element(page.getByText('Envoyé')).toBeInTheDocument();
  });

  it('shows an attachment and an avatar for others, and follows the message tokens (tenant check)', async () => {
    const other = await mount<DsMessageBubble>(`<ds-message-bubble sender="other">
      <ds-avatar slot="avatar" name="Ada"></ds-avatar><img slot="attachment" alt="Receipt" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">See attached
    </ds-message-bubble>`);
    expect((other.shadowRoot!.querySelector('.avatar') as HTMLElement).hidden).toBe(false);
    expect((other.shadowRoot!.querySelector('.attachment') as HTMLElement).hidden).toBe(false);
    await expectTokenDriven('<ds-message-bubble sender="own">Hi</ds-message-bubble>', 'bubble', 'background-color', 'color.message.own.background');
    await expectTokenDriven('<ds-message-bubble sender="other">Hi</ds-message-bubble>', 'bubble', 'background-color', 'color.message.other.background');
  });
});

describe('ds-menu', () => {
  const markup = `<ds-menu label="Chat options" open>
    <ds-menu-item value="transcript">Download transcript</ds-menu-item>
    <ds-menu-item value="sounds">Sounds</ds-menu-item>
    <ds-menu-item value="end" disabled>End chat</ds-menu-item>
    <ds-menu-item value="help">Help</ds-menu-item>
  </ds-menu>`;

  it('is a named menu that focuses its first item and moves with arrows, Home and End, skipping disabled items', async () => {
    const menu = await mount<DsMenu>(markup);
    await expect.element(page.getByRole('menu', { name: 'Chat options' })).toBeVisible();
    await expect.element(page.getByRole('menuitem', { name: 'Download transcript' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(page.getByRole('menuitem', { name: 'Sounds' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(page.getByRole('menuitem', { name: 'Help' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(page.getByRole('menuitem', { name: 'Download transcript' })).toHaveFocus();
    await userEvent.keyboard('{End}');
    await expect.element(page.getByRole('menuitem', { name: 'Help' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    await expect.element(page.getByRole('menuitem', { name: 'Download transcript' })).toHaveFocus();
    expect(menu.items.map((i) => i.tabIndex)).toEqual([0, -1, -1]);
  });

  it('asks to close on select, Escape and an outside press, with the reason', async () => {
    const menu = await mount<DsMenu>(markup);
    const reasons: string[] = [];
    const values: string[] = [];
    menu.addEventListener('ds-close', (e) => reasons.push((e as CustomEvent).detail.reason));
    menu.addEventListener('ds-select', (e) => values.push((e as CustomEvent).detail.value));
    await page.getByRole('menuitem', { name: 'Sounds' }).click();
    await userEvent.keyboard('{Escape}');
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    expect(values).toEqual(['sounds']);
    expect(reasons).toEqual(['select', 'escape', 'outside']);
    menu.open = false;
    await settle(menu.parentElement!);
    expect(getComputedStyle(menu).display).toBe('none');
  });

  it('its toggle button opens and closes it: the closing click does not reopen it', async () => {
    const menu = await mount<DsMenu>(markup.replace(' open', ''));
    const toggle = document.createElement('button');
    toggle.textContent = 'Options';
    toggle.addEventListener('click', () => (menu.open = !menu.open));
    menu.addEventListener('ds-close', () => (menu.open = false));
    const outside = document.createElement('p');
    outside.textContent = 'Outside';
    menu.before(toggle);
    menu.after(outside);
    const button = page.getByRole('button', { name: 'Options' });
    await button.click();
    await expect.poll(() => menu.open).toBe(true);
    await settle(menu.parentElement!);
    await button.click();
    await settle(menu.parentElement!);
    expect(menu.open).toBe(false);
    await button.click();
    await expect.poll(() => menu.open).toBe(true);
    await settle(menu.parentElement!);
    await page.getByText('Outside').click();
    await expect.poll(() => menu.open).toBe(false);
    toggle.remove();
    outside.remove();
  });

  it('draws its surface with tokens (tenant check)', async () => {
    await expectTokenDriven(markup, 'menu', 'background-color', 'color.surface.raised');
  });
});

describe('ds-emoji-picker', () => {
  it('is a named group of emoji buttons; choosing one fires ds-emoji, Escape fires ds-close', async () => {
    const picker = await mount<DsEmojiPicker>('<ds-emoji-picker open></ds-emoji-picker>');
    picker.emojis = ['👍', '🎉', '🙏'];
    await settle(picker.parentElement!);
    const onEmoji = vi.fn();
    const onClose = vi.fn();
    picker.addEventListener('ds-emoji', (e) => onEmoji((e as CustomEvent).detail));
    picker.addEventListener('ds-close', onClose);
    await expect.element(page.getByRole('group', { name: 'Emoji' })).toBeVisible();
    await page.getByRole('button', { name: '🎉' }).click();
    expect(onEmoji).toHaveBeenCalledWith({ emoji: '🎉' });
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('arrow keys follow the text direction', async () => {
    for (const [dir, key] of [['ltr', '{ArrowRight}'], ['rtl', '{ArrowLeft}']] as const) {
      const picker = await mount<DsEmojiPicker>('<ds-emoji-picker open></ds-emoji-picker>', { dir });
      picker.emojis = ['👍', '🎉', '🙏'];
      await settle(picker.parentElement!);
      picker.focusFirst();
      await expect.poll(() => deepActiveElement()?.textContent?.trim()).toBe('👍');
      await userEvent.keyboard(key);
      await expect.poll(() => deepActiveElement()?.textContent?.trim()).toBe('🎉');
      picker.remove();
    }
  });
});

describe('ds-confirm-dialog', () => {
  it('opens as a modal dialog with focus on cancel; Escape cancels and closes', async () => {
    const dialog = await mount<DsConfirmDialog>('<ds-confirm-dialog message="End this chat?" confirm-label="End chat"></ds-confirm-dialog>');
    const onCancel = vi.fn();
    dialog.addEventListener('ds-cancel', onCancel);
    dialog.open = true;
    await settle(dialog.parentElement!);
    await expect.element(page.getByRole('dialog', { name: 'End this chat?' })).toBeVisible();
    await expect.poll(deepActiveElement).toBe(page.getByRole('button', { name: 'Cancel' }).element());
    expect(part<HTMLDialogElement>(dialog, 'dialog').matches(':modal')).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
    expect(dialog.open).toBe(false);
    expect(part<HTMLDialogElement>(dialog, 'dialog').open).toBe(false);
  });

  it('confirm fires ds-confirm; the surface follows the tokens (tenant check)', async () => {
    const dialog = await mount<DsConfirmDialog>('<ds-confirm-dialog open heading="End chat" message="End this chat?"></ds-confirm-dialog>');
    const onConfirm = vi.fn();
    dialog.addEventListener('ds-confirm', onConfirm);
    await page.getByRole('button', { name: 'Confirm' }).click();
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(dialog.open).toBe(false);
    await expectTokenDriven('<ds-confirm-dialog open message="Sure?"></ds-confirm-dialog>', 'dialog', 'background-color', 'color.surface.card');
  });
});

describe('ds-chat-footer and ds-consent-banner', () => {
  it('the footer shows its content on the raised surface (tenant check)', async () => {
    const footer = await mount('<ds-chat-footer>Powered by <a href="#">Acme</a></ds-chat-footer>');
    await expect.element(page.getByRole('link', { name: 'Acme' })).toBeVisible();
    expect(part(footer, 'footer').localName).toBe('footer');
    await expectTokenDriven('<ds-chat-footer>x</ds-chat-footer>', 'footer', 'background-color', 'color.surface.raised');
  });

  it('the banner is a note on the info tokens; its close button fires ds-dismiss (tenant check)', async () => {
    const banner = await mount('<ds-consent-banner>By chatting you agree to our terms.</ds-consent-banner>');
    const onDismiss = vi.fn();
    banner.addEventListener('ds-dismiss', onDismiss);
    await expect.element(page.getByRole('note')).toBeVisible();
    await expect.element(page.getByText('By chatting you agree to our terms.')).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss' }).click();
    expect(onDismiss).toHaveBeenCalledOnce();
    await expectTokenDriven('<ds-consent-banner>x</ds-consent-banner>', 'banner', 'background-color', 'color.status.info.background');
    await expectTokenDriven('<ds-consent-banner>x</ds-consent-banner>', 'banner', 'color', 'color.status.info.foreground');
  });
});

describe('ds-greet-input', () => {
  it('Enter and the send button submit the trimmed text and clear the field', async () => {
    const greet = await mount<DsGreetInput>('<ds-greet-input placeholder="Write your message…"></ds-greet-input>');
    const texts: string[] = [];
    greet.addEventListener('ds-greet-submit', (e) => texts.push((e as CustomEvent).detail.text));
    const field = page.getByRole('textbox', { name: 'Message' });
    await field.fill('  Hello  ');
    await userEvent.keyboard('{Enter}');
    await field.fill('Pricing?');
    await page.getByRole('button', { name: 'Send' }).click();
    expect(texts).toEqual(['Hello', 'Pricing?']);
    await expect.element(field).toHaveValue('');
  });

  it('separated puts the button outside the pill; the pill border follows the tokens (tenant check)', async () => {
    const greet = await mount<DsGreetInput>('<ds-greet-input layout="separated"></ds-greet-input>');
    expect(part(greet, 'field').querySelector('.send')).toBeNull();
    await expectTokenDriven('<ds-greet-input></ds-greet-input>', 'field', 'border-top-color', 'color.stroke.1');
  });
});

describe('ds-welcome-hero', () => {
  it('shows the heading, description and a named avatar group in the on-brand colour (tenant check)', async () => {
    const hero = await mount<DsWelcomeHero>('<ds-welcome-hero heading="Hi there 👋" description="We reply in minutes." avatars-label="Our team"></ds-welcome-hero>');
    hero.avatars = [{ name: 'Ada' }, { name: 'Grace' }];
    await settle(hero.parentElement!);
    await expect.element(page.getByRole('heading', { name: 'Hi there 👋' })).toBeVisible();
    await expect.element(page.getByRole('img', { name: 'Our team' })).toBeVisible();
    await expectTokenDriven('<ds-welcome-hero heading="Hi"></ds-welcome-hero>', 'hero', 'color', 'color.foreground.on-brand');
  });
});
