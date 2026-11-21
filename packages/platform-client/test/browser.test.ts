import { describe, expect, it, vi } from 'vitest';
import type { DesignSystem } from '@ds/tokens';
import { findSystem } from '@ds/tokens/catalog';
import { fixtureTenantOf, injectPlatformStyle, platformCss, selectedPlatformSystem, tenantToolbar } from '../src/browser';
import type { PlatformSystem } from '../src/catalog';

const SHA = 'a'.repeat(64);
const base = findSystem('default') as DesignSystem;
const system = (id: string, fonts?: unknown[]): PlatformSystem => ({
  id,
  label: id,
  version: '1.0.0',
  kind: 'tenant',
  system: { ...base, manifest: { ...base.manifest, id, ...(fonts ? { fonts: fonts as never } : {}) } },
});
const font = (id: string, over: Record<string, unknown> = {}) => ({ family: `ds-${id}-mona-sans`, src: `/fonts/${id}/${SHA}.woff2`, weight: '400', display: 'swap', ...over });
const catalog = (systems: PlatformSystem[], css = '[data-ds-system="github"] { --ds-a: 1; }') => ({ systems, css, platformUrl: 'https://app.example.com' });

describe('platformCss', () => {
  it('is the tokens css alone for systems without fonts', () => {
    expect(platformCss(catalog([system('github')]))).toBe('[data-ds-system="github"] { --ds-a: 1; }');
  });

  it("adds each system's web fonts as @font-face rules with sources on the platform origin", () => {
    const css = platformCss(catalog([system('github', [font('github')]), system('brewflock', [font('brewflock', { weight: '100 900', style: 'italic' })])]));
    expect(css).toContain(`@font-face{font-family:"ds-github-mona-sans";src:url("https://app.example.com/fonts/github/${SHA}.woff2") format("woff2");font-weight:400;font-display:swap}`);
    expect(css).toContain('font-weight:100 900;font-style:italic');
    expect(css.startsWith('[data-ds-system="github"]')).toBe(true);
  });

  it('skips an invalid or foreign font with a warning and keeps the valid ones', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const css = platformCss(
        catalog([system('github', [font('github'), { ...font('github'), src: 'https://evil.example/x.woff2' }, font('someoneelse'), { family: 'x', src: 'y', display: 'swap' }])]),
      );
      expect(css.match(/@font-face/g)).toHaveLength(1);
      expect(css).not.toContain('evil.example');
      expect(warn).toHaveBeenCalledTimes(3);
      expect(String(warn.mock.calls[0][0])).toMatch(/skipped a font of "github": Invalid font/);
    } finally {
      warn.mockRestore();
    }
  });

  it('refuses a platform URL that could inject css', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      expect(platformCss({ ...catalog([system('github', [font('github')])]), platformUrl: 'https://x.example");}body{display:none' })).not.toContain('display:none');
    } finally {
      warn.mockRestore();
    }
  });
});

/** The slice of a document that injectPlatformStyle uses. */
function fakeDocument() {
  const styles: { textContent: string | null; attrs: Record<string, string> }[] = [];
  return {
    styles,
    doc: {
      querySelector: (selector: string) => (selector === 'style[data-ds-platform]' ? (styles[0] ?? null) : null),
      createElement: () => {
        const el = {
          textContent: null as string | null,
          attrs: {} as Record<string, string>,
          setAttribute(name: string, value: string) {
            this.attrs[name] = value;
          },
        };
        return el;
      },
      head: { append: (node: never) => styles.push(node) },
    },
  };
}

describe('injectPlatformStyle', () => {
  it('adds one style element with the css as text', () => {
    const { doc, styles } = fakeDocument();
    injectPlatformStyle(catalog([system('github')]), doc as never);
    expect(styles).toHaveLength(1);
    expect(styles[0].attrs).toEqual({ 'data-ds-platform': '' });
    expect(styles[0].textContent).toBe('[data-ds-system="github"] { --ds-a: 1; }');
  });

  it('replaces the content instead of adding another element when called again', () => {
    const { doc, styles } = fakeDocument();
    injectPlatformStyle(catalog([system('github')]), doc as never);
    injectPlatformStyle(catalog([system('github'), system('brewflock')], '[data-ds-system="brewflock"] { --ds-a: 2; }'), doc as never);
    expect(styles).toHaveLength(1);
    expect(styles[0].textContent).toBe('[data-ds-system="brewflock"] { --ds-a: 2; }');
  });

  it('adds nothing for an empty catalogue', () => {
    const { doc, styles } = fakeDocument();
    injectPlatformStyle(catalog([], ''), doc as never);
    expect(styles).toHaveLength(0);
  });
});

describe('the Tenant menu: tenantToolbar, selectedPlatformSystem and fixtureTenantOf', () => {
  const tenants = [{ ...system('brewflock'), tenant: { id: 'brewflock', name: 'Brewflock Tech', host: 'brewflock.localhost' } }, system('github')];
  const fixtures = [
    { id: 'platform', name: 'Platform' },
    { id: 'acme', name: 'Acme Corp' },
    { id: 'globex', name: 'Globex' },
  ];

  it('is one menu: the fixture tenants first, then each published tenant by name (or label), starting on Platform', () => {
    expect(tenantToolbar({ systems: tenants, scope: 'all' }, fixtures)).toEqual({
      scoped: false,
      items: [
        { value: 'platform', title: 'Platform' },
        { value: 'acme', title: 'Acme Corp' },
        { value: 'globex', title: 'Globex' },
        { value: 'published-brewflock', title: 'Brewflock Tech' },
        { value: 'published-github', title: 'github' },
      ],
      initial: 'platform',
    });
  });

  it('is just the fixture tenants when nothing is published', () => {
    expect(tenantToolbar({ systems: [], scope: 'all' }, fixtures).items.map((i) => i.value)).toEqual(['platform', 'acme', 'globex']);
  });

  it('tells a published tenant apart from a fixture tenant with the same id (Acme after its first publish)', () => {
    const acme = { ...system('acme'), tenant: { id: 'acme', name: 'Acme Corp', host: 'acme.localhost' } };
    const { items } = tenantToolbar({ systems: [acme], scope: 'all' }, fixtures);
    expect(items.filter((i) => i.title.startsWith('Acme Corp'))).toEqual([
      { value: 'acme', title: 'Acme Corp' },
      { value: 'published-acme', title: 'Acme Corp (published)' },
    ]);
  });

  it('offers only the published tenant in a tenant-scoped run, selected', () => {
    expect(tenantToolbar({ systems: [system('github')], scope: 'tenant', defaultSystem: 'github' }, fixtures)).toEqual({
      scoped: true,
      items: [{ value: 'published-github', title: 'github' }],
      initial: 'published-github',
    });
  });

  it('is not scoped when the scoped run found no tenant (the fixture tenants stay usable)', () => {
    expect(tenantToolbar({ systems: [], scope: 'tenant' }, fixtures)).toMatchObject({ scoped: false, initial: 'platform' });
  });

  it('selects a published system only: fixture values, unknown ids and non-strings select nothing', () => {
    expect(selectedPlatformSystem({ systems: tenants }, 'published-github')).toBe('github');
    for (const value of ['github', 'acme', 'platform', 'published-ghost', 'published-', '', undefined, null, 3, {}]) {
      expect(selectedPlatformSystem({ systems: tenants }, value), String(value)).toBeUndefined();
    }
  });

  it('maps a menu value to the fixture tenant it stands for (a published tenant has none, so Platform)', () => {
    expect(fixtureTenantOf('acme')).toBe('acme');
    expect(fixtureTenantOf('platform')).toBe('platform');
    for (const value of ['published-github', 'published-ghost', '', undefined, null, 3]) expect(fixtureTenantOf(value), String(value)).toBe('platform');
  });
});
