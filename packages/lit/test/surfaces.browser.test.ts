import { describe, expect, it } from 'vitest';
import { page } from '@vitest/browser/context';
import '../src/define';
import { initialsOf, type DsAvatar, type DsCard } from '../src';
import { mount, part, rgb, settle, systemTokens } from './fixture';

const tokens = systemTokens('acme--fluent2', 'light');

describe('ds-card', () => {
  it('renders heading, subheading, body, actions and footer on the card tokens', async () => {
    const card = await mount<DsCard>(`<ds-card heading="Usage" subheading="This month">
      Body text
      <ds-button slot="actions">Edit</ds-button>
      <span slot="footer">Updated today</span>
    </ds-card>`);
    await expect.element(page.getByRole('heading', { name: 'Usage', level: 3 })).toBeVisible();
    await expect.element(page.getByText('This month')).toBeVisible();
    await expect.element(page.getByText('Updated today')).toBeVisible();
    const surface = part(card, 'card');
    expect(getComputedStyle(surface).backgroundColor).toBe(rgb(tokens['color.surface.card']));
    expect(getComputedStyle(surface).borderRadius).toBe(tokens['radius.surface']);
    expect(getComputedStyle(surface).boxShadow).not.toBe('none');
  });

  it('hides the header and footer regions when empty, and padding="none" removes body padding', async () => {
    const card = await mount<DsCard>('<ds-card padding="none">Only body</ds-card>');
    expect((card.shadowRoot!.querySelector('.header') as HTMLElement).hidden).toBe(true);
    expect((card.shadowRoot!.querySelector('.footer') as HTMLElement).hidden).toBe(true);
    expect(getComputedStyle(card.shadowRoot!.querySelector('.body')!).paddingTop).toBe('0px');
  });
});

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
