import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DesignSystem } from '@ds/tokens';
import { builtInSystems, findSystem, presetTokens } from '@ds/tokens/catalog';
import { colorModeInitScript, resolveTokens, resolveTokensDetailed, toCssVariables } from '../src';
import {
  ColorModeProvider,
  DesignSystemProvider as Provider,
  useColorMode,
  useDesignSystem,
  type DesignSystemProviderProps,
} from '../src/react';
import { adoptStyles, applyEmbedTokens, embedDeclarations, embedStyleText } from '../src/embed';
import { documentAttributes, modeFromCookie, serializeModeCookie, systemModeScript, tokensStylesheetHref } from '../src/next';

const system = (id: string) => findSystem(id) as DesignSystem;
/** The provider over the built-in catalog (systems may be overridden). */
const DesignSystemProvider = (props: Omit<DesignSystemProviderProps, 'systems'> & { systems?: DesignSystem[] }) => (
  <Provider systems={builtInSystems} {...props} />
);

describe('resolveTokens', () => {
  it('returns a design system’s tokens for the mode', () => {
    expect(resolveTokens(system('fluent2'), 'light')).toEqual(presetTokens.fluent2.light);
    expect(resolveTokens(system('fluent2'), 'dark')).toEqual(presetTokens.fluent2.dark);
  });

  it('fixture tenants carry their overrides for the mode over the preset', () => {
    const resolved = resolveTokens(system('acme--material3'), 'dark');
    expect(resolved['color.brand.foreground']).not.toBe(presetTokens.material3.dark['color.brand.foreground']);
    expect(resolved['color.surface.canvas']).toBe(presetTokens.material3.dark['color.surface.canvas']);
    expect(resolved['radius.control']).toBe(presetTokens.material3.dark['radius.control']);
  });

  it('reports the origin of each value', () => {
    const detailed = resolveTokensDetailed(system('globex--default'), 'dark');
    expect(detailed.find((t) => t.name === 'color.brand.background')?.origin).toBe('authored');
    expect(detailed.find((t) => t.name === 'radius.control')?.origin).toBe('base');
    expect(resolveTokensDetailed(system('material3'), 'light').find((t) => t.name === 'size.unit')?.origin).toBe('derived');
    expect(detailed[0].cssVar).toMatch(/^--ds-/);
  });

  it('converts to CSS variables', () => {
    expect(toCssVariables({ 'color.brand.background': '#000000' })).toEqual({
      '--ds-color-brand-background': '#000000',
    });
  });
});

function Switcher() {
  const { system: s, mode, modePreference, setSystem, setModePreference } = useDesignSystem();
  return (
    <div>
      <span data-testid="state">{`${s.manifest.id}/${modePreference}->${mode}`}</span>
      <button onClick={() => setSystem('material3')}>m3</button>
      <button onClick={() => setSystem('acme--material3')}>acme</button>
      <button onClick={() => setSystem((current) => `${current}+`)}>append</button>
      <button onClick={() => setModePreference('dark')}>dark</button>
      <button onClick={() => setModePreference('system')}>system</button>
    </div>
  );
}

/** Installs a controllable prefers-color-scheme media query. */
function mockSystemDark(initial: boolean) {
  const listeners = new Set<() => void>();
  const mql = {
    matches: initial,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  };
  vi.stubGlobal('matchMedia', vi.fn(() => mql));
  return (dark: boolean) => {
    mql.matches = dark;
    listeners.forEach((cb) => cb());
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  document.documentElement.removeAttribute('style');
});

describe('DesignSystemProvider', () => {
  it('selects a design system on <html> and switches system and mode at runtime', () => {
    mockSystemDark(false);
    render(
      <DesignSystemProvider>
        <Switcher />
      </DesignSystemProvider>,
    );
    const html = document.documentElement;
    expect(html.dataset.dsSystem).toBe('default');
    expect(html.dataset.dsMode).toBe('light');
    expect(html.style.colorScheme).toBe('light');
    // Document scope relies on the page's tokens.css: no inline token values.
    expect(html.style.getPropertyValue('--ds-color-brand-background')).toBe('');

    act(() => screen.getByText('m3').click());
    expect(html.dataset.dsSystem).toBe('material3');

    act(() => screen.getByText('acme').click());
    act(() => screen.getByText('dark').click());
    expect(screen.getByTestId('state').textContent).toBe('acme--material3/dark->dark');
    expect(html.dataset.dsMode).toBe('dark');
    expect(html.style.colorScheme).toBe('dark');
  });

  it('writes tokens inline when asked (no tokens.css on the page)', () => {
    mockSystemDark(false);
    render(
      <DesignSystemProvider system="acme--material3" mode="dark" inlineTokens>
        <Switcher />
      </DesignSystemProvider>,
    );
    const html = document.documentElement;
    expect(html.style.getPropertyValue('--ds-radius-control')).toBe('9999px');
    expect(html.style.getPropertyValue('--ds-color-brand-foreground')).toBe(
      system('acme--material3').tokens.dark['color.brand.foreground'],
    );
  });

  it('system mode follows the OS preference live, without reload', () => {
    const setSystemDark = mockSystemDark(false);
    render(
      <DesignSystemProvider mode="system">
        <Switcher />
      </DesignSystemProvider>,
    );
    expect(document.documentElement.dataset.dsMode).toBe('light');
    act(() => setSystemDark(true));
    expect(document.documentElement.dataset.dsMode).toBe('dark');
    expect(screen.getByTestId('state').textContent).toContain('system->dark');
  });

  it('persists and restores { system, mode }, ignoring unknown stored systems', () => {
    mockSystemDark(false);
    const { unmount } = render(
      <DesignSystemProvider storageKey="t">
        <Switcher />
      </DesignSystemProvider>,
    );
    act(() => screen.getByText('acme').click());
    act(() => screen.getByText('dark').click());
    expect(JSON.parse(window.localStorage.getItem('t')!)).toEqual({ system: 'acme--material3', mode: 'dark' });
    unmount();
    render(
      <DesignSystemProvider storageKey="t">
        <Switcher />
      </DesignSystemProvider>,
    );
    expect(screen.getByTestId('state').textContent).toBe('acme--material3/dark->dark');
    cleanup();

    window.localStorage.setItem('t', JSON.stringify({ system: 'deleted-tenant', mode: 'light' }));
    render(
      <DesignSystemProvider storageKey="t">
        <Switcher />
      </DesignSystemProvider>,
    );
    expect(screen.getByTestId('state').textContent).toBe('default/light->light');
  });

  it('setSystem updaters see earlier updates from the same tick', () => {
    mockSystemDark(false);
    const seen: string[] = [];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <DesignSystemProvider system={undefined} onSystemChange={(id) => seen.push(id)}>
        <Switcher />
      </DesignSystemProvider>,
    );
    // No re-render between these: the second updater must build on the first update.
    act(() => {
      screen.getByText('m3').click();
      screen.getByText('append').click();
      screen.getByText('append').click();
    });
    expect(seen).toEqual(['material3', 'material3+', 'material3++']);
    vi.restoreAllMocks();
  });

  it('controlled props win, and an unknown id falls back to the default system instead of crashing', () => {
    mockSystemDark(false);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = render(
      <DesignSystemProvider system="fluent2" mode="light">
        <Switcher />
      </DesignSystemProvider>,
    );
    act(() => screen.getByText('m3').click()); // controlled: parent did not change the prop
    expect(document.documentElement.dataset.dsSystem).toBe('fluent2');
    rerender(
      <DesignSystemProvider system="material3" mode="light">
        <Switcher />
      </DesignSystemProvider>,
    );
    expect(document.documentElement.dataset.dsSystem).toBe('material3');
    rerender(
      <DesignSystemProvider system="no-such-tenant" mode="light">
        <Switcher />
      </DesignSystemProvider>,
    );
    expect(document.documentElement.dataset.dsSystem).toBe('default');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no-such-tenant'));
    warn.mockRestore();
  });

  it('scopes attributes and inline tokens to a wrapper in local mode', () => {
    const { container } = render(
      <DesignSystemProvider scope="local" system="fluent2" mode="dark">
        <span>x</span>
      </DesignSystemProvider>,
    );
    const wrapper = container.querySelector('.ds-root') as HTMLElement;
    expect(wrapper.dataset.dsSystem).toBe('fluent2');
    expect(wrapper.dataset.dsMode).toBe('dark');
    expect(wrapper.style.getPropertyValue('--ds-color-surface-card')).toBe(presetTokens.fluent2.dark['color.surface.card']);
  });
});

describe('colorModeInitScript', () => {
  it('sets data attributes and color-scheme before React boots', () => {
    mockSystemDark(true);
    window.localStorage.setItem('boot', JSON.stringify({ system: 'acme--fluent2', mode: 'system' }));
    new Function(colorModeInitScript('boot'))();
    const html = document.documentElement;
    expect(html.dataset.dsSystem).toBe('acme--fluent2');
    expect(html.dataset.dsMode).toBe('dark');
    expect(html.style.colorScheme).toBe('dark');
  });

  it('falls back to the default system when the stored one is unknown', () => {
    mockSystemDark(false);
    window.localStorage.setItem('boot', JSON.stringify({ system: 'gone', mode: 'dark' }));
    new Function(colorModeInitScript('boot', { system: 'fluent2', mode: 'system' }, ['fluent2', 'default']))();
    expect(document.documentElement.dataset.dsSystem).toBe('fluent2');
    expect(document.documentElement.dataset.dsMode).toBe('dark');
  });
});

describe('server helpers (@ds/engine/next)', () => {
  it('renders explicit modes on the server and leaves system mode to the inline script', () => {
    expect(modeFromCookie('dark')).toBe('dark');
    expect(modeFromCookie('bogus')).toBe('system');
    // `style` is an object, so `<html {...documentAttributes(…)}>` is valid React.
    expect(documentAttributes('acme', 'dark')).toEqual({ 'data-ds-system': 'acme', 'data-ds-mode': 'dark', style: { colorScheme: 'dark' } });
    expect(documentAttributes('acme', 'system')).toEqual({ 'data-ds-system': 'acme' });
    expect(() => documentAttributes('"><script>', 'dark')).toThrow();
  });

  it('system mode script only fills in a missing mode', () => {
    mockSystemDark(true);
    const html = document.documentElement;
    html.removeAttribute('data-ds-mode');
    new Function(systemModeScript())();
    expect(html.dataset.dsMode).toBe('dark');
    html.setAttribute('data-ds-mode', 'light');
    new Function(systemModeScript())();
    expect(html.dataset.dsMode).toBe('light');
  });

  it('builds versioned stylesheet URLs', () => {
    expect(tokensStylesheetHref('https://cdn.example/ds/', 'acme', '2026.11.3')).toBe(
      'https://cdn.example/ds/acme/2026.11.3/tokens.css',
    );
  });
});

describe('serializeModeCookie', () => {
  it('persists a mode site-wide for a year, Secure only on request', () => {
    expect(serializeModeCookie('dark')).toBe('ds-mode=dark; Path=/; Max-Age=31536000; SameSite=Lax');
    expect(serializeModeCookie('system', { secure: true })).toBe('ds-mode=system; Path=/; Max-Age=31536000; SameSite=Lax; Secure');
  });

  it('round-trips through modeFromCookie and rejects unknown modes', () => {
    expect(modeFromCookie(serializeModeCookie('light').split(';')[0].split('=')[1])).toBe('light');
    expect(() => serializeModeCookie('sepia' as never)).toThrow();
  });
});

describe('ColorModeProvider (cookie-backed, server-rendered apps)', () => {
  function Picker() {
    const { preference, setPreference } = useColorMode();
    return (
      <>
        <span data-testid="pref">{preference}</span>
        {(['light', 'dark', 'system'] as const).map((m) => (
          <button key={m} onClick={() => setPreference(m)}>
            {m}
          </button>
        ))}
      </>
    );
  }

  afterEach(() => {
    document.cookie = 'ds-mode=; Path=/; Max-Age=0';
    document.documentElement.removeAttribute('data-ds-mode');
    document.documentElement.removeAttribute('data-ds-system');
  });

  it('applies the initial preference on <html> and keeps the server-selected system', () => {
    mockSystemDark(false);
    render(
      <ColorModeProvider systemId="acme--fluent2" initialPreference="dark">
        <Picker />
      </ColorModeProvider>,
    );
    const html = document.documentElement;
    expect(html.getAttribute('data-ds-system')).toBe('acme--fluent2');
    expect(html.getAttribute('data-ds-mode')).toBe('dark');
    expect(html.style.colorScheme).toBe('dark');
  });

  it('switches mode without a reload and writes the mode cookie', () => {
    mockSystemDark(false);
    render(
      <ColorModeProvider systemId="default" initialPreference="light">
        <Picker />
      </ColorModeProvider>,
    );
    act(() => screen.getByText('dark').click());
    expect(document.documentElement.getAttribute('data-ds-mode')).toBe('dark');
    expect(screen.getByTestId('pref').textContent).toBe('dark');
    expect(document.cookie).toContain('ds-mode=dark');
  });

  it('follows the OS live on system, and ignores it for an explicit mode', () => {
    const setDark = mockSystemDark(true);
    render(
      <ColorModeProvider systemId="default" initialPreference="system">
        <Picker />
      </ColorModeProvider>,
    );
    const mode = () => document.documentElement.getAttribute('data-ds-mode');
    expect(mode()).toBe('dark');
    act(() => setDark(false));
    expect(mode()).toBe('light');

    act(() => screen.getByText('dark').click());
    act(() => setDark(false));
    expect(mode()).toBe('dark');
  });

  it('useColorMode outside the provider throws', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Picker />)).toThrow(/ColorModeProvider/);
    spy.mockRestore();
  });
});

describe('embed theming (@ds/engine/embed)', () => {
  it('writes tokens and inherited-property resets on .ds-root, never on :host', () => {
    const css = embedStyleText({ 'color.brand.background': '#123456' }, 'dark');
    expect(css.startsWith('.ds-root {')).toBe(true);
    expect(css).not.toContain(':host');
    expect(css).toContain('--ds-color-brand-background: #123456');
    expect(css).toContain('color-scheme: dark');
    // `all: initial` comes first, so the declarations after it win.
    expect(css.startsWith('.ds-root { all: initial; ')).toBe(true);
  });

  it('rejects values or names that could escape .ds-root (CSS injection)', () => {
    expect(() => embedStyleText({ 'color.brand.background': 'red} :host{display:none} .x{color:red' }, 'light')).toThrow(/unsafe/);
    expect(() => embedStyleText({ 'color.brand.background': 'url(//evil.example/x)' }, 'light')).toThrow(/unsafe/);
    expect(() => embedStyleText({ 'font.family.base': 'src("//evil.example/f.woff2")' }, 'light')).toThrow(/unsafe/);
    expect(() => embedStyleText({ 'font.family.base': 'attr(data-secret)' }, 'light')).toThrow(/unsafe/);
    expect(() => embedDeclarations({ 'not.a.token': '#000' } as never)).toThrow(/not a canonical token/);
    // Real token values (quoted font stacks, multi-layer shadows) pass.
    expect(() => embedDeclarations(system('fluent2').tokens.light)).not.toThrow();
  });

  it('applies (and replaces) the token sheet on a shadow root', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    applyEmbedTokens(root, { 'color.brand.background': '#111111' }, 'light');
    applyEmbedTokens(root, { 'color.brand.background': '#222222' }, 'dark');
    const sheets = 'adoptedStyleSheets' in root ? root.adoptedStyleSheets : [];
    const text = sheets.length
      ? [...sheets[0].cssRules].map((r) => r.cssText).join('')
      : root.querySelectorAll('style[data-ds-embed]')[0]?.textContent ?? '';
    expect(text).toContain('#222222');
    expect(sheets.length + root.querySelectorAll('style[data-ds-embed]').length).toBe(1);
  });

  it('keeps one sheet per key on a document (e.g. tokens and fonts side by side)', () => {
    const doc = document.implementation.createHTMLDocument('host');
    const count = () =>
      ('adoptedStyleSheets' in doc ? doc.adoptedStyleSheets.length : 0) + doc.querySelectorAll('style[data-ds-embed]').length;
    adoptStyles(doc, 'fonts:acme', '@font-face{font-family:"a"}');
    adoptStyles(doc, 'fonts:acme', '@font-face{font-family:"b"}');
    adoptStyles(doc, 'fonts:globex', '@font-face{font-family:"c"}');
    expect(count()).toBe(2);
  });
});
