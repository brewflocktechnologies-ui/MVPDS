import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
import { App } from '../App';
import { buttonSpecimens, cardSpecimen, inputSpecimens, parityTestId } from '../parity/specimen';

// jsdom has no ElementInternals, so the Lit tags stay undefined here: this checks
// what React renders for each runtime. Upgrade and styling are covered by e2e/parity.spec.ts.
function renderParity() {
  return render(
    <MemoryRouter initialEntries={['/parity']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <DesignSystemProvider systems={builtInSystems} scope="document" storageKey="mvpds">
        <App />
      </DesignSystemProvider>
    </MemoryRouter>,
  );
}

describe('parity page', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('is reachable from the nav', () => {
    renderParity();
    expect(screen.getByTestId('nav-parity')).toHaveAttribute('href', '/parity');
    expect(screen.getByTestId('page-parity')).toBeInTheDocument();
  });

  it('renders every button specimen in both runtimes', () => {
    renderParity();
    for (const s of buttonSpecimens) {
      const react = screen.getByTestId(parityTestId('react', s.id));
      expect(react.tagName).toBe('BUTTON');
      expect(react).toHaveAttribute('data-variant', s.variant);
      expect(react).toHaveAttribute('data-size', s.size);
      expect(react).toHaveTextContent(s.label);
      expect((react as HTMLButtonElement).disabled).toBe(s.disabled);

      const lit = screen.getByTestId(parityTestId('lit', s.id));
      expect(lit.tagName).toBe('DS-BUTTON');
      expect(lit).toHaveAttribute('variant', s.variant);
      expect(lit).toHaveAttribute('size', s.size);
      expect(lit).toHaveTextContent(s.label);
      expect(lit.hasAttribute('disabled')).toBe(s.disabled);
    }
  });

  it('renders every input specimen in both runtimes', () => {
    renderParity();
    for (const s of inputSpecimens) {
      const react = screen.getByTestId(parityTestId('react', s.id)) as HTMLInputElement;
      expect(react).toHaveAccessibleName(s.label);
      expect(react.value).toBe(s.value);
      expect(react.required).toBe(Boolean(s.required));
      expect(react.disabled).toBe(Boolean(s.disabled));
      if (s.hint) expect(react).toHaveAccessibleDescription(s.hint);
      if (s.error) expect(react).toHaveAccessibleDescription(s.error);

      const lit = screen.getByTestId(parityTestId('lit', s.id));
      expect(lit.tagName).toBe('DS-INPUT');
      expect(lit).toHaveAttribute('label', s.label);
      for (const attr of ['hint', 'error', 'value'] as const) {
        if (s[attr]) expect(lit).toHaveAttribute(attr, s[attr]);
      }
      expect(lit.hasAttribute('required')).toBe(Boolean(s.required));
      expect(lit.hasAttribute('disabled')).toBe(Boolean(s.disabled));
    }
  });

  it('renders the card specimen in both runtimes, with actions and footer', () => {
    renderParity();
    const react = screen.getByTestId(parityTestId('react', cardSpecimen.id));
    expect(react).toHaveTextContent(cardSpecimen.title);
    expect(react).toHaveTextContent(cardSpecimen.subtitle);
    expect(react).toHaveTextContent(cardSpecimen.body);

    const lit = screen.getByTestId(parityTestId('lit', cardSpecimen.id));
    expect(lit.tagName).toBe('DS-CARD');
    expect(lit).toHaveAttribute('heading', cardSpecimen.title);
    expect(lit).toHaveAttribute('subheading', cardSpecimen.subtitle);
    expect(lit).toHaveTextContent(cardSpecimen.body);

    for (const s of [cardSpecimen.action, ...cardSpecimen.footer]) {
      expect(react).toContainElement(screen.getByTestId(parityTestId('react', s.id)));
      const litButton = screen.getByTestId(parityTestId('lit', s.id));
      expect(lit).toContainElement(litButton);
      expect(litButton).toHaveAttribute('slot', s === cardSpecimen.action ? 'actions' : 'footer');
    }
  });

  it('switches both specimens between LTR and RTL', () => {
    renderParity();
    const containers = [screen.getByTestId('parity-react'), screen.getByTestId('parity-lit')];
    for (const c of containers) expect(c).toHaveAttribute('dir', 'ltr');
    expect(screen.getByTestId('dir-option-ltr')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('dir-option-rtl'));
    for (const c of containers) expect(c).toHaveAttribute('dir', 'rtl');
    expect(screen.getByTestId('dir-option-rtl')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('dir-option-ltr')).toHaveAttribute('aria-pressed', 'false');
  });
});
