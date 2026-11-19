import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from '@vitest/browser/context';
import '../src/define';
import type { DsButton, DsIconButton } from '../src';
import { mount, part, rgb, settle, systemTokens } from './fixture';

const tokens = systemTokens('acme--fluent2', 'light');

describe('ds-button', () => {
  it('exposes a native button named by its label, styled by the variant tokens', async () => {
    await mount('<ds-button variant="primary">Save</ds-button>');
    const button = page.getByRole('button', { name: 'Save' });
    await expect.element(button).toBeVisible();
    const control = button.element() as HTMLButtonElement;
    expect(control.localName).toBe('button');
    expect(getComputedStyle(control).backgroundColor).toBe(rgb(tokens['color.brand.background']));
    expect(getComputedStyle(control).color).toBe(rgb(tokens['color.foreground.on-brand']));
  });

  it('defaults to secondary / medium and type="button"', async () => {
    const host = await mount<DsButton>('<ds-button>Cancel</ds-button>');
    expect(host.variant).toBe('secondary');
    expect(host.size).toBe('medium');
    expect(host.type).toBe('button');
    const control = part(host, 'control');
    expect(getComputedStyle(control).borderColor).toBe(rgb(tokens['color.stroke.1']));
    expect(getComputedStyle(control).minHeight).toBe(tokens['size.control-height']);
  });

  it('is reachable with Tab (focus delegates to the inner button) and activates with Enter and Space', async () => {
    const host = await mount<DsButton>('<ds-button>Go</ds-button>');
    const onClick = vi.fn();
    host.addEventListener('click', onClick);
    await userEvent.tab();
    expect(document.activeElement).toBe(host);
    expect(host.shadowRoot!.activeElement).toBe(part(host, 'control'));
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('submits and resets its form, and contributes nothing when disabled by a fieldset', async () => {
    const form = await mount<HTMLFormElement>(`
      <form>
        <fieldset>
          <input name="q" value="initial" />
          <ds-button type="submit">Send</ds-button>
          <ds-button type="reset">Reset</ds-button>
        </fieldset>
      </form>`);
    const onSubmit = vi.fn((e: SubmitEvent) => e.preventDefault());
    form.addEventListener('submit', onSubmit);
    const [submit, reset] = form.querySelectorAll<DsButton>('ds-button');
    expect(submit.form).toBe(form);

    await userEvent.click(page.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    form.querySelector('input')!.value = 'changed';
    reset.click(); // programmatic click behaves like a native button
    expect(form.querySelector('input')!.value).toBe('initial');

    form.querySelector('fieldset')!.disabled = true;
    await settle(form);
    expect(part<HTMLButtonElement>(submit, 'control').disabled).toBe(true);
    submit.click();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('disabled uses the disabled tokens and blocks activation', async () => {
    const host = await mount<DsButton>('<ds-button variant="primary" disabled>Save</ds-button>');
    const onClick = vi.fn();
    host.addEventListener('click', onClick);
    host.click();
    expect(onClick).not.toHaveBeenCalled();
    const control = part(host, 'control');
    expect(getComputedStyle(control).backgroundColor).toBe(rgb(tokens['color.background.disabled']));
    expect(getComputedStyle(control).color).toBe(rgb(tokens['color.foreground.disabled']));
  });

  it('full-width stretches to its container; small uses the small type ramp', async () => {
    const wrapper = await mount<HTMLDivElement>(
      '<div style="inline-size: 30em"><ds-button full-width>Wide</ds-button><ds-button size="small">S</ds-button></div>',
    );
    const [wide, small] = wrapper.querySelectorAll<DsButton>('ds-button');
    expect(wide.getBoundingClientRect().width).toBe(wrapper.getBoundingClientRect().width);
    expect(getComputedStyle(part(small, 'control')).fontSize).toBe(tokens['font.size.200']);
  });

  it('renders an icon slot only when used, and is icon-only without a label', async () => {
    const host = await mount<DsButton>('<ds-button aria-hidden="true"><svg slot="icon"></svg></ds-button>');
    expect(part(host, 'icon').hidden).toBe(false);
    expect(part(host, 'control').classList.contains('icon-only')).toBe(true);
  });

  it('reports expanded state as aria-expanded only when set', async () => {
    const host = await mount<DsButton>('<ds-button>Menu</ds-button>');
    expect(part(host, 'control').hasAttribute('aria-expanded')).toBe(false);
    host.expanded = true;
    await host.updateComplete;
    expect(part(host, 'control').getAttribute('aria-expanded')).toBe('true');
  });
});

describe('ds-icon-button', () => {
  it('is named by its label and hides the icon from assistive technology', async () => {
    await mount('<ds-icon-button label="Close"><svg></svg></ds-icon-button>');
    const button = page.getByRole('button', { name: 'Close' });
    await expect.element(button).toBeVisible();
    expect(part((button.element().getRootNode() as ShadowRoot).host, 'icon').getAttribute('aria-hidden')).toBe('true');
  });

  it('logs an error when the required label is missing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = await mount<DsIconButton>('<ds-icon-button><svg></svg></ds-icon-button>');
    expect(error).toHaveBeenCalledWith(expect.stringContaining('needs a non-empty `label`'), host);
    error.mockRestore();
  });
});
