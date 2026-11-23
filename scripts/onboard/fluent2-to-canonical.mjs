#!/usr/bin/env node
/**
 * Fluent 2 export (Figma variables, DTCG, Token Press) to the platform's canonical light and dark files.
 *
 *   node scripts/onboard/fluent2-to-canonical.mjs --zip fluent2.zip \
 *     --out docs/onboarding/microsoft/inputs --mapping docs/onboarding/microsoft/mapping.md
 *
 * `--from <dir>` reads an extracted export (a folder holding the export's `*.json` files) instead of a zip.
 * `--check` compares the output with the files already in `--out` / `--mapping` and exits 1 on any difference
 * (the reproducibility test).
 *
 * The export is Fluent 2's semantic layer in LIGHT mode only (`semantic-mode-light.json`): no dark mode file.
 * So the mapping has two halves, both one row per canonical token in ROWS:
 *   light  every colour is a semantic token of the export, resolved through its aliases (`zip`);
 *   dark   every colour is a primitive of the export (a grey, brand or palette step), chosen by Fluent 2's own
 *          dark theme (`dark-theme`: the export has no dark mode, so the choice is Fluent's, not the export's), or
 *          an export token that already is the dark value (`zip`: the "Inverted" family).
 * Shadows follow the same rule: the export's one (light) set is used as is, and dark doubles the alpha, as
 * Fluent 2's dark theme does. Mode-independent tokens (type, space, shape) come from the export in both modes.
 * A dark value that fails the platform's contrast gate moves to the next step of the export's own palette
 * (`gate-adjusted`). Everything that is neither in the export nor Fluent 2's published dark theme is `inferred`.
 * Every value that is not plain `zip` is listed for sign-off. Nothing is guessed at run time: every choice is a row below, and the converter fails loudly when
 * the export no longer matches.
 *
 * Plain Node, no dependencies; deterministic (same input, same bytes).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { contrast, exportReader } from './m3-to-canonical.mjs';

/** The contrast the platform's gate asks of text on a surface. */
const MIN_TEXT = 4.5;

/** The export's token files, merged into one tree before any alias is followed (their root names do not collide). */
const FILES = [
  'primitive-primitive',
  'semantic-brand',
  'semantic-layout',
  'semantic-swatches',
  'semantic-mode-light',
  'semantic-shape',
  'typography',
  'shadows',
  'auto-bound-tokens',
];

const FALLBACK_FONTS = ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Helvetica', 'Arial', 'sans-serif'];

// ---------------------------------------------------------------------------
// The mapping. Paths are absolute in the merged export (`semantic.Neutral.Foreground.1.Rest`).
// ---------------------------------------------------------------------------

/** A colour taken as is from a semantic token of the export; it must be opaque. */
const Z = (p) => ({ how: 'zip', p });
/** A dark colour: an export token or primitive chosen by Fluent 2's published dark theme (the export has no dark mode). */
const DK = (p) => ({ how: 'dark', p });
/** A colour the export does not define in either mode, chosen by analogy with a sibling and listed for sign-off. */
const INF = (p, note) => ({ how: 'inferred', p, note });
/**
 * A dark colour whose preferred value (`first`) fails the platform's contrast gate on `on` (a surface token):
 * `use`, the next step of the export's own palette, is taken instead. The converter checks both facts, so it
 * fails when the export changes and the adjustment is no longer needed.
 */
const GATE = (first, use, on) => ({ how: 'gate', first, use, on });
/** A non-colour token of the export, the same in both modes. `note` is added to the provenance. */
const T = (p, note) => ({ how: 'token', p, note });
/** A non-colour value that is in the export only as a primitive, with no semantic role: listed for sign-off. */
const TI = (p, note) => ({ how: 'token-inferred', p, note });
/** The font stack: the export's base family, then the platform's system fallbacks. */
const FONT = (p) => ({ how: 'font', p });
/** A shadow token of the export (a list of layers). */
const SH = (p) => ({ how: 'shadow', p });
/** The same shadow in dark: Fluent 2's dark theme doubles the alpha of every layer. */
const SHD = (p) => ({ how: 'shadow-dark', p });

const NEUTRAL = (n) => `primitive.Colors.Neutral.${n}`;
const PALETTE = (family, step) => `primitive.Colors.Shared.${family}.${step}`;
const BRAND = (n) => `primitive.Brand-${n}`;
const N = 'semantic.Neutral';
const B = 'semantic.Brand';
const S = 'semantic.Status';

/** [canonical token, type, light spec, dark spec (defaults to light for non-colours)]. The order is part of the committed bytes. */
const ROWS = [
  ['color.brand.background', 'color', Z(`${B}.Background.1.Rest`), DK(BRAND(70))],
  ['color.brand.background-hover', 'color', Z(`${B}.Background.1.Hover`), DK(BRAND(80))],
  ['color.brand.background-pressed', 'color', Z(`${B}.Background.1.Pressed`), DK(BRAND(40))],
  ['color.brand.foreground', 'color', Z(`${B}.Foreground.1.Rest`), Z(`${B}.Foreground.Inverted.Rest`)],
  ['color.brand.stroke', 'color', Z(`${B}.Stroke.1.Rest`), DK(BRAND(100))],
  ['color.foreground.1', 'color', Z(`${N}.Foreground.1.Rest`), Z(`${N}.Foreground.Inverted.1.Rest`)],
  ['color.foreground.2', 'color', Z(`${N}.Foreground.2.Rest`), DK(NEUTRAL('Grey-84'))],
  ['color.foreground.3', 'color', Z(`${N}.Foreground.3.Rest`), DK(NEUTRAL('Grey-68'))],
  ['color.foreground.on-brand', 'color', Z(`${N}.Foreground.On-Brand.Rest`), Z(`${N}.Foreground.On-Brand.Rest`)],
  ['color.foreground.disabled', 'color', Z(`${N}.Foreground.Disabled.Rest`), DK(NEUTRAL('Grey-36'))],
  ['color.focus.stroke-outer', 'color', Z(`${N}.Stroke.Focus.2.Rest`), DK(`${N}.Stroke.Focus.1.Rest`)],
  ['color.focus.stroke-inner', 'color', Z(`${N}.Stroke.Focus.1.Rest`), DK(`${N}.Stroke.Focus.2.Rest`)],
  ['color.background.1', 'color', Z(`${N}.Background.1.Rest`), Z(`${N}.Background.Inverted.Rest`)],
  ['color.background.2', 'color', Z(`${N}.Background.2.Rest`), DK(NEUTRAL('Grey-12'))],
  ['color.background.3', 'color', Z(`${N}.Background.3.Rest`), DK(NEUTRAL('Grey-8'))],
  ['color.background.1-hover', 'color', Z(`${N}.Background.1.Hover`), DK(NEUTRAL('Grey-24'))],
  ['color.background.1-pressed', 'color', Z(`${N}.Background.1.Pressed`), DK(NEUTRAL('Grey-12'))],
  ['color.background.disabled', 'color', Z(`${N}.Background.Disabled.Rest`), DK(NEUTRAL('Grey-8'))],
  ['color.background.subtle-hover', 'color', Z(`${N}.Background.Subtle.Hover`), DK(NEUTRAL('Grey-22'))],
  ['color.surface.canvas', 'color', Z(`${N}.Background.2.Rest`), DK(NEUTRAL('Grey-12'))],
  ['color.surface.card', 'color', Z(`${N}.Background.1.Rest`), Z(`${N}.Background.Inverted.Rest`)],
  ['color.surface.raised', 'color', Z(`${N}.Background.1.Rest`), Z(`${N}.Background.Inverted.Rest`)],
  [
    'color.status.danger.foreground',
    'color',
    Z(`${S}.Danger.Foreground.1.Rest`),
    GATE(`${S}.Danger.Foreground.Inverted.Rest`, PALETTE('Cranberry', 'Tint-40'), `${N}.Background.Inverted.Rest`),
  ],
  ['color.status.danger.background', 'color', Z(`${S}.Danger.Background.1.Rest`), DK(PALETTE('Cranberry', 'Shade-40'))],
  ['color.status.danger.border', 'color', Z(`${S}.Danger.Stroke.2.Rest`), DK(PALETTE('Cranberry', 'Tint-30'))],
  ['color.status.success.foreground', 'color', Z(`${S}.Success.Foreground.1.Rest`), DK(PALETTE('Green', 'Tint-30'))],
  ['color.status.success.background', 'color', Z(`${S}.Success.Background.1.Rest`), DK(PALETTE('Green', 'Shade-40'))],
  [
    'color.status.success.border',
    'color',
    Z(`${S}.Success.Stroke.1.Rest`),
    INF(PALETTE('Green', 'Tint-30'), 'dark success border is not in the export or in Fluent 2\'s dark theme; it takes the success text colour, as the platform derive rule does'),
  ],
  ['color.status.warning.foreground', 'color', Z(`${S}.Warning.Foreground.1.Rest`), Z(`${S}.Warning.Foreground.Inverted.Rest`)],
  ['color.status.warning.background', 'color', Z(`${S}.Warning.Background.1.Rest`), DK(PALETTE('Orange', 'Shade-40'))],
  [
    'color.status.warning.border',
    'color',
    Z(`${S}.Warning.Stroke.1.Rest`),
    INF(PALETTE('Orange', 'Tint-30'), 'dark warning border is not in the export or in Fluent 2\'s dark theme; it takes the warning text colour, as the platform derive rule does'),
  ],
  ['color.stroke.1', 'color', Z(`${N}.Stroke.1.Rest`), DK(NEUTRAL('Grey-40'))],
  ['color.stroke.2', 'color', Z(`${N}.Stroke.2.Rest`), DK(NEUTRAL('Grey-32'))],
  ['color.stroke.accessible', 'color', Z(`${N}.Stroke.Accessible.Rest`), DK(NEUTRAL('Grey-68'))],
  ['color.stroke.disabled', 'color', Z(`${N}.Stroke.Disabled.Rest`), DK(NEUTRAL('Grey-26'))],

  ['stroke.width.thin', 'dimension', T('semantic.Stroke-width.Thin')],
  ['stroke.width.thick', 'dimension', T('semantic.Stroke-width.Thick')],
  ['focus.width', 'dimension', T('semantic.Stroke-width.Thick')],

  ['radius.small', 'dimension', T('semantic.Corner-radius.Small')],
  ['radius.medium', 'dimension', T('semantic.Corner-radius.Medium')],
  ['radius.large', 'dimension', T('semantic.Corner-radius.Large')],
  ['radius.xlarge', 'dimension', T('semantic.Corner-radius.X-Large')],
  ['radius.circular', 'dimension', T('semantic.Corner-radius.Radius-Circular')],
  ['radius.control', 'dimension', T('component.Button.Container')],
  ['radius.input', 'dimension', T('semantic.Corner-radius.Medium')],
  ['radius.surface', 'dimension', T('semantic.Corner-radius.Large')],

  ['spacing.xxs', 'dimension', T('semantic.Spacing.Horizontal.XXS')],
  ['spacing.xs', 'dimension', T('semantic.Spacing.Horizontal.XS')],
  ['spacing.s', 'dimension', T('semantic.Spacing.Horizontal.S')],
  ['spacing.m', 'dimension', T('semantic.Spacing.Horizontal.M')],
  ['spacing.l', 'dimension', T('semantic.Spacing.Horizontal.L')],
  ['spacing.xl', 'dimension', T('semantic.Spacing.Horizontal.XL')],
  ['spacing.xxl', 'dimension', T('semantic.Spacing.Horizontal.XXL')],
  ['spacing.xxxl', 'dimension', T('semantic.Spacing.Horizontal.XXXL')],
  ['spacing.control-padding-x', 'dimension', T('semantic.Spacing.Horizontal.M')],
  ['size.unit', 'dimension', T('semantic.Spacing.Horizontal.XS')],
  ['size.control-height', 'dimension', TI('primitive.Size.320', "the export has no control size token; Fluent 2's medium control is 32 px (primitive Size.320)")],
  ['size.input-height', 'dimension', TI('primitive.Size.320', "the export has no control size token; Fluent 2's medium input is 32 px (primitive Size.320)")],

  ['font.family.base', 'fontFamily', FONT('primitive.Typography.Font-family.Base')],
  ['font.size.200', 'dimension', T('primitive.Typography.Font-size.200')],
  ['font.size.300', 'dimension', T('primitive.Typography.Font-size.300')],
  ['font.size.400', 'dimension', T('primitive.Typography.Font-size.400')],
  ['font.size.500', 'dimension', T('primitive.Typography.Font-size.500')],
  ['font.size.600', 'dimension', T('primitive.Typography.Font-size.600')],
  ['font.size.700', 'dimension', T('primitive.Typography.Font-size.700')],
  ['font.weight.regular', 'fontWeight', T('primitive.Typography.Weight.Regular')],
  ['font.weight.semibold', 'fontWeight', T('primitive.Typography.Weight.Semibold')],
  ['font.weight.bold', 'fontWeight', T('primitive.Typography.Weight.Bold')],
  ['line-height.200', 'dimension', T('primitive.Typography.Line-height.200', 'number, converted to px')],
  ['line-height.300', 'dimension', T('primitive.Typography.Line-height.300', 'number, converted to px')],
  ['line-height.400', 'dimension', T('primitive.Typography.Line-height.400', 'number, converted to px')],
  ['line-height.600', 'dimension', T('primitive.Typography.Line-height.600', 'number, converted to px')],

  ['shadow.2', 'shadow', SH('Shadow-02'), SHD('Shadow-02')],
  ['shadow.4', 'shadow', SH('Shadow-04'), SHD('Shadow-04')],
  ['shadow.8', 'shadow', SH('Shadow-08'), SHD('Shadow-08')],
  ['shadow.16', 'shadow', SH('Shadow-16'), SHD('Shadow-16')],
  ['shadow.card', 'shadow', SH('Shadow-04'), SHD('Shadow-04')],
];

// ---------------------------------------------------------------------------
// Reading the export: merge the files, follow aliases
// ---------------------------------------------------------------------------

const isObj = (n) => n !== null && typeof n === 'object' && !Array.isArray(n);
const isToken = (n) => isObj(n) && '$value' in n;

function mergeInto(target, source, where) {
  for (const [key, value] of Object.entries(source)) {
    if (key.startsWith('$')) continue;
    if (!(key in target)) target[key] = value;
    else if (isObj(target[key]) && isObj(value) && !isToken(target[key]) && !isToken(value)) mergeInto(target[key], value, `${where}.${key}`);
    else throw new Error(`${where}.${key} is defined in two of the export's files`);
  }
}

/** `{ resolve(path) }` over the merged export. `trace` (optional) collects every token path an alias chain visits (the fixture). */
function exportOf(read, trace) {
  const merged = {};
  for (const file of FILES) mergeInto(merged, structuredClone(read(`${file}.json`)), file);
  const find = (path) => path.split('.').reduce((node, key) => (isObj(node) ? node[key] : undefined), merged);
  const resolveToken = (path, hops = 0) => {
    const token = find(path);
    if (!isToken(token)) throw new Error(`the export has no ${path}`);
    trace?.add(path);
    const alias = typeof token.$value === 'string' ? /^\{([^{}]+)\}$/.exec(token.$value) : null;
    if (!alias) return { type: token.$type, value: token.$value, path };
    if (hops >= 32) throw new Error(`alias chain from ${path} is deeper than 32`);
    return resolveToken(alias[1], hops + 1);
  };
  return { resolve: resolveToken };
}

// ---------------------------------------------------------------------------
// Value maths
// ---------------------------------------------------------------------------

const hex = (rgb) => `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** An opaque DTCG sRGB colour as `#RRGGBB`. */
function opaqueColour({ type, value, path }) {
  if (type !== 'color' || !isObj(value) || value.colorSpace !== 'srgb' || !Array.isArray(value.components) || value.components.length !== 3) {
    throw new Error(`${path}: not an srgb colour`);
  }
  if (value.alpha !== undefined && value.alpha !== 1) throw new Error(`${path}: translucent colours are not supported (alpha ${value.alpha})`);
  return hex(value.components.map((c) => c * 255));
}

const px = (n) => `${n}px`;
/** A px dimension object or a plain number (Figma exports line heights as numbers) as `<n>px`. */
function lengthOf({ type, value, path }) {
  if (typeof value === 'number') return px(value);
  if (isObj(value) && typeof value.value === 'number' && value.unit === 'px') return px(value.value);
  throw new Error(`${path}: expected a px length or a number, got ${type} ${JSON.stringify(value)}`);
}

const cssLength = (v) => (v.value === 0 ? '0' : `${v.value}${v.unit}`);
const roundAlpha = (a) => Number(a.toFixed(4));
const cssColour = (c, alphaScale) => `rgba(${c.components.map((x) => Math.round(x * 255)).join(', ')}, ${roundAlpha(c.alpha * alphaScale)})`;
/** The export's shadow layers as one CSS box-shadow value, every layer's alpha scaled by `alphaScale`. */
function shadowOf({ value, path }, alphaScale) {
  const layers = Array.isArray(value) ? value : [value];
  return layers
    .map((l) => {
      if (!isObj(l) || l.inset === true) throw new Error(`${path}: unsupported shadow layer`);
      return [l.offsetX, l.offsetY, l.blur, l.spread].map(cssLength).join(' ') + ` ${cssColour(l.color, alphaScale)}`;
    })
    .join(', ');
}

// ---------------------------------------------------------------------------
// Conversion
// ---------------------------------------------------------------------------

/** Nested DTCG leaves, in a stable order: `{ 'a.b': leaf }` becomes `{ a: { b: leaf } }`. */
function setPath(doc, name, token) {
  const parts = name.split('.');
  let node = doc;
  for (const part of parts.slice(0, -1)) node = node[part] ??= {};
  node[parts.at(-1)] = token;
}

const note = (text) => (text ? ` (${text})` : '');
const short = (path) => path.replace(/^primitive\.Colors\./, 'primitive.');

/** One token of one mode: `{ value, description }`, the description starting with its origin kind. */
function rowOf(type, spec, mode, exp) {
  switch (spec.how) {
    case 'zip':
      return { value: opaqueColour(exp.resolve(spec.p)), description: `zip: ${short(spec.p)}` };
    case 'dark':
      return {
        value: opaqueColour(exp.resolve(spec.p)),
        description: `dark-theme: ${short(spec.p)} (Fluent 2 dark theme step; the export has no dark mode)`,
      };
    case 'inferred':
      return { value: opaqueColour(exp.resolve(spec.p)), description: `inferred: ${short(spec.p)} (${spec.note})` };
    case 'gate': {
      const [first, use, on] = [spec.first, spec.use, spec.on].map((p) => opaqueColour(exp.resolve(p)));
      const [before, after] = [contrast(first, on), contrast(use, on)];
      if (before >= MIN_TEXT) throw new Error(`${spec.first} (${first}) now passes ${MIN_TEXT}:1 on ${on}: drop the gate adjustment`);
      if (after < MIN_TEXT) throw new Error(`${spec.use} (${use}) does not reach ${MIN_TEXT}:1 on ${on}`);
      return {
        value: use,
        description: `gate-adjusted: ${short(spec.first)} is ${first} (${before.toFixed(2)}:1 on ${on}, needs ${MIN_TEXT}); ${short(spec.use)} used`,
      };
    }
    case 'token': {
      const r = exp.resolve(spec.p);
      const value = type === 'fontWeight' ? r.value : lengthOf(r);
      if (type === 'fontWeight' && typeof value !== 'number') throw new Error(`${spec.p}: expected a number`);
      return { value, description: `zip: ${spec.p}${note(spec.note)}` };
    }
    case 'token-inferred':
      return { value: lengthOf(exp.resolve(spec.p)), description: `inferred: ${spec.p} (${spec.note})` };
    case 'font': {
      const r = exp.resolve(spec.p);
      if (typeof r.value !== 'string') throw new Error(`${spec.p}: expected a font name`);
      return { value: [r.value, ...FALLBACK_FONTS], description: `zip: ${spec.p} = ${r.value}; system fallback stack added (no web font ships with the import)` };
    }
    case 'shadow':
      return { value: shadowOf(exp.resolve(spec.p), 1), description: `zip: ${spec.p}` };
    case 'shadow-dark':
      return {
        value: shadowOf(exp.resolve(spec.p), 2),
        description: `dark-theme: ${spec.p} with every alpha doubled (Fluent 2 dark shadows; the export has one set)`,
      };
    default:
      throw new Error(`unknown spec ${spec.how} for ${mode}`);
  }
}

const kindOf = (description) => description.slice(0, description.indexOf(':'));

/** Converts the export; `read(name)` returns the parsed JSON of a file in it (`primitive-primitive.json`, ...). */
export function convert({ read, label = 'Microsoft (Fluent 2)', trace } = {}) {
  const exp = exportOf(read, trace);
  const docs = {};
  const rows = { light: [], dark: [] };
  for (const mode of ['light', 'dark']) {
    docs[mode] = {
      $description: `${label} tenant, ${mode} mode. Canonical token names, opaque colours, px lengths. Generated from fluent2.zip, which has a light mode only; "inferred" and "dark-theme" entries are not in the export and need Microsoft sign-off.`,
    };
  }
  for (const [name, type, light, dark = light] of ROWS) {
    for (const [mode, spec] of [['light', light], ['dark', dark]]) {
      const result = rowOf(type, spec, mode, exp);
      setPath(docs[mode], name, { $type: type, $value: result.value, $description: result.description });
      rows[mode].push({ name, type, value: result.value, description: result.description, kind: kindOf(result.description) });
    }
  }
  return { light: docs.light, dark: docs.dark, rows };
}

/** The mapping table (Markdown), one row per authored token. */
export function mappingTable({ rows }) {
  const cell = (v) => `\`${Array.isArray(v) ? v.join(', ') : v}\``;
  const lines = [
    '<!-- Generated by scripts/onboard/fluent2-to-canonical.mjs from fluent2.zip. Do not edit by hand: change the mapping in the script and regenerate (`--check` verifies the committed files). -->',
    '# Fluent 2 to canonical token mapping',
    '',
    'Every authored canonical token, its value in each mode, and where it came from. **Origin**: `zip` = taken (alias-resolved) from the export; `dark-theme` = a primitive of the export chosen by Fluent 2\'s published dark theme, because the export has a light mode only; `gate-adjusted` = a dark value that fails the platform\'s 4.5:1 contrast gate, so the next step of the export\'s palette is used; `inferred` = not in the export or in Fluent 2\'s dark theme, see [README.md](README.md) for the sign-off list. Tokens not listed (`font.family.monospace`, `font.weight.medium`) come from the Default system the tenant extends.',
    '',
    '| Canonical token | Value | Origin | Source in fluent2.zip |',
    '|---|---|---|---|',
  ];
  rows.light.forEach((l, i) => {
    const d = rows.dark[i];
    const same = JSON.stringify(l.value) === JSON.stringify(d.value) && l.description === d.description;
    if (same) lines.push(`| \`${l.name}\` | ${cell(l.value)} (both) | ${l.kind} | ${l.description} |`);
    else lines.push(`| \`${l.name}\` | light ${cell(l.value)}, dark ${cell(d.value)} | ${l.kind} / ${d.kind} | light: ${l.description}<br>dark: ${d.description} |`);
  });
  return `${lines.join('\n')}\n`;
}

/** What Microsoft has to confirm: every value that is not taken from the export. */
export function signOff({ rows }) {
  return ['light', 'dark'].flatMap((mode) => rows[mode].filter((r) => r.kind !== 'zip').map((r) => ({ mode, name: r.name, kind: r.kind, value: r.value })));
}

const json = (doc) => `${JSON.stringify(doc, null, 2)}\n`;

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    const key = a.slice(2);
    out[key] = key === 'check' ? true : argv[++i];
  }
  return out;
}

function main() {
  const a = args(process.argv.slice(2));
  if ((!a.zip && !a.from) || !a.out) {
    console.error('usage: fluent2-to-canonical.mjs (--zip <file> | --from <dir>) --out <dir> [--label Name] [--mapping <file>] [--check]');
    process.exit(2);
  }
  const result = convert({ read: exportReader({ zip: a.zip && resolve(a.zip), from: a.from && resolve(a.from) }), label: a.label });
  const files = [[join(a.out, 'light.tokens.json'), json(result.light)], [join(a.out, 'dark.tokens.json'), json(result.dark)]];
  if (a.mapping) files.push([a.mapping, mappingTable(result)]);
  if (a.check) {
    const stale = files.filter(([file, text]) => !existsSync(file) || readFileSync(file, 'utf8') !== text);
    if (stale.length) {
      console.error(`out of date: ${stale.map(([f]) => f).join(', ')}`);
      process.exit(1);
    }
    console.log(`up to date: ${files.length} files`);
    return;
  }
  for (const [file, text] of files) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    console.log(`wrote ${file}`);
  }
  const pending = signOff(result);
  const byKind = Object.entries(Object.groupBy(pending, (p) => p.kind)).map(([k, v]) => `${v.length} ${k}`).join(', ');
  console.log(`${result.rows.light.length} tokens authored per mode; ${pending.length} values are not from the export (${byKind})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
