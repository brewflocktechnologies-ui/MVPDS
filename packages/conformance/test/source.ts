/**
 * Source analysis shared by the conformance suites: class strings and inline
 * styles from TS/JSX (via the TypeScript AST, so only real class positions
 * count), and declaration-level checks over CSS text.
 */
import ts from 'typescript';
import { canonicalTokenNames, cssVarName } from '@ds/tokens/canonical';
import { read } from './scan';

// ---------------------------------------------------------------------------
// TS / JSX
// ---------------------------------------------------------------------------

function parse(file: string): ts.SourceFile {
  const kind = /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, kind);
}

const CLASS_FUNCTIONS = new Set(['cn', 'clsx', 'cx', 'twMerge', 'cva']);
const CLASS_ATTRIBUTES = new Set(['className', 'class']);

export interface ClassString {
  value: string;
  line: number;
}

function propertyName(node: ts.ObjectLiteralElementLike): string | undefined {
  const name = node.name;
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  return undefined;
}

/** Whitespace-delimited static text of a template: tokens touching `${…}` are partial, so dropped. */
function templateTokens(node: ts.TemplateExpression): string {
  const parts = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
  return parts
    .map((text, i) => {
      const tokens = text.split(/(\s+)/);
      if (i > 0 && !/^\s/.test(text)) tokens.shift(); // continues a substitution
      if (i < parts.length - 1 && !/\s$/.test(text)) tokens.pop(); // runs into a substitution
      return tokens.join('');
    })
    .join(' ');
}

/** Every class string inside `className` attributes and cn / clsx / cva calls. */
export function classStrings(file: string): ClassString[] {
  const source = parse(file);
  const out: ClassString[] = [];
  const push = (node: ts.Node, value: string) =>
    out.push({ value, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 });

  function collect(node: ts.Node | undefined): void {
    if (!node) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) push(node, node.text);
    else if (ts.isTemplateExpression(node)) push(node, templateTokens(node));
    else if (ts.isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach(collect);
    else if (ts.isBinaryExpression(node)) {
      if (node.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken) collect(node.left);
      collect(node.right);
    } else if (ts.isArrayLiteralExpression(node)) node.elements.forEach(collect);
    else if (ts.isObjectLiteralExpression(node)) {
      // clsx objects: the keys are the classes.
      for (const p of node.properties) {
        const name = propertyName(p);
        if (name !== undefined) push(p, name);
      }
    } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) collect(node.expression);
    else if (ts.isJsxExpression(node)) collect(node.expression);
    else if (ts.isCallExpression(node)) visitCall(node);
  }

  /** cva(base, { variants: { name: { value: classes } }, compoundVariants: [{ …, class(Name): classes }] }) */
  function collectCvaConfig(config: ts.Expression | undefined): void {
    if (!config || !ts.isObjectLiteralExpression(config)) return;
    for (const p of config.properties) {
      if (!ts.isPropertyAssignment(p)) continue;
      const name = propertyName(p);
      if (name === 'variants' && ts.isObjectLiteralExpression(p.initializer)) {
        for (const variant of p.initializer.properties) {
          if (ts.isPropertyAssignment(variant) && ts.isObjectLiteralExpression(variant.initializer)) {
            for (const option of variant.initializer.properties) if (ts.isPropertyAssignment(option)) collect(option.initializer);
          }
        }
      } else if (name === 'compoundVariants' && ts.isArrayLiteralExpression(p.initializer)) {
        for (const entry of p.initializer.elements) {
          if (!ts.isObjectLiteralExpression(entry)) continue;
          for (const q of entry.properties) {
            if (ts.isPropertyAssignment(q) && ['class', 'className'].includes(propertyName(q) ?? '')) collect(q.initializer);
          }
        }
      }
    }
  }

  function visitCall(node: ts.CallExpression): boolean {
    if (!ts.isIdentifier(node.expression) || !CLASS_FUNCTIONS.has(node.expression.text)) return false;
    if (node.expression.text === 'cva') {
      collect(node.arguments[0]);
      collectCvaConfig(node.arguments[1]);
    } else node.arguments.forEach(collect);
    return true;
  }

  function visit(node: ts.Node): void {
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && CLASS_ATTRIBUTES.has(node.name.text)) {
      collect(node.initializer);
      return;
    }
    if (ts.isCallExpression(node) && visitCall(node)) return;
    ts.forEachChild(node, visit);
  }
  visit(source);
  return out;
}

/** Individual class names of a class string. */
export const classTokens = (s: ClassString) => s.value.split(/\s+/).filter(Boolean);

/** Style properties whose bare numbers React renders as px. */
const LENGTH_PROPERTY =
  /^(?:width|height|(?:min|max)(?:Width|Height)|(?:margin|padding|inset|scrollMargin|scrollPadding)(?:Top|Right|Bottom|Left|Block|Inline|BlockStart|BlockEnd|InlineStart|InlineEnd)?|top|right|bottom|left|gap|rowGap|columnGap|fontSize|letterSpacing|wordSpacing|borderRadius|border(?:Top|Right|Bottom|Left)?Width|outlineWidth|outlineOffset|flexBasis|textIndent)$/;

/** Hardcoded lengths in inline `style={{ … }}`: a non-zero number for a length property, or a px/rem string. */
export function inlineStyleLengths(file: string): string[] {
  const source = parse(file);
  const out: string[] = [];
  function visit(node: ts.Node): void {
    if (
      ts.isJsxAttribute(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'style' &&
      node.initializer &&
      ts.isJsxExpression(node.initializer) &&
      node.initializer.expression &&
      ts.isObjectLiteralExpression(node.initializer.expression)
    ) {
      for (const p of node.initializer.expression.properties) {
        if (!ts.isPropertyAssignment(p)) continue;
        const name = propertyName(p) ?? '';
        const v = p.initializer;
        const line = source.getLineAndCharacterOfPosition(p.getStart()).line + 1;
        const literal =
          (ts.isNumericLiteral(v) && LENGTH_PROPERTY.test(name) && Number(v.text) !== 0) ||
          ((ts.isStringLiteral(v) || ts.isNoSubstitutionTemplateLiteral(v)) && /(?<![\w-])\d*\.?\d+(?:px|rem)\b/.test(v.text));
        if (literal) out.push(`${line}: ${p.getText(source)}`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return out;
}

// ---------------------------------------------------------------------------
// CSS
// ---------------------------------------------------------------------------

const canonicalVars = new Set(canonicalTokenNames.map((n) => cssVarName(n)));

/** Bodies of every `@<name> … { … }` block (balanced braces). */
export function atRuleBlocks(css: string, name: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`@${name}\\b[^{;]*\\{`, 'g');
  for (const m of css.matchAll(re)) {
    const open = m.index! + m[0].length - 1;
    let depth = 0;
    for (let i = open; i < css.length; i++) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}' && --depth === 0) {
        out.push(css.slice(open + 1, i));
        break;
      }
    }
  }
  return out;
}

/** Every `@utility <name> { … }` rule, whole (an app's own utility classes, to compile its class names with). */
export function utilityRules(css: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/@utility\b[^{;]*\{/g)) {
    let depth = 0;
    for (let i = m.index! + m[0].length - 1; i < css.length; i++) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}' && --depth === 0) {
        out.push(css.slice(m.index!, i + 1));
        break;
      }
    }
  }
  return out;
}

/** `prop: value` declarations of a block body (nested blocks flattened). */
export function declarations(body: string): Array<[string, string]> {
  return [...body.matchAll(/(--[\w*-]+|[a-z-]+)\s*:\s*([^;{}]+);/g)].map((m) => [m[1], m[2].trim()]);
}

/** Declarations inside every `@theme … { }` block. */
export const themeDeclarations = (css: string) => atRuleBlocks(css, 'theme').flatMap(declarations);

/** Theme namespaces that are layout, not design tokens: Tailwind's defaults are allowed. */
const LAYOUT_NAMESPACE = /^--(?:breakpoint|container)-[\w-]+$/;
const LAYOUT_VALUE = /^\d+(?:\.\d+)?rem$/;

export const isLayoutDeclaration = ([name, value]: [string, string]) => LAYOUT_NAMESPACE.test(name) && LAYOUT_VALUE.test(value);

/** True when a value is built only from canonical `var(--ds-…)` references (optionally inside calc()). */
export function isTokenBacked(value: string): boolean {
  const vars = [...value.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1]);
  const rest = value.replace(/var\(\s*--[\w-]+\s*\)/g, '').replace(/calc\(|\)|[-+*/\s\d.]/g, '');
  return vars.length > 0 && vars.every((v) => canonicalVars.has(v)) && rest === '';
}

/** A theme / utility value that is a token, or a layout default in an allowed namespace. */
export const isAllowedThemeDeclaration = (decl: [string, string]) => isTokenBacked(decl[1]) || isLayoutDeclaration(decl);

/**
 * Physical (left/right) declarations, which break RTL (proposal §3.4). Logical
 * equivalents: margin-inline-start, inset-inline-end, text-align: start, …
 * Top and bottom are fine: block direction does not flip.
 */
const PHYSICAL = [
  /(?<![\w-])(?:margin|padding|scroll-margin|scroll-padding)-(?:left|right)\s*:/,
  /(?<![\w-])border-(?:left|right)(?:-[a-z]+)?\s*:/,
  /(?<![\w-])border-(?:top|bottom)-(?:left|right)-radius\s*:/,
  /(?<![\w-])(?:left|right)\s*:/,
  /(?<![\w-])(?:text-align|float|clear)\s*:\s*(?:left|right)\b/,
];

/** Lines of CSS text that use a physical left/right property or value. */
export function physicalDeclarations(css: string): string[] {
  return css
    .split('\n')
    .map((text, i) => [i + 1, text] as const)
    .filter(([, text]) => PHYSICAL.some((re) => re.test(text)))
    .map(([line, text]) => `${line}: ${text.trim()}`);
}
