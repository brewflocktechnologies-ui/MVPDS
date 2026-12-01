/**
 * The command line shared by `scripts/onboard/{convert,m3-to-canonical,fluent2-to-canonical}.mjs`.
 *
 *   convert.mjs (--zip <file> | --from <dir>) --out <dir> [--vendor m3|fluent2] [--light <scheme>] [--dark <scheme>]
 *               [--label Name] [--mapping <file>] [--check]
 *
 * `--check` compares the output with the files already in `--out` / `--mapping` and exits 1 on any difference
 * (the reproducibility test). The vendor is detected from the export when `--vendor` is not given.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { exportReader } from './archive.ts';
import { converterById, converters, detectConverter, type Converter } from './index.ts';

function args(argv: string[]): Record<string, string | true> {
  const out: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    const key = a.slice(2);
    out[key] = key === 'check' ? true : argv[++i]!;
  }
  return out;
}

const json = (doc: unknown) => `${JSON.stringify(doc, null, 2)}\n`;

/** Runs the CLI; `fixedVendor` pins the vendor for the per-vendor script names. Returns the process exit code. */
export function runCli(argv: string[], fixedVendor?: string, scriptName = 'convert.mjs'): number {
  const a = args(argv);
  if ((!a.zip && !a.from) || !a.out) {
    console.error(`usage: ${scriptName} (--zip <file> | --from <dir>) --out <dir> ${fixedVendor ? '' : '[--vendor ' + converters.map((c) => c.id).join('|') + '] '}[--light <scheme>] [--dark <scheme>] [--label Name] [--mapping <file>] [--check]`);
    return 2;
  }
  const read = exportReader({ zip: a.zip ? resolve(String(a.zip)) : undefined, from: a.from ? resolve(String(a.from)) : undefined });
  const vendor = fixedVendor ?? (a.vendor ? String(a.vendor) : undefined);
  const converter: Converter | undefined = vendor ? converterById(vendor) : detectConverter(read);
  if (!converter) {
    console.error(vendor ? `unknown vendor "${vendor}" (known: ${converters.map((c) => c.id).join(', ')})` : `cannot tell which vendor made this export; pass --vendor (${converters.map((c) => c.id).join(', ')})`);
    return 2;
  }
  const request = { read, light: a.light ? String(a.light) : undefined, dark: a.dark ? String(a.dark) : undefined, label: a.label ? String(a.label) : undefined };
  const result = converter.convert(request);
  const out = String(a.out);
  const files: [string, string][] = [[join(out, 'light.tokens.json'), json(result.light)], [join(out, 'dark.tokens.json'), json(result.dark)]];
  if (a.mapping) files.push([String(a.mapping), converter.mappingTable(result, request.label ?? 'Tenant')]);
  for (const warning of result.warnings) console.error(`warning: ${warning}`);
  if (a.check) {
    const stale = files.filter(([file, text]) => !existsSync(file) || readFileSync(file, 'utf8') !== text);
    if (stale.length) {
      console.error(`out of date: ${stale.map(([f]) => f).join(', ')}`);
      return 1;
    }
    console.log(`up to date: ${files.length} files`);
    return 0;
  }
  for (const [file, text] of files) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    console.log(`wrote ${file}`);
  }
  console.log(converter.summary(result, request));
  return 0;
}
