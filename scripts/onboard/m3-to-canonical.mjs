#!/usr/bin/env node
/**
 * Material Theme Builder export (Token Press, DTCG) to the platform's canonical light and dark files.
 *
 *   node scripts/onboard/m3-to-canonical.mjs --zip material.zip --light light --dark dark \
 *     --out docs/onboarding/google/inputs --label Google
 *
 * `--light` / `--dark` name the scheme folders inside the zip. A different pair of folders is a different
 * theme (`light-high-contrast` + `dark-high-contrast`, `blue-lt` + `blue-dt`, ...): that is how a tenant
 * that already has its default system gets a new one (golden flow, "Adding a theme variant").
 * `--from <dir>` reads an extracted export instead of a zip. `--check` compares the output with the files
 * already in `--out` and exits 1 on any difference (the reproducibility test). `--mapping <file>` writes
 * the token-by-token mapping table.
 *
 * Plain Node, no dependencies; deterministic (same input, same bytes).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';

// ---------------------------------------------------------------------------
// The mapping: one place. Each entry names the canonical token and where its value comes from.
// A `pick` entry lists M3 roles in order of preference; the first whose contrast checks pass is used
// (the baseline scheme takes the first; a high-contrast scheme can need the second). Anything not
// listed here (status success and warning, spacing, sizes, stroke widths, monospace, bold) is left to
// the Default system the tenant extends.
// ---------------------------------------------------------------------------

/** Canonical colour name -> how it is built from the scheme's roles. `over` is the surface a tint sits on. */
const COLOUR_MAP = [
  ['color.brand.background', { role: 'Primary' }],
  ['color.brand.background-hover', { mix: ['Primary', 'On-Primary', 0.08] }],
  ['color.brand.background-pressed', { mix: ['Primary', 'On-Primary', 0.1] }],
  ['color.brand.foreground', { role: 'Primary' }],
  ['color.brand.stroke', { role: 'Primary' }],
  ['color.foreground.1', { role: 'On-Surface' }],
  ['color.foreground.2', { role: 'On-Surface-Variant' }],
  ['color.foreground.3', { pick: ['Outline', { mix: ['Outline', 'On-Surface-Variant', 0.5] }, 'On-Surface-Variant'], on: ['Surface', 'Surface-Container-Lowest'], min: 4.5 }],
  ['color.foreground.disabled', { tint: ['On-Surface', 0.38] }],
  ['color.foreground.on-brand', { role: 'On-Primary' }],
  ['color.background.1', { role: 'Surface-Container-Lowest' }],
  ['color.background.1-hover', { mix: ['Surface-Container-Lowest', 'On-Surface', 0.08] }],
  ['color.background.1-pressed', { mix: ['Surface-Container-Lowest', 'On-Surface', 0.1] }],
  ['color.background.2', { role: 'Surface-Container' }],
  ['color.background.3', { role: 'Surface-Container-High' }],
  ['color.background.disabled', { tint: ['On-Surface', 0.12] }],
  ['color.background.subtle-hover', { tint: ['On-Surface', 0.08] }],
  ['color.surface.canvas', { role: 'Surface' }],
  ['color.surface.card', { role: 'Surface-Container-Lowest' }],
  ['color.surface.raised', { role: 'Surface-Container' }],
  // Error text sits on a tint. In the standard schemes the tint is Error-Container; in the high-contrast
  // schemes Error-Container is a strong fill, so the tint is a light wash of Error over the card instead.
  ['color.status.danger.background', { pick: ['Error-Container', { mix: ['Surface-Container-Lowest', 'Error', 0.1] }], text: 'Error', min: 4.5 }],
  ['color.status.danger.foreground', { pick: ['Error', 'On-Error-Container'], on: ['Surface-Container-Lowest', '@color.status.danger.background'], min: 4.5 }],
  ['color.status.danger.border', { role: 'Error' }],
  ['color.stroke.1', { role: 'Outline' }],
  ['color.stroke.2', { role: 'Outline-Variant' }],
  ['color.stroke.accessible', { role: 'Outline' }],
  ['color.stroke.disabled', { tint: ['On-Surface', 0.12] }],
  ['color.focus.stroke-outer', { role: 'Primary' }],
  ['color.focus.stroke-inner', { role: 'Surface' }],
];

/** Shape: canonical radius -> the M3 corner step. */
const RADIUS_MAP = [
  ['radius.small', 'Small'],
  ['radius.medium', 'Medium'],
  ['radius.large', 'Large'],
  ['radius.xlarge', 'Extra-large'],
  ['radius.circular', 'Full'],
  ['radius.control', 'Full'],
  ['radius.input', 'Extra-small'],
  ['radius.surface', 'Medium'],
];
/** M3 "Full" is 1000 px; the platform's circular radius is 9999 px so any surface stays pill-shaped. */
const FULL_PX = 9999;

/** Type: canonical size / line-height -> the M3 type-scale step. */
const TYPE_MAP = [
  ['200', 'Body-Small'],
  ['300', 'Body-Medium'],
  ['400', 'Body-Large'],
  ['500', 'Title-Large'],
  ['600', 'Headline-Medium'],
  ['700', 'Display-Small'],
];
const LINE_HEIGHT_STEPS = ['200', '300', '400', '600'];

/** Elevation: canonical shadow -> the M3 elevation level (per mode). */
const SHADOW_MAP = [
  ['shadow.2', 1],
  ['shadow.4', 2],
  ['shadow.8', 3],
  ['shadow.16', 4],
  ['shadow.card', 2],
];

const FALLBACK_FONTS = ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Helvetica', 'Arial', 'sans-serif'];
const WEIGHTS = { Light: 300, Regular: 400, Medium: 500, SemiBold: 600, Bold: 700 };

// ---------------------------------------------------------------------------
// Colour maths (opaque sRGB, 0-255 channels)
// ---------------------------------------------------------------------------

const hex = (rgb) => `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const parseHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** `t` of `b` over `a`: the opaque result of drawing `b` at opacity `t` over `a`. */
const mix = (a, b, t) => hex(parseHex(a).map((c, i) => c * (1 - t) + parseHex(b)[i] * t));

function luminance(h) {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = parseHex(h);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A DTCG colour object ({ colorSpace: srgb, components, alpha }) as `#RRGGBB`. Anything translucent is refused. */
function colourOf(token, where) {
  const v = token?.$value;
  if (!v || v.colorSpace !== 'srgb' || !Array.isArray(v.components) || v.components.length !== 3) throw new Error(`${where}: not an srgb colour`);
  if (v.alpha !== undefined && v.alpha !== 1) throw new Error(`${where}: translucent colours are not supported (alpha ${v.alpha})`);
  return hex(v.components.map((c) => c * 255));
}

// ---------------------------------------------------------------------------
// Reading the export (a zip, or an extracted folder)
// ---------------------------------------------------------------------------

/** Minimal zip reader (stored and deflated entries), so the converter needs no dependency. */
export function readZip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip file (no end-of-central-directory record)');
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('corrupt zip central directory');
    const [method, size, nameLen, extraLen, commentLen, offset] = [buf.readUInt16LE(p + 10), buf.readUInt32LE(p + 20), buf.readUInt16LE(p + 28), buf.readUInt16LE(p + 30), buf.readUInt16LE(p + 32), buf.readUInt32LE(p + 42)];
    entries.set(buf.toString('utf8', p + 46, p + 46 + nameLen), { method, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return (name) => {
    const entry = entries.get(name);
    if (!entry) throw new Error(`${name} is not in the zip`);
    const start = entry.offset + 30 + buf.readUInt16LE(entry.offset + 26) + buf.readUInt16LE(entry.offset + 28);
    const data = buf.subarray(start, start + entry.size);
    if (entry.method === 0) return data.toString('utf8');
    if (entry.method === 8) return inflateRawSync(data).toString('utf8');
    throw new Error(`${name}: unsupported zip compression method ${entry.method}`);
  };
}

/** `read(path)` for a zip file or an extracted folder; returns parsed JSON. */
export function exportReader({ zip, from }) {
  const raw = zip ? readZip(readFileSync(zip)) : (name) => readFileSync(join(from, name), 'utf8');
  return (name) => JSON.parse(raw(name));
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

const px = (n) => `${n}px`;
const cssLength = (v) => (v.value === 0 ? '0' : `${v.value}${v.unit}`);
const cssColour = (c) => `rgba(${c.components.map((x) => Math.round(x * 255)).join(', ')}, ${c.alpha})`;
/** An M3 elevation (a list of DTCG shadow layers) as one CSS box-shadow value. */
const cssShadow = (layers) => layers.map((l) => [l.offsetX, l.offsetY, l.blur, l.spread].map(cssLength).join(' ') + ` ${cssColour(l.color)}`).join(', ');

function leaf(shared, path) {
  const node = path.split('/').reduce((o, k) => o?.[k], shared);
  if (node === undefined) throw new Error(`the export has no ${path}`);
  return node;
}

/**
 * One mode: the colour roles of a scheme folder resolved against the mapping.
 * Returns the canonical document plus one mapping row per authored token.
 */
function convertMode({ mode, folder, schemes, shared, fontTheme, label }) {
  const doc = { $description: `${label} tenant, ${mode} mode. Canonical token names, opaque colours, px lengths. Generated from a Material Theme Builder export (${folder}/m3.json); see the mapping table.` };
  const rows = [];
  const emitted = new Map();
  const emit = (name, type, value, source, kind = 'zip') => {
    setPath(doc, name, { $type: type, $value: value, $description: `${kind}: ${source}` });
    rows.push({ name, value, kind, source });
    emitted.set(name, value);
  };

  const role = (name) => {
    const token = schemes[name];
    if (!token) throw new Error(`${folder}/m3.json has no Schemes.${name}`);
    return colourOf(token, `${folder} Schemes.${name}`);
  };
  const canvas = role('Surface');
  const resolve = (spec) => {
    if (typeof spec === 'string') return { value: role(spec), source: `Schemes.${spec}` };
    if (spec.mix) {
      const [a, b, t] = spec.mix;
      return { value: mix(role(a), role(b), t), source: `Schemes.${a} with ${Math.round(t * 100)}% Schemes.${b}` };
    }
    throw new Error('bad colour spec');
  };

  for (const [name, spec] of COLOUR_MAP) {
    if (spec.role) {
      const r = resolve(spec.role);
      emit(name, 'color', r.value, r.source);
    } else if (spec.mix) {
      const r = resolve({ mix: spec.mix });
      emit(name, 'color', r.value, r.source, 'zip');
    } else if (spec.tint) {
      const [r, t] = spec.tint;
      emit(name, 'color', mix(canvas, role(r), t), `Schemes.${r} at ${Math.round(t * 100)}% over Schemes.Surface (the M3 state opacity, composited opaque)`, 'zip');
    } else if (spec.pick) {
      // `on`: surfaces (roles, or `@name` of an already-mapped token) the candidate is read on;
      // `text`: a role that is read on the candidate (the candidate is a background).
      const against = (spec.on ?? []).map((on) => (on.startsWith('@') ? emitted.get(on.slice(1)) : role(on)));
      const textColour = spec.text && role(spec.text);
      let chosen;
      let index = -1;
      for (const candidate of spec.pick) {
        index++;
        const r = resolve(candidate);
        if (against.every((bg) => contrast(r.value, bg) >= spec.min) && (!textColour || contrast(textColour, r.value) >= spec.min)) {
          chosen = r;
          break;
        }
      }
      if (!chosen) throw new Error(`${folder}: no role for ${name} reaches ${spec.min}:1 (${[...(spec.on ?? []), spec.text].filter(Boolean).join(', ')})`);
      emit(name, 'color', chosen.value, chosen.source + (index > 0 ? ` (first choice ${typeof spec.pick[0] === 'string' ? spec.pick[0] : 'mix'} fails ${spec.min}:1)` : ''), index > 0 ? 'gate-adjusted' : 'zip');
    }
  }

  // Shape
  const corner = (step) => leaf(shared.shape, `Corner/${step}/$value`);
  for (const [name, step] of RADIUS_MAP) {
    const v = corner(step);
    if (v.unit !== 'px') throw new Error(`Corner ${step} is not in px`);
    const value = step === 'Full' ? FULL_PX : v.value;
    emit(name, 'dimension', px(value), `shared/shape.json Corner.${step}${step === 'Full' ? ' (1000 px raised to 9999 px so large surfaces stay pill-shaped)' : ''}`);
  }

  // Typography
  const scale = (step, key) => leaf(shared.typescale, `Static/${step}/${key}/$value`);
  const family = fontTheme.Static.Font.Plain.$value;
  emit('font.family.base', 'fontFamily', [family, ...FALLBACK_FONTS], `baseline/font-theme.json Static.Font.Plain = ${family}; system fallback stack added (no web font ships with the import)`);
  for (const [size, step] of TYPE_MAP) emit(`font.size.${size}`, 'dimension', px(scale(step, 'Size').value), `shared/typescale.json ${step}.Size`);
  for (const [name, key] of [['regular', 'Regular'], ['medium', 'Medium'], ['semibold', 'Bold']]) {
    const w = fontTheme.Static.Weight[key].$value;
    if (!(w in WEIGHTS)) throw new Error(`unknown font weight "${w}"`);
    emit(`font.weight.${name}`, 'fontWeight', WEIGHTS[w], `baseline/font-theme.json Static.Weight.${key} = ${w}`);
  }
  for (const size of LINE_HEIGHT_STEPS) {
    const step = TYPE_MAP.find(([s]) => s === size)[1];
    emit(`line-height.${size}`, 'dimension', px(scale(step, 'Line-Height')), `shared/typescale.json ${step}.Line-Height`);
  }

  // Elevation (the light or dark set of the mode)
  const set = mode === 'light' ? 'Elevation-Light' : 'Elevation-Dark';
  for (const [name, level] of SHADOW_MAP) emit(name, 'shadow', cssShadow(leaf(shared.shadows, `M3/${set}/${level}/$value`)), `shared/shadows.json M3.${set}.${level}`);

  return { doc, rows };
}

/** Converts a scheme pair; `read(name)` returns parsed JSON of a file in the export. */
export function convert({ read, light, dark, label = 'Tenant', fontTheme = 'baseline' }) {
  const shared = { shape: read('shared/shape.json'), typescale: read('shared/typescale.json'), shadows: read('shared/shadows.json') };
  const font = read(`${fontTheme}/font-theme.json`);
  const out = {};
  for (const [mode, folder] of [['light', light], ['dark', dark]]) {
    out[mode] = convertMode({ mode, folder, schemes: read(`${folder}/m3.json`).Schemes, shared, fontTheme: font, label });
  }
  return { light: out.light.doc, dark: out.dark.doc, rows: { light: out.light.rows, dark: out.dark.rows }, folders: { light, dark } };
}

/** The mapping table (Markdown), one row per authored token. */
export function mappingTable({ rows, folders }, label = 'Tenant') {
  const byName = new Map(rows.light.map((r) => [r.name, { light: r, dark: rows.dark.find((d) => d.name === r.name) }]));
  const cell = (r) => `\`${Array.isArray(r.value) ? r.value.join(', ') : r.value}\``;
  const lines = [
    `<!-- Generated by scripts/onboard/m3-to-canonical.mjs from the Material Theme Builder export (${folders.light} + ${folders.dark}). Do not edit by hand: change the mapping in the script and regenerate. -->`,
    `# ${label}: Material 3 to canonical token mapping`,
    '',
    `Every authored canonical token, its value in each mode and where it came from. **Origin**: \`zip\` = taken from the export (colour roles, shared shape, type scale, shadows, font theme); \`gate-adjusted\` = the preferred role failed the contrast gate, so the next role in the converter's list was used. Tokens not listed (status success and warning, spacing, sizes, stroke and focus widths, monospace, bold) come from the Default system the tenant extends.`,
    '',
    '| Canonical token | Light | Dark | Origin | Source |',
    '|---|---|---|---|---|',
  ];
  for (const [name, { light, dark }] of byName) {
    const origin = light.kind === dark.kind ? light.kind : `${light.kind} / ${dark.kind}`;
    const source = light.source === dark.source ? light.source : `light: ${light.source}<br>dark: ${dark.source}`;
    lines.push(`| \`${name}\` | ${cell(light)} | ${cell(dark)} | ${origin} | ${source} |`);
  }
  return `${lines.join('\n')}\n`;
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
    console.error('usage: m3-to-canonical.mjs (--zip <file> | --from <dir>) --out <dir> [--light light] [--dark dark] [--label Name] [--mapping <file>] [--check]');
    process.exit(2);
  }
  const result = convert({ read: exportReader({ zip: a.zip && resolve(a.zip), from: a.from && resolve(a.from) }), light: a.light ?? 'light', dark: a.dark ?? 'dark', label: a.label ?? 'Tenant' });
  const files = [[join(a.out, 'light.tokens.json'), json(result.light)], [join(a.out, 'dark.tokens.json'), json(result.dark)]];
  if (a.mapping) files.push([a.mapping, mappingTable(result, a.label ?? 'Tenant')]);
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
  console.log(`${result.rows.light.length} tokens authored per mode (${a.light ?? 'light'} + ${a.dark ?? 'dark'})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
