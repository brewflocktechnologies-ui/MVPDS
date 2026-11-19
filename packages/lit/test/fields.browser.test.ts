import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from '@vitest/browser/context';
import '../src/define';
import type { DsInput, DsTextarea } from '../src';
import { mount, part, rgb, settle, systemTokens } from './fixture';

const tokens = systemTokens('acme--fluent2', 'light');

describe.each([
  ['ds-input', 'input'],
  ['ds-textarea', 'textarea'],
] as const)('%s', (tag, native) => {
  it('is named by its own label, which focuses the control', async () => {
    const host = await mount<DsInput>(`<${tag} label="Email" required></${tag}>`);
    const field = page.getByRole('textbox', { name: 'Email' });
    await expect.element(field).toBeVisible();
    expect(field.element().localName).toBe(native);
    part(host, 'label').click();
    expect(host.shadowRoot!.activeElement).toBe(field.element());
    // The required marker is visual only.
    expect(part(host, 'label').querySelector('.required')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('describes the control by its hint, then by its error (aria-invalid)', async () => {
    const host = await mount<DsInput>(`<${tag} label="Name" hint="As on your passport"></${tag}>`);
    const control = part(host, 'control');
    expect(control.getAttribute('aria-describedby')).toBe('hint');
    expect(control.hasAttribute('aria-invalid')).toBe(false);
    await expect.element(page.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription('As on your passport');

    host.error = 'Required';
    await host.updateComplete;
    expect(control.getAttribute('aria-describedby')).toBe('error');
    expect(control.getAttribute('aria-invalid')).toBe('true');
    expect(part(host, 'error').getAttribute('role')).toBe('alert');
    expect(host.shadowRoot!.querySelector('#hint')).toBeNull();
    expect(getComputedStyle(control).borderTopColor).toBe(rgb(tokens['color.status.danger.border']));
    expect(host.checkValidity()).toBe(false);
    expect(host.validationMessage).toBe('Required');
  });

  it('participates in forms: value, required validity, reset to the default, restore', async () => {
    const form = await mount<HTMLFormElement>(`<form><${tag} label="City" name="city" value="Oslo" required></${tag}></form>`);
    const host = form.querySelector<DsInput>(tag)!;
    expect(host.form).toBe(form);
    expect(new FormData(form).get('city')).toBe('Oslo');

    await userEvent.clear(page.getByRole('textbox', { name: 'City' }));
    await settle(form);
    expect(host.value).toBe('');
    expect(host.validity.valueMissing).toBe(true);
    expect(form.checkValidity()).toBe(false);

    await userEvent.type(page.getByRole('textbox', { name: 'City' }), 'Lima');
    await settle(form);
    expect(new FormData(form).get('city')).toBe('Lima');
    expect(form.checkValidity()).toBe(true);

    form.reset();
    await settle(form);
    expect(host.value).toBe('Oslo');
    expect((part(host, 'control') as HTMLInputElement).value).toBe('Oslo');

    host.formStateRestoreCallback('Kyiv');
    await settle(form);
    expect(new FormData(form).get('city')).toBe('Kyiv');
  });

  it('is disabled by a disabled fieldset, and is then left out of the form data', async () => {
    const form = await mount<HTMLFormElement>(`<form><fieldset><${tag} label="Note" name="note" value="x"></${tag}></fieldset></form>`);
    const host = form.querySelector<DsInput>(tag)!;
    form.querySelector('fieldset')!.disabled = true;
    await settle(form);
    expect((part(host, 'control') as HTMLInputElement).disabled).toBe(true);
    expect(new FormData(form).has('note')).toBe(false);
    expect(getComputedStyle(part(host, 'label')).color).toBe(rgb(tokens['color.foreground.disabled']));
  });

  it('re-dispatches composed ds-input / ds-change events with the value', async () => {
    const host = await mount<DsInput>(`<${tag} label="Search"></${tag}>`);
    const onInput = vi.fn();
    const onChange = vi.fn();
    document.addEventListener('ds-input', (e) => onInput((e as CustomEvent).detail));
    document.addEventListener('ds-change', (e) => onChange((e as CustomEvent).detail), { once: true });
    await userEvent.type(page.getByRole('textbox', { name: 'Search' }), 'ab');
    expect(onInput).toHaveBeenLastCalledWith({ value: 'ab' });
    expect(onInput).toHaveBeenCalledTimes(2);
    part(host, 'control').dispatchEvent(new Event('change'));
    expect(onChange).toHaveBeenCalledWith({ value: 'ab' });
  });

  it('hide-label keeps the accessible name without showing the label', async () => {
    const host = await mount<DsInput>(`<${tag} label="Message" hide-label></${tag}>`);
    await expect.element(page.getByRole('textbox', { name: 'Message' })).toBeInTheDocument();
    expect(part(host, 'label').getBoundingClientRect().width).toBeLessThanOrEqual(1);
  });

  it('uses the input tokens for height, radius and the focus accent', async () => {
    const host = await mount<DsInput>(`<${tag} label="Focus me"></${tag}>`);
    const control = part(host, 'control');
    expect(getComputedStyle(control).borderRadius).toBe(tokens['radius.input']);
    expect(parseFloat(getComputedStyle(control).minHeight)).toBe(parseFloat(tokens['size.input-height']));
    host.focus();
    expect(host.shadowRoot!.activeElement).toBe(control);
    expect(getComputedStyle(control).borderBottomColor).toBe(rgb(tokens['color.brand.stroke']));
  });
});

describe.each(['ds-input', 'ds-textarea'] as const)('%s name', (tag) => {
  it('reflects a name set as a property, so the form submits the value under it', async () => {
    const form = await mount<HTMLFormElement>(`<form><${tag} label="City" value="Oslo"></${tag}></form>`);
    const host = form.querySelector<DsInput>(tag)!;
    host.name = 'city';
    await settle(form);
    expect(host.getAttribute('name')).toBe('city');
    const submitted = new Promise<FormData>((resolve) =>
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        resolve(new FormData(form, (e as SubmitEvent).submitter));
      }),
    );
    form.requestSubmit();
    expect((await submitted).get('city')).toBe('Oslo');
  });
});

describe('ds-input specifics', () => {
  it('Enter submits the owning form (implicit submission); Enter in a textarea does not', async () => {
    const form = await mount<HTMLFormElement>('<form><ds-input label="Search" name="q"></ds-input><ds-textarea label="Notes"></ds-textarea></form>');
    const onSubmit = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener('submit', onSubmit);
    await userEvent.type(page.getByRole('textbox', { name: 'Notes' }), 'a{Enter}b');
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.type(page.getByRole('textbox', { name: 'Search' }), 'shoes{Enter}');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('passes type and native constraints to the control', async () => {
    const host = await mount<DsInput>('<ds-input label="Email" type="email" value="nope"></ds-input>');
    const control = part<HTMLInputElement>(host, 'control');
    expect(control.type).toBe('email');
    expect(host.validity.typeMismatch).toBe(true);
  });
});

describe('ds-textarea specifics', () => {
  it('keeps newlines in its value', async () => {
    const host = await mount<DsTextarea>('<ds-textarea label="Notes"></ds-textarea>');
    await userEvent.type(page.getByRole('textbox', { name: 'Notes' }), 'a{Enter}b');
    expect(host.value).toBe('a\nb');
  });
});
