/**
 * Derive rules: how a missing canonical token is filled from other tokens.
 *
 * Every canonical token is either DERIVABLE (has a rule here) or a ROOT token
 * (no rule; a design system must author it, or inherit it from its `extends`
 * base). Tokens added after canonical 1.0.0 must be derivable, so adding one
 * never breaks a design system published earlier: recompiling fills the gap.
 */
import { canonicalTokenNames, canonicalTokens, type CanonicalTokenMap, type CanonicalTokenName } from './canonical';

export type DeriveRule = { kind: 'alias'; from: CanonicalTokenName };

const alias = (from: CanonicalTokenName): DeriveRule => ({ kind: 'alias', from });

export const deriveRules: Partial<Record<CanonicalTokenName, DeriveRule>> = {
  // Added in 1.1.0
  'size.unit': alias('spacing.xs'),
  'color.status.success.border': alias('color.status.success.foreground'),
  'color.status.warning.border': alias('color.status.warning.foreground'),
  // Component-role tokens default to the general scale they specialise.
  'size.input-height': alias('size.control-height'),
  'spacing.control-padding-x': alias('spacing.m'),
  'radius.control': alias('radius.medium'),
  'radius.input': alias('radius.control'),
  'radius.surface': alias('radius.large'),
  'color.surface.raised': alias('color.surface.card'),
  'color.status.danger.border': alias('color.status.danger.foreground'),
  'focus.width': alias('stroke.width.thick'),
  'shadow.card': alias('shadow.4'),
};

/** Tokens with no derive rule: authored, or taken from the `extends` base. */
export const rootTokenNames: CanonicalTokenName[] = canonicalTokenNames.filter((n) => !(n in deriveRules));

export interface DerivedResult {
  tokens: Partial<CanonicalTokenMap>;
  /** Names filled by a derive rule (not authored). */
  derived: CanonicalTokenName[];
}

/**
 * Fills every missing derivable token whose inputs are present. Rules may chain
 * (radius.input ← radius.control ← radius.medium), so this iterates to a fixed point.
 */
export function deriveMissing(partial: Partial<Record<string, string>>): DerivedResult {
  const tokens = { ...partial } as Partial<CanonicalTokenMap>;
  const derived: CanonicalTokenName[] = [];
  let progress = true;
  while (progress) {
    progress = false;
    for (const [name, rule] of Object.entries(deriveRules) as [CanonicalTokenName, DeriveRule][]) {
      if (tokens[name] !== undefined && tokens[name] !== '') continue;
      const value = tokens[rule.from];
      if (value === undefined || value === '') continue;
      tokens[name] = value;
      derived.push(name);
      progress = true;
    }
  }
  return { tokens, derived };
}

/** Rules reference canonical names only and form no cycles. Throws otherwise. */
export function assertValidDeriveRules(): void {
  const known = new Set<string>(canonicalTokenNames);
  for (const [name, rule] of Object.entries(deriveRules) as [string, DeriveRule][]) {
    if (!known.has(name)) throw new Error(`derive rule for unknown token ${name}`);
    if (!known.has(rule.from)) throw new Error(`derive rule ${name} ← unknown token ${rule.from}`);
    const seen = new Set<string>([name]);
    let cursor: string | undefined = rule.from;
    while (cursor && cursor in deriveRules) {
      if (seen.has(cursor)) throw new Error(`derive cycle through ${cursor}`);
      seen.add(cursor);
      cursor = deriveRules[cursor as CanonicalTokenName]?.from;
    }
  }
  const sinceLater = canonicalTokens.filter((d) => d.since !== '1.0.0' && !(d.name in deriveRules));
  if (sinceLater.length) {
    throw new Error(`tokens added after 1.0.0 need a derive rule: ${sinceLater.map((d) => d.name).join(', ')}`);
  }
}
