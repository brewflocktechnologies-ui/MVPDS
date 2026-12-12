/**
 * AT-13 runtime parity: for every built-in design system (Default) and two tenant systems published on the stub platform
 * (github and its variant github--high-contrast, served to the lab on LAB_PLATFORM_URL) × mode × direction,
 * the contract specimen on /parity must compute the same styles in @ds/react
 * and @ds/lit, and the page must pass axe (WCAG 2.2 A/AA).
 *
 * One page load per system × mode (selected through the persisted `mvpds`
 * selection before load); both directions are switched in-page.
 *
 * What is compared, per specimen part, on the element that paints it (React:
 * the DOM element; Lit: the node inside the shadow root, read through
 * `shadowRoot`, so packages/lit needs no extra `part`s):
 * - background-color, color, border width and colour per logical side, the
 *   four logical corner radii, rendered height, logical padding, font family,
 *   size and weight, and `direction`. Logical sides are read through the
 *   logical longhands, which resolve against each element's direction, so
 *   "inline start" is the right edge in RTL for both runtimes.
 * - Normalisation: a side's border colour is ignored when its width is 0
 *   (it paints nothing); heights are rounded to 1/100 px.
 * - Focus ring, after real keyboard focus (focus, Shift+Tab, Tab, so the
 *   control matches :focus-visible): the outline as one value (`none`, or
 *   style, width, colour and offset) plus box-shadow and border colours, after
 *   every running transition has finished. A ring must also be visible.
 *
 * A genuine runtime bug keeps its strict assertion and is listed in
 * `knownDefects`, which marks that case `test.fail` with the reason.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { builtInSystemIds } from '../built-in-systems';
import { LAB_PLATFORM_URL } from './platform-env';
import {
  buttonSpecimens,
  cardSpecimen,
  directions,
  inputSpecimens,
  parityTestId,
  type Direction,
} from '../src/parity/specimen';

const STORAGE_KEY = 'mvpds';
const MODES = ['light', 'dark'] as const;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Where a part paints in each runtime. React: `selector` inside `closest(within)` of the test-id element (itself when omitted). Lit: `selector` in the shadow root. */
interface PartLocator {
  name: string;
  react: { within?: string; selector?: string };
  lit: string;
}

interface ComponentCase {
  name: 'Button' | 'Input' | 'Card';
  specimens: { id: string; focusable: boolean }[];
  parts: PartLocator[];
}

const components: ComponentCase[] = [
  {
    name: 'Button',
    specimens: buttonSpecimens.map((s) => ({ id: s.id, focusable: !s.disabled })),
    parts: [{ name: 'control', react: {}, lit: '[part="control"]' }],
  },
  {
    name: 'Input',
    specimens: inputSpecimens.map((s) => ({ id: s.id, focusable: !s.disabled })),
    parts: [
      { name: 'control', react: {}, lit: '[part="control"]' },
      ...(
        [
          ['label', 'field-label', '[part="label"]'],
          ['required', 'field-required', '.required'],
          ['hint', 'field-hint', '[part="hint"]'],
          ['error', 'field-error', '[part="error"]'],
        ] as const
      ).map(([name, slot, lit]) => ({ name, react: { within: '[data-slot="field"]', selector: `[data-slot="${slot}"]` }, lit })),
    ],
  },
  {
    name: 'Card',
    specimens: [{ id: cardSpecimen.id, focusable: false }],
    parts: [
      { name: 'root', react: {}, lit: '[part="card"]' },
      ...(
        [
          ['header', 'card-header', '.header'],
          ['title', 'card-title', '.title'],
          ['subtitle', 'card-description', '.subtitle'],
          ['body', 'card-content', '.body'],
          ['footer', 'card-footer', '.footer'],
        ] as const
      ).map(([name, slot, lit]) => ({ name, react: { selector: `[data-slot="${slot}"]` }, lit })),
    ],
  },
];

/**
 * Genuine defects the matrix finds, matched against the case key
 * (`<system>/<mode>/<dir>/<Component>` or `<system>/<mode>/axe`). Each marks its
 * cases `test.fail` with the reason; each is a bug to fix at its source, not an
 * accepted delta. Playwright fails a `test.fail` case that passes, so a fix
 * forces its entry to be removed.
 */
// Empty: the foreground.3 hint-contrast defect this matrix found is fixed in the tokens
// (and now gated by contrastPairs). Add entries here only with a precise reason.
const knownDefects: { cases: RegExp; reason: string }[] = [];

const knownDefect = (key: string) => knownDefects.find(({ cases }) => cases.test(key))?.reason;

/**
 * Hints of disabled fields are text of an inactive control, which WCAG 1.4.3
 * exempts from contrast; axe can't tell, since the hint is outside the control.
 */
const inactiveHints = inputSpecimens
  .filter((s) => s.disabled && s.hint)
  .flatMap((s) => [
    `[data-testid="${parityTestId('react', s.id)}"] ~ [data-slot="field-message"] [data-slot="field-hint"]`,
    { fromShadowDom: [`[data-testid="${parityTestId('lit', s.id)}"]`, '[part="hint"]'] as [string, string] },
  ]);

type Styles = Record<string, string | number | null>;
interface Difference {
  specimen: string;
  part: string;
  property: string;
  react: Styles[string] | undefined;
  lit: Styles[string] | undefined;
}

/** Computed styles of every part of one specimen in both runtimes (`focus`: of the focused control). */
async function readPair(page: Page, specimenId: string, parts: PartLocator[], focus: boolean) {
  return page.evaluate(
    async ({ reactId, litId, parts, focus }) => {
      const byTestId = (id: string) => {
        const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
        if (!el) throw new Error(`missing specimen ${id}`);
        return el;
      };
      const reactRoot = byTestId(reactId);
      const litHost = byTestId(litId);

      const px = (v: string) => parseFloat(v) || 0;
      const sides = ['block-start', 'block-end', 'inline-start', 'inline-end'];

      async function read(el: Element | null): Promise<Styles | null> {
        if (!el) return null;
        const cs = getComputedStyle(el);
        // Flush style (which starts any pending transition, e.g. the focus ring
        // fading in), then let every transition finish: compare end states.
        void cs.color;
        await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
        const get = (p: string) => cs.getPropertyValue(p);
        const out: Styles = {};
        if (focus) {
          out['focus-visible'] = String(el.matches(':focus-visible'));
          out.outline =
            get('outline-style') === 'none'
              ? 'none'
              : `${get('outline-style')} ${get('outline-width')} ${get('outline-color')} offset ${get('outline-offset')}`;
          out['box-shadow'] = get('box-shadow');
        } else {
          out['background-color'] = get('background-color');
          out.color = get('color');
          for (const p of ['font-family', 'font-size', 'font-weight', 'direction']) out[p] = get(p);
          out.height = Math.round(el.getBoundingClientRect().height * 100) / 100;
          for (const side of sides) out[`padding-${side}`] = get(`padding-${side}`);
          for (const corner of ['start-start', 'start-end', 'end-start', 'end-end']) {
            out[`border-${corner}-radius`] = get(`border-${corner}-radius`);
          }
          for (const side of sides) out[`border-${side}-width`] = get(`border-${side}-width`);
        }
        for (const side of sides) {
          // A border that paints nothing has no meaningful colour.
          out[`border-${side}-color`] = px(get(`border-${side}-width`)) === 0 ? null : get(`border-${side}-color`);
        }
        return out;
      }

      const result: Record<string, { react: Styles | null; lit: Styles | null }> = {};
      for (const part of parts) {
        const base = part.react.within ? reactRoot.closest(part.react.within) : reactRoot;
        const reactEl = part.react.selector ? (base?.querySelector(part.react.selector) ?? null) : base;
        const litEl = litHost.shadowRoot?.querySelector(part.lit) ?? null;
        result[part.name] = { react: await read(reactEl), lit: await read(litEl) };
      }
      return result;
    },
    { reactId: parityTestId('react', specimenId), litId: parityTestId('lit', specimenId), parts, focus },
  );
}

function differences(specimen: string, pair: Awaited<ReturnType<typeof readPair>>): Difference[] {
  return Object.entries(pair).flatMap(([part, { react, lit }]) => {
    if (!react || !lit) {
      return react === lit ? [] : [{ specimen, part, property: '(present)', react: String(Boolean(react)), lit: String(Boolean(lit)) }];
    }
    return Object.keys({ ...react, ...lit })
      .filter((property) => react[property] !== lit[property])
      .map((property) => ({ specimen, part, property, react: react[property], lit: lit[property] }));
  });
}

/** Keyboard focus on the specimen's control: focus it, then Shift+Tab and Tab back, so it matches :focus-visible. */
async function keyboardFocus(page: Page, testId: string) {
  await page.getByTestId(testId).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
}

async function setDirection(page: Page, dir: Direction) {
  await page.getByTestId(`dir-option-${dir}`).click();
  await page.mouse.move(0, 0); // no hover state on any specimen
  for (const runtime of ['react', 'lit']) await expect(page.getByTestId(`parity-${runtime}`)).toHaveAttribute('dir', dir);
}

async function openParity(page: Page, system: string, mode: string) {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [STORAGE_KEY, JSON.stringify({ system, mode })] as const,
  );
  await page.goto('/parity');
  await expect(page.locator('html')).toHaveAttribute('data-ds-system', system);
  await expect(page.locator('html')).toHaveAttribute('data-ds-mode', mode);
  // Lit elements upgraded and rendered, fonts loaded (heights depend on them).
  await page.evaluate(async () => {
    const tags = ['ds-button', 'ds-input', 'ds-card'];
    await Promise.all(tags.map((t) => customElements.whenDefined(t)));
    const hosts = [...document.querySelectorAll(tags.join(','))] as (Element & { updateComplete: Promise<boolean> })[];
    await Promise.all(hosts.map((h) => h.updateComplete));
    await document.fonts.ready;
  });
}

/** The systems the matrix runs over: the built-ins on the plain lab, and a tenant published on the stub platform on the lab that reads it. */
const targets: { system: string; baseURL?: string }[] = [...builtInSystemIds().map((system) => ({ system })), { system: 'github', baseURL: LAB_PLATFORM_URL }, { system: 'github--high-contrast', baseURL: LAB_PLATFORM_URL }];

for (const { system, baseURL: targetURL } of targets) {
  for (const mode of MODES) {
    test.describe(`AT-13 parity: ${system} ${mode}`, () => {
      let context: BrowserContext;
      let page: Page;

      test.beforeAll(async ({ browser }, testInfo) => {
        const { baseURL, viewport } = testInfo.project.use;
        context = await browser.newContext({ baseURL: targetURL ?? baseURL, viewport });
        page = await context.newPage();
        await openParity(page, system, mode);
      });

      test.afterAll(async () => {
        await context.close();
      });

      for (const { id: dir } of directions) {
        for (const component of components) {
          test(`${component.name} ${dir}`, async () => {
            const reason = knownDefect(`${system}/${mode}/${dir}/${component.name}`);
            test.fail(reason !== undefined, reason);
            await setDirection(page, dir);

            const found: Difference[] = [];
            for (const { id } of component.specimens) {
              const pair = await readPair(page, id, component.parts, false);
              found.push(...differences(id, pair));
              // Equal is not enough: both must actually render in this direction.
              for (const [part, { react, lit }] of Object.entries(pair)) {
                if (react && lit && (react.direction !== dir || lit.direction !== dir)) {
                  found.push({ specimen: id, part, property: `direction (expected ${dir})`, react: react.direction, lit: lit.direction });
                }
              }
            }
            for (const { id } of component.specimens.filter((s) => s.focusable)) {
              await keyboardFocus(page, parityTestId('react', id));
              const react = await readPair(page, id, component.parts.slice(0, 1), true);
              await keyboardFocus(page, parityTestId('lit', id));
              const lit = await readPair(page, id, component.parts.slice(0, 1), true);
              const name = component.parts[0].name;
              const pair = { [name]: { react: react[name].react, lit: lit[name].lit } };
              found.push(...differences(`${id}:focus`, pair));
              for (const [runtime, styles] of Object.entries(pair[name])) {
                if (styles?.['focus-visible'] !== 'true') {
                  found.push({ specimen: `${id}:focus`, part: name, property: `${runtime} :focus-visible`, react: undefined, lit: undefined });
                } else if (styles.outline === 'none' && styles['box-shadow'] === 'none') {
                  found.push({ specimen: `${id}:focus`, part: name, property: `${runtime} has no focus indicator`, react: undefined, lit: undefined });
                }
              }
            }
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

            expect(found).toEqual([]);
          });
        }
      }

      test('axe: no WCAG 2.2 A/AA violations in either direction', async () => {
        const reason = knownDefect(`${system}/${mode}/axe`);
        test.fail(reason !== undefined, reason);
        for (const { id: dir } of directions) {
          await setDirection(page, dir);
          const axe = new AxeBuilder({ page }).withTags(AXE_TAGS);
          for (const hint of inactiveHints) axe.exclude(hint);
          const { violations } = await axe.analyze();
          expect(
            violations.map((v) => ({ dir, rule: v.id, targets: v.nodes.map((n) => n.target.join(' >>> ')) })),
          ).toEqual([]);
        }
      });
    });
  }
}
